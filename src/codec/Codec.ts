import { FallibleMorphism, PartialIso, Prism } from '@fundamentry/category';
import { Failure, type Result, Success } from '@fundamentry/coproduct';
import { Range, RangeSet } from '@fundamentry/range';
import { CodePoint, Integer } from '@fundamentry/scalar';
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
import { Defaults, preset } from './Defaults.js';
import { Gaps } from './Gaps.js';
import { Items } from './Items.js';
import { Junction } from './Junction.js';
import { Parts } from './Parts.js';
import { type Route } from './Route.js';
import { Routes } from './Routes.js';
import { gaps, route, union } from './Routing.js';
import { Separating } from './Separating.js';
import { members, Union } from './Union.js';
import { write, Writer } from './Writer.js';

export namespace Codec {
  export type CodePointLike = string | number | CodePoint;

  export type CharacterSet =
    | CodePointLike
    | readonly [from: CodePointLike, to: CodePointLike]
    | Range<CodePoint>
    | RangeSet<CodePoint>;

  export type Parsed<Value> = Result<Value, Mismatch>;

  export type Removed<T, D = never> = Result<T, Omission | Loss | Mismatch | D>;

  export interface Leading<Separator extends Node> {
    readonly leading: Codec<Separator>;
  }

  export interface Listing<Value extends Node> {
    repeat(groups: Range<Integer>): Codec<Value>;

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
  readonly #expression: Expression<CodePoint>;

  readonly #alternatives: Expression.Alternatives<CodePoint>;

  #parser?: Parser<CodePoint>;

  #printer?: Printer<CodePoint>;

  readonly #routed = new Cache<
    Nonterminal.Rule<string>,
    Junction<Nonterminal.Rule<string>>
  >(new WeakMap());

  readonly #unions = new Cache<object, readonly Route<Union.Member>[]>(
    new WeakMap()
  );

  readonly #gaps = new Cache<object, readonly string[]>(new WeakMap());

  protected constructor(
    expression: Expression<CodePoint>,
    alternatives?: Expression.Alternatives<CodePoint>
  ) {
    this.#expression = expression;
    this.#alternatives = alternatives ?? [expression];
  }

