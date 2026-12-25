import { FallibleMorphism, PartialIso, Prism } from '@fundamentry/category';
import {
  Failure,
  Option as Maybe,
  type Result,
  Success,
} from '@fundamentry/coproduct';
import { Range, type RangeSet } from '@fundamentry/range';
import { NonNegativeInteger, UnicodeScalarValue } from '@fundamentry/scalar';
import { Point } from '@fundamentry/stream';

import { Cache } from '#project/cache';
import { type Definition, Definitions } from '#project/definition';
import {
  type Expectation,
  Named,
  Quoted,
  Characters,
} from '#project/expectation';
import {
  Alternation,
  Concatenation,
  type Expression,
  Label,
  Optional,
  Reference,
  Leading,
  Repetition as Repeated,
  Rule as Naming,
  Separated,
  Terminal,
} from '#project/expression';
import { Mismatch } from '#project/mismatch';
import { type Misprint } from '#project/misprint';
import { Parser } from '#project/parser';
import { Printer } from '#project/printer';
import {
  type Choice,
  Character,
  type Focus,
  type Literal,
  type Loss,
  type Node,
  type Nonterminal,
  type Omission,
  type Option,
  type Repetition,
  type Sequence,
} from '#project/tree';

import { Caseless } from './Caseless.js';
import { CharacterClass } from './CharacterClass.js';
import { alphabet, CharacterSet } from './CharacterSet.js';
import { Defaults, preset } from './Defaults.js';
import { Entries, entry, narrow } from './Entries.js';
import { Found } from './Found.js';
import { Gaps } from './Gaps.js';
import { Insertable } from './Insertable.js';
import { Insertion, insert, insertion } from './Insertion.js';
import { Items } from './Items.js';
import { Junction } from './Junction.js';
import { type Move } from './Move.js';
import { Occurrences } from './Occurrences.js';
import { Parts } from './Parts.js';
import { Repertoire } from './Repertoire.js';
import { Restriction } from './Restriction.js';
import { type Route } from './Route.js';
import { Routes } from './Routes.js';
import { gaps, occurrences, route, type Routing, union } from './Routing.js';
import { Separating } from './Separating.js';
import { Steps } from './Steps.js';
import { members, Union } from './Union.js';
import { write, Writer } from './Writer.js';

export namespace Codec {
  export type CodePointLike = CharacterSet.CodePointLike;

  export type CharacterSet = CharacterSet.Member;

  export type Parsed<Value> = Result<Value, Mismatch>;

  export type Removed<T, D = never> = Result<T, Omission | Loss | Mismatch | D>;

  export interface Listing<Value extends Node> {
    repeat(groups: Range<NonNegativeInteger>): Codec<Value>;

    many(): Codec<Value>;

    oneOrMore(): Codec<Value>;
  }

  export type Printed = Result<string, Misprint>;

  export type Alternatives<T extends readonly Node[]> = T extends readonly [
    infer Head extends Node,
    ...infer Tail extends readonly Node[],
  ]
    ? [
        ...(Head extends Choice<infer Nested> ? Nested : [Head]),
        ...Alternatives<Tail>,
      ]
    : [];
}

export class Codec<in out Value extends Node> {
  readonly #expression: Expression<UnicodeScalarValue>;

  readonly #alternatives: Expression.Alternatives<UnicodeScalarValue>;

  readonly #forms: readonly Expression<UnicodeScalarValue>[];

  #parser?: Parser<UnicodeScalarValue>;

  #printer?: Printer<UnicodeScalarValue>;

  #formCodecs?: readonly Codec<Node>[];

  static readonly #entries = new Entries(expression => new Codec(expression));

  static readonly #found = new Cache<
    Routing.Target,
    Cache<Expression<UnicodeScalarValue>, Found>
  >(new WeakMap());