  protected static terminal<Value extends Node>(
    this: void,
    conversion: PartialIso<CodePoint, Value, unknown, string>,
    expectation: Expectation
  ): Codec<Value> {
    return new Codec(new Terminal(Codec.#verified(conversion), expectation));
  }

  protected static character(
    this: void,
    ...characters: readonly Codec.CharacterSet[]
  ): Codec<Character> {
    const point = (character: Codec.CodePointLike) =>
      typeof character === 'number'
        ? CodePoint.of(character)
        : CodePoint.of(String(character));

    const bounded = (
      member: Codec.CharacterSet
    ): member is readonly [
      from: Codec.CodePointLike,
      to: Codec.CodePointLike,
    ] => Array.isArray(member);

    const spans = (member: Codec.CharacterSet): readonly Range<CodePoint>[] => {
      if (member instanceof RangeSet) return member.asRanges();

      if (member instanceof Range) return [member];

      if (bounded(member))
        return [Range.closed(point(member[0]), point(member[1]))];

      return [Range.singleton(point(member))];
    };

    const ranges = RangeSet.from(characters.flatMap(spans));

    return Codec.terminal(
      PartialIso.of<CodePoint, Character, undefined, string>(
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
    const alternatives: Expression.Alternatives<CodePoint> = [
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
    const listed = (groups: Range<Integer>): Expression<CodePoint> =>
      third
        ? new Separated(
            third.#expression,
            second.#expression,
            Separated.items(groups),
            first.#expression
          )
        : new Leading(second.#expression, first.#expression, groups);

    const repeat = (groups: Range<Integer>): Codec<Repetition<Node, Node>> =>
      new Codec(listed(groups));

    return {
      repeat,
      many: () => repeat(Range.atLeast(Integer.of(0))),
      oneOrMore: () => repeat(Range.atLeast(Integer.of(1))),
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
  ): Expression<CodePoint> {
    return new Naming(new Reference(() => body().#expression), rule);
  }

  parse(input: string): Codec.Parsed<Value> {
    this.#parser ??= new Parser(this.#expression);

    return input.isWellFormed()
      ? this.#parser
          .parse(Point.of(input[Symbol.iterator]().map(CodePoint.of)))
          .map(value => value as Value)
      : new Failure(Codec.#surrogate(input));
  }

  print(value: Value): Codec.Printed {
    this.#printer ??= new Printer(this.#expression);

    return this.#printer
      .print(value)
      .map(codePoints => Array.from(codePoints, String).join(''));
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
    return new Map([[this.#expression, text]]);
  }

  [route](
    target: Nonterminal.Rule<string>
  ): Junction<Nonterminal.Rule<string>> {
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

  [write]<T extends Node>(
    place: Focus<T, Node>,
    update: (text: string) => string
  ): Codec.Parsed<T> {
    return new Writer(node => this.parse(update(String(node)))).write(place);
  }

  is(node: Node): node is Value {
    this.#printer ??= new Printer(this.#expression);

    return this.#printer.print(node).ok();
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
    return new Parts(this.#expression)
      .from(1)
      .slice(0, 1)
      .map(part => new Codec<S>(part));
  }

  head<A extends Node, S extends Node = never>(
    this: Codec<Repetition<A, S>>
  ): Codec<A> {
    const [, , head] = new Parts(this.#expression).from(0);

    return head ? new Codec(head) : this.element();
  }

  separating<A extends Node, S extends Node = never>(
    this: Codec<Repetition<A, S>>,
    count: number
  ): number {
    return this.#expression.accept(new Separating(), count);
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

  leading(): Codec.Leading<Value> {
    return { leading: this };
  }

  repeat<S extends Node = never, H extends Node = never>(
    bounds: Range<Integer>,
    separator?: Codec<S>,
    head?: Codec<H>
  ): Codec<Repetition<Value | H, S>>;

  repeat<S extends Node>(
    bounds: Range<Integer>,
    separator: Codec.Leading<S>
  ): Codec<Repetition<Value, S>>;

  repeat<S extends Node = never, H extends Node = never>(
    bounds: Range<Integer>,
    separator?: Codec<S> | Codec.Leading<S>,
    head?: Codec<H>
  ): Codec<Repetition<Value | H, S>> {
    return this.#listed(bounds, separator, head);
  }

  times(count: number): Codec<Repetition<Value>> {
    return this.repeat(Range.singleton(Integer.of(count)));
  }

  many<S extends Node = never, H extends Node = never>(
    separator?: Codec<S>,
    head?: Codec<H>
  ): Codec<Repetition<Value | H, S>>;

  many<S extends Node>(
    separator: Codec.Leading<S>
  ): Codec<Repetition<Value, S>>;

  many<S extends Node = never, H extends Node = never>(
    separator?: Codec<S> | Codec.Leading<S>,
    head?: Codec<H>
  ): Codec<Repetition<Value | H, S>> {
    return this.#listed(Range.atLeast(Integer.of(0)), separator, head);
  }

  oneOrMore<S extends Node = never, H extends Node = never>(
    separator?: Codec<S>,
    head?: Codec<H>
  ): Codec<Repetition<Value | H, S>>;

  oneOrMore<S extends Node>(
    separator: Codec.Leading<S>
  ): Codec<Repetition<Value, S>>;

  oneOrMore<S extends Node = never, H extends Node = never>(
    separator?: Codec<S> | Codec.Leading<S>,
    head?: Codec<H>
  ): Codec<Repetition<Value | H, S>> {
    return this.#listed(Range.atLeast(Integer.of(1)), separator, head);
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

  #listed<S extends Node, H extends Node>(
    bounds: Range<Integer>,
    separator?: Codec<S> | Codec.Leading<S>,
    head?: Codec<H>
  ): Codec<Repetition<Value | H, S>> {
    const list = (between: Codec<S> | Codec.Leading<S>) =>
      between instanceof Codec
        ? new Separated(
            this.#expression,
            between.#expression,
            bounds,
            (head ?? this).#expression
          )
        : new Leading(this.#expression, between.leading.#expression, bounds);

    const repeated = (between?: Codec<S> | Codec.Leading<S>) =>
      between ? list(between) : new Repeated(this.#expression, bounds);

    return new Codec(repeated(separator));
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

  static #routes<R extends Nonterminal.Rule<string>>(
    targets: readonly R[]
  ): Routes<R> {
    return new Routes(targets, expression => new Codec(expression));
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