  readonly #routed = new Cache<Nonterminal.Rule<string>, Junction<Found>>(
    new WeakMap()
  );

  readonly #unions = new Cache<object, readonly Route<Union.Member>[]>(
    new WeakMap()
  );

  readonly #gaps = new Cache<object, readonly string[]>(new WeakMap());

  readonly #occurrences = new Cache<Routing.Target, readonly Found[]>(
    new WeakMap()
  );

  protected constructor(
    expression: Expression<UnicodeScalarValue>,
    alternatives?: Expression.Alternatives<UnicodeScalarValue>,
    forms: readonly Expression<UnicodeScalarValue>[] = []
  ) {
    this.#expression = expression;
    this.#alternatives = alternatives ?? [expression];
    this.#forms = forms;
  }

  protected static terminal<Value extends Node>(
    this: void,
    conversion: PartialIso<UnicodeScalarValue, Value, unknown, string>,
    expectation: Expectation
  ): Codec<Value> {
    return new Codec(new Terminal(Codec.#verified(conversion), expectation));
  }

  protected static character(
    this: void,
    ...characters: readonly Codec.CharacterSet[]
  ): Codec<Character> {
    const ranges = new CharacterSet(characters).ranges();

    return Codec.terminal(
      PartialIso.of<UnicodeScalarValue, Character, undefined, string>(
        codePoint =>
          ranges.contains(codePoint)
            ? new Success(new Character(codePoint))
            : new Failure(undefined),
        value =>
          value instanceof Character
            ? new Success(value.codePoint())
            : new Failure(`'${String(value)}' is not a character`)
      ),
      new Characters(ranges)
    );
  }

  protected static literal(this: void, value: string): Codec<Literal> {
    return new Codec(
      new Label(
        new Concatenation(
          Array.from(
            value,
            character =>
              new Label(
                Codec.character(character).#expression,
                Quoted.of(character)
              )
          )
        ),
        Quoted.of(value)
      )
    );
  }

  protected static sequence<Head extends Node, Tail extends readonly Node[]>(
    this: void,
    first: Codec<Head>,
    ...others: { [K in keyof Tail]: Codec<Tail[K]> }
  ): Codec<Sequence<readonly [Head, ...Tail]>> {
    return new Codec(
      new Concatenation([
        first.#expression,
        ...others.map(codec => codec.#expression),
      ])
    );
  }

  protected static choice<
    First extends Node,
    Second extends Node,
    Rest extends readonly Node[],
  >(
    this: void,
    first: Codec<First>,
    second: Codec<Second>,
    ...others: { [K in keyof Rest]: Codec<Rest[K]> }
  ): Codec<Choice<Codec.Alternatives<[First, Second, ...Rest]>>> {
    const alternatives: Expression.Alternatives<UnicodeScalarValue> = [
      ...first.#alternatives,
      ...second.#alternatives,
      ...others.flatMap(codec => codec.#alternatives),
    ];

    return new Codec(new Alternation(alternatives), alternatives);
  }

  protected static list<Separator extends Node, Element extends Node>(
    this: void,
    separator: Codec<Separator>,
    element: Codec<Element>
  ): Codec.Listing<Repetition<Element, Separator>>;

  protected static list<
    Head extends Node,
    Separator extends Node,
    Element extends Node,
  >(
    this: void,
    head: Codec<Head>,
    separator: Codec<Separator>,
    element: Codec<Element>
  ): Codec.Listing<Repetition<Head | Element, Separator>>;

  protected static list(
    this: void,
    first: Codec<Node>,
    second: Codec<Node>,
    third?: Codec<Node>
  ): Codec.Listing<Repetition<Node, Node>> {
    const listed = (
      groups: Range<NonNegativeInteger>
    ): Expression<UnicodeScalarValue> =>
      third
        ? new Separated(
            third.#expression,
            second.#expression,
            Separated.items(groups),
            first.#expression
          )
        : new Leading(second.#expression, first.#expression, groups);

    const repeat = (
      groups: Range<NonNegativeInteger>
    ): Codec<Repetition<Node, Node>> => new Codec(listed(groups));

    return {
      repeat,
      many: () => repeat(Range.atLeast(NonNegativeInteger.of(0))),
      oneOrMore: () => repeat(Range.atLeast(NonNegativeInteger.of(1))),
    };
  }

  protected static readonly builder = {
    character: Codec.character,
    literal: Codec.literal,
    sequence: Codec.sequence,
    choice: Codec.choice,
    list: Codec.list,
  };

  protected static named<const Name extends string, Value extends Node>(
    rule: () => Nonterminal.Rule<Name>,
    body: () => Codec<Value>
  ): Expression<UnicodeScalarValue> {
    return new Naming(new Reference(() => body().#expression), rule);
  }

  parse(input: string): Codec.Parsed<Value> {
    this.#parser ??= new Parser(this.#expression);

    return input.isWellFormed()
      ? this.#parser
          .parse(Point.of(input[Symbol.iterator]().map(UnicodeScalarValue.of)))
          .map(value => value as Value)
      : new Failure(Codec.#surrogate(input));
  }

  print(value: Value): Codec.Printed {
    this.#printer ??= new Printer(this.#expression);

    return this.#printer
      .print(value)
      .map(codePoints => UnicodeScalarValue.join([...codePoints]));
  }

  default(
    presets: Defaults.Presets = new Map()
  ): Result<Value, Expectation | Mismatch> {
    return new Defaults(presets)
      .text(this.#expression)
      .match<Result<Value, Expectation | Mismatch>>({
        onSuccess: text => this.parse(text),
        onFailure: reason => new Failure(reason),
      });
  }

  shortest(): Result<Value, Expectation | Mismatch> {
    return new Defaults()
      .shortest(this.#expression)
      .match<Result<Value, Expectation | Mismatch>>({
        onSuccess: text => this.parse(text),
        onFailure: expectation => new Failure(expectation),
      });
  }

  [preset](text: string): Defaults.Presets {
    const shared = { text };

    return new Map(
      [this.#expression, ...this.#forms].map(key => [key, shared] as const)
    );
  }

  [entry](way: Entries.Way): readonly [Move, Codec<Node>] {
    const [move, part, forms] = way(Codec.#entries, this.#expression);

    return [move, new Codec(part, [part], forms)];
  }

  [narrow](way: Entries.Way): Entries.Narrowed<Codec<Node>> {
    const [move, part] = this[entry](way);

    return { step: slots => move.step(slots), grammar: part };
  }

  [insertion](index: number): Insertion {
    this.#expression.accept(new Insertable(), undefined);

    return new Insertion(
      index,
      this.#separators(),
      this.#entered(Entries.item(0)),
      this.#part(0),
      count => this.#separating(count)
    );
  }

  [insert]<T extends Node>(
    place: Focus<T, Node>,
    index: number
  ): Writer.Place<T, Insertion.Site> {
    const lists = place.focus(Steps.repetition());
    const site = this[insertion](index);

    return {
      modify: update =>
        lists.modify(list => update({ list, insertion: site }).list),
    };
  }

  [route](target: Routing.Target): Junction<Found> {
    return this.#routed.get(
      target,
      () => new Junction(Codec.#routes([target]).exclusive(this.#expression))
    );
  }

  [gaps](
    targets: Pick<Union.Targets<Node>, typeof members>
  ): readonly string[] {
    return this.#gaps.get(targets, () =>
      new Gaps(targets[members]()).from(this.#expression)
    );
  }

  [union]<A extends Node>(targets: Union.Targets<A>): Union<A> {
    return new Union(
      new Junction(
        this.#unions.get(targets, () =>
          Codec.#routes(targets[members]()).exclusive(this.#expression)
        )
      ),
      targets.optic()
    );
  }

  characters(): RangeSet<UnicodeScalarValue> {
    return new Repertoire().of(this.#expression);
  }

  [alphabet](): RangeSet<UnicodeScalarValue> {
    return new CharacterClass().of(this.#expression).match({
      onPresent: ranges => ranges,
      onAbsent: () => {
        const definition = this.definition();

        throw new RangeError(
          `${definition.name() ?? definition.body()} does not match exactly one character`
        );
      },
    });
  }

  [occurrences](target: Routing.Target): readonly Found[] {
    return this.#occurrences.get(target, () =>
      new Occurrences(target, Codec.#finding).from(this.#expression)
    );
  }

  [write]<T extends Node>(
    place: Focus<T, Node>,
    update: (text: string) => string
  ): Codec.Parsed<T> {
    return new Writer(node => {
      const text = update(String(node));

      return this.#formed(node)
        .filter(() => !this.#holds(node))
        .match<Codec.Parsed<Node>>({
          onPresent: form => form.parse(text),
          onAbsent: () => this.parse(text),
        });
    }).write(place);
  }

  is(node: Node): node is Value {
    return this.#holds(node) || this.#formed(node).present();
  }

  #holds(node: Node): boolean {
    this.#printer ??= new Printer(this.#expression);

    return this.#printer.print(node).ok();
  }

  #formed(node: Node): Maybe<Codec<Node>> {
    this.#formCodecs ??= this.#forms.map(form => new Codec(form));

    return Maybe.from(this.#formCodecs.find(form => form.#holds(node)));
  }

  optic(): Prism<Node, Value, undefined> {
    return Prism.fromPredicate(
      node => this.is(node),
      () => undefined
    );
  }

  definition(): Definition {
    return new Definitions(this.#expression).root();
  }

  definitions(): Iterable<Definition> {
    return new Definitions(this.#expression);
  }

  elements<Name extends string, Elements extends Node>(
    this: Codec<Nonterminal<Name, Elements>>
  ): Codec<Elements> {
    return this.#part(0);
  }

  at<T extends readonly Node[], const I extends Node.Index<T>>(
    this: Codec<Sequence<T>>,
    index: I
  ): Codec<T[I]> {
    return this.#part(index);
  }

  alternative<T extends readonly Node[], const I extends Node.Index<T>>(
    this: Codec<Choice<T>>,
    index: I
  ): Codec<T[I]> {
    return this.#part(index);
  }

  list<E extends Node, S extends Node = never>(
    this: Codec<Option<Repetition<E, S>>>
  ): Codec<Repetition<E, S>> {
    return this.#entered(Entries.list());
  }

  value<T extends Node>(this: Codec<Option<T>>): Codec<T> {
    return this.#part(0);
  }

  element<A extends Node, S extends Node = never>(
    this: Codec<Repetition<A, S>>
  ): Codec<A> {
    return this.#part(0);
  }

  separator<A extends Node, S extends Node>(
    this: Codec<Repetition<A, S>>
  ): Codec<S> {
    return this.#part(1);
  }

  separators<A extends Node, S extends Node>(
    this: Codec<Repetition<A, S>>
  ): readonly Codec<S>[] {
    return this.#separators();
  }

  head<A extends Node, S extends Node = never>(
    this: Codec<Repetition<A, S>>
  ): Codec<A> {
    return this.#entered(Entries.item(0));
  }

  separating<A extends Node, S extends Node = never>(
    this: Codec<Repetition<A, S>>,
    count: number
  ): number {
    return this.#separating(count);
  }

  items<A extends Node, S extends Node = never>(
    this: Codec<Repetition<A, S>>
  ): Items<A> {
    return new Items(this.head(), this.element());
  }

  or<Alternative extends Node>(
    next: Codec<Alternative>
  ): Codec<Choice<Codec.Alternatives<[Value, Alternative]>>> {
    return Codec.choice(this, next);
  }

  optional(): Codec<Option<Value>> {
    return new Codec(new Optional(this.#expression));
  }

  repeat(bounds: Range<NonNegativeInteger>): Codec<Repetition<Value>> {
    return new Codec(new Repeated(this.#expression, bounds));
  }

  times(count: number): Codec<Repetition<Value>> {
    return this.repeat(Range.singleton(NonNegativeInteger.of(count)));
  }

  many(): Codec<Repetition<Value>> {
    return this.repeat(Range.atLeast(NonNegativeInteger.of(0)));
  }

  oneOrMore(): Codec<Repetition<Value>> {
    return this.repeat(Range.atLeast(NonNegativeInteger.of(1)));
  }

  restricted(...characters: readonly Codec.CharacterSet[]): Codec<Value> {
    const restriction = new Restriction(new CharacterSet(characters).ranges());

    const [first, ...others] = this.#alternatives;

    return new Codec(restriction.rewrite(this.#expression), [
      restriction.rewrite(first),
      ...others.map(other => restriction.rewrite(other)),
    ]);
  }

  caseless(): Codec<Value> {
    const caseless = new Caseless(
      characters => Codec.character(characters.ranges()).#expression
    );
    const [first, ...others] = this.#alternatives;

    return new Codec(
      caseless.rewrite(this.#expression),
      others.length > 0
        ? [
            caseless.rewrite(first),
            ...others.map(other => caseless.rewrite(other)),
          ]
        : undefined
    );
  }

  label(name: string): Codec<Value> {
    const expectation = new Named(name);
    const [first, ...others] = this.#alternatives;

    return new Codec(
      new Label(this.#expression, expectation),
      others.length > 0
        ? [
            new Label(first, expectation),
            ...others.map(other => new Label(other, expectation)),
          ]
        : undefined
    );
  }

  #entered<Part extends Node>(way: Entries.Way): Codec<Part> {
    const [, part] = way(Codec.#entries, this.#expression);

    return new Codec(part);
  }

  #separators<Part extends Node>(): readonly Codec<Part>[] {
    return new Parts(this.#expression)
      .from(1)
      .slice(0, 1)
      .map(part => new Codec<Part>(part));
  }

  #separating(count: number): number {
    return this.#expression.accept(new Separating(), count);
  }

  #part<Part extends Node>(index: number): Codec<Part> {
    return new Codec(new Parts(this.#expression).at(index));
  }

  static #surrogate(input: string): Mismatch {
    const origin = Point.of(input);
    const { rest } = origin.span(character => character.isWellFormed());
    const unit = String(rest.peek()).charCodeAt(0).toString(16).toUpperCase();

    return new Mismatch(
      rest.distanceFrom(origin),
      [new Named('a character')],
      `'\\u${unit}'`
    );
  }

  static #routes<R extends Routing.Target>(
    targets: readonly R[]
  ): Routes<R, Found> {
    return new Routes(targets, Codec.#entries, Codec.#finding);
  }

  static #finding(
    this: void,
    target: Routing.Target,
    expression: Expression<UnicodeScalarValue>
  ): Found {
    return Codec.#found
      .get(target, () => new Cache(new WeakMap()))
      .get(
        expression,
        () => new Found(target, target.restricting(new Codec(expression)))
      );
  }

  static #verified<Source, Value, Reason>(
    conversion: PartialIso<Source, Value, Reason, string>
  ): PartialIso<Source, Value, Reason, string> {
    const verified = PartialIso.of(
      FallibleMorphism.id<Source>(),
      FallibleMorphism.fromPredicate(
        (source: Source) => conversion.to(source).ok(),
        source => `'${String(source)}' does not belong to this rule`
      )
    ).andThen(conversion);

    return PartialIso.of(
      (source: Source) => conversion.to(source),
      (value: Value) => verified.from(value)
    );
  }
}
