import { type Optic, Optional, Prism } from '@fundamentry/category';
import {
  Absent,
  Failure,
  Option as Maybe,
  type Result,
  Success,
} from '@fundamentry/coproduct';
import { type RangeSet } from '@fundamentry/range';
import { type UnicodeScalarValue } from '@fundamentry/scalar';

import {
  type Codec,
  type Defaults,
  Displaced,
  Entries,
  insert,
  Insertion,
  Settlement,
  type Displacement,
  type Items,
  Misfit,
  narrow,
  preset,
  type Routing,
  Slots,
  type Steps,
  type Union,
  write,
  Writer,
} from '#project/codec';
import {
  type Choice,
  Focus,
  type Node,
  type Nonterminal,
  type Option,
  type Loss,
  Objection,
  type Omission,
  Repetition,
  type Sequence,
  View,
} from '#project/tree';

import { type Production } from './Production.js';
import { type Rule } from './Rule.js';
import { type Rules } from './Rules.js';

export const select: unique symbol = Symbol('select');

export const reach: unique symbol = Symbol('reach');

export const enclose: unique symbol = Symbol('enclose');

export const trace: unique symbol = Symbol('trace');

export namespace Selection {
  export type Of<S> = [Rule.Selected<S>] extends [never]
    ? Node
    : Rule.Selected<S>;

  export interface Kinds<
    T extends Node,
    A extends Node,
    D extends Displacement,
  > {
    bound: Any<T, A, D>;
    unbound: Path<A, D>;
  }

  export interface Exact<T extends Node, A extends Node> {
    bound: Selection<T, A>;
    unbound: Path<A>;
  }

  export type Kind = keyof Kinds<Node, Node, never>;

  export interface Navigation<
    K extends Kind,
    T extends Node,
    A extends Node,
    D extends Displacement,
  > {
    keeping(...parts: readonly Rule.Any[]): Kinds<T, A, Displacement>[K];

    where(
      predicate: (value: A, index: number, values: readonly A[]) => boolean
    ): Kinds<T, A, D>[K];

    to<Name extends string, Elements extends Node>(
      rule: Production<Name, Elements>
    ): Exact<T, Nonterminal<Name, Elements>>[K];

    to<S extends Rule.Any>(rule: S): Kinds<T, Selection.Of<S>, never>[K];

    within<Name extends string, Elements extends Node>(
      rule: Production<Name, Elements>
    ): Exact<T, Nonterminal<Name, Elements>>[K];

    within<const R extends readonly Rule.Any[]>(
      rules: Rules<R>
    ): Kinds<T, Rule.Selected<R[number]>, never>[K];

    elements<Name extends string, Elements extends Node>(
      this: Kinds<T, Nonterminal<Name, Elements>, D>[K]
    ): Kinds<T, Elements, never>[K];

    at<U extends readonly Node[], const I extends Node.Index<U>>(
      this: Kinds<T, Sequence<U>, D>[K],
      index: I
    ): Kinds<T, U[I], never>[K];

    value<U extends Node>(
      this: Kinds<T, Option<U>, D>[K]
    ): Kinds<T, U, never>[K];

    alternative<U extends readonly Node[], const I extends Node.Index<U>>(
      this: Kinds<T, Choice<U>, D>[K],
      index: I
    ): Kinds<T, U[I], never>[K];

    element<E extends Node, S extends Node = never>(
      this: Kinds<T, Repetition<E, S>, D>[K],
      index: number
    ): Kinds<T, E, never>[K];

    first<E extends Node, S extends Node = never>(
      this: Kinds<T, Repetition<E, S>, D>[K]
    ): Kinds<T, E, never>[K];

    last<E extends Node, S extends Node = never>(
      this: Kinds<T, Repetition<E, S>, D>[K]
    ): Kinds<T, E, never>[K];

    list<E extends Node, S extends Node = never>(
      this: Kinds<T, Option<Repetition<E, S>>, D>[K]
    ): Kinds<T, Repetition<E, S>, never>[K];
  }

  export interface Path<
    A extends Node = Node,
    D extends Displacement = never,
  > extends Navigation<'unbound', never, A, D> {
    in<X extends Node>(tree: X): Any<X, A, D>;

    name(): string;

    characters(): RangeSet<UnicodeScalarValue>;
  }

  export interface Any<
    T extends Node,
    A extends Node = Node,
    D extends Displacement = never,
  >
    extends View<A>, Navigation<'bound', T, A, D> {
    only(): A;

    name(): string;

    in<X extends Node>(tree: X): Any<X, A, D>;

    characters(): RangeSet<UnicodeScalarValue>;

    set(value: A): T;

    set(text: string): Misfit.Written<T, D>;

    modify(update: (value: A) => A): T;

    edit(update: (text: string) => string): Misfit.Written<T, D>;

    remove(): Codec.Removed<T, D>;

    prune(): Codec.Removed<T, D>;

    insert<E extends Node, S extends Node = never>(
      this: Selection.Any<T, Repetition<E, S>, D>,
      index: number,
      element: E
    ): T;

    insert<E extends Node, S extends Node = never>(
      this: Selection.Any<T, Repetition<E, S>, D>,
      index: number,
      text: string
    ): Displacement.Parsed<T, D>;

    insert<E extends Node, S extends Node = never>(
      this: Selection.Any<T, Repetition<E, S>, D>,
      index: number,
      element: E | string
    ): T | Displacement.Parsed<T, D>;

    append<E extends Node, S extends Node = never>(
      this: Selection.Any<T, Repetition<E, S>, D>,
      element: E
    ): T;

    append<E extends Node, S extends Node = never>(
      this: Selection.Any<T, Repetition<E, S>, D>,
      text: string
    ): Displacement.Parsed<T, D>;

    prepend<E extends Node, S extends Node = never>(
      this: Selection.Any<T, Repetition<E, S>, D>,
      element: E
    ): T;

    prepend<E extends Node, S extends Node = never>(
      this: Selection.Any<T, Repetition<E, S>, D>,
      text: string
    ): Displacement.Parsed<T, D>;
  }

  export type Route = <X extends Node>(tree: X, slots: Slots) => Focus<X, Node>;

  export type Keeping<
    T extends Node,
    A extends Node = Node,
    G extends Grammar<A> = Codec<A>,
  > = Selection<T, A, G, Displacement>;

  export interface Grammar<A> extends Routing {
    characters(): RangeSet<UnicodeScalarValue>;

    optic(
      slots: Slots
    ): Optic<Exclude<Optic.Kind, 'traversal'>, Node, A, unknown>;

    [preset](text: string): Defaults.Presets;

    [narrow](way: Entries.Way): Entries.Narrowed<Grammar<Node>>;

    [insert]<T extends Node>(
      place: Focus<T, Node>,
      index: number,
      slots: Slots
    ): Writer.Place<T, Insertion.Site>;

    [write]<T extends Node>(
      place: Focus<T, Node>,
      update: (text: string) => string,
      slots: Slots
    ): Misfit.Written<T>;
  }

  export interface Target<A> extends Grammar<A> {
    name(): string;

    is(node: Node): node is A & Node;
  }

  export interface Reached<H> {
    readonly step: (slots: Slots) => Steps.Step;

    readonly grammar: H;

    readonly gaps: readonly string[];

    readonly removing: Removing;
  }

  export type Removal<T extends Node> = (
    settle: (node: Node) => Displacement.Parsed<Node>,
    rescue: (node: Node) => Result<Node, Maybe<Displacement>>
  ) => Codec.Removed<T, Displacement>;

  export type Removing = (
    node: Node,
    slots: Slots
  ) => Result<Node, Maybe<Displacement>>;

  export interface Source {
    readonly path: Route;

    readonly step: (slots: Slots) => Steps.Step;

    readonly removing: Removing;
  }

  export interface Required {
    readonly candidate: Misfit.Candidate;

    reached(tree: Node): boolean;
  }

  export interface Destination<H> extends Misfit.Candidate {
    [reach](routes: Routing): Reached<H>;
  }

  export interface Enclosed<B, H> {
    name(): string;

    is(node: Node): node is B & Node;

    [enclose](routes: Routing): H;
  }
}

export class Selection<
  T extends Node,
  A extends Node,
  G extends Selection.Grammar<A> = Codec<A>,
  D extends Displacement = never,
>
  extends View<A>
  implements Selection.Any<T, A, D>
{
  readonly #tree: () => T;

  readonly #path: Selection.Route;

  readonly #grammar: G;

  readonly #gaps: readonly string[];

  readonly #passes: (tree: Node) => boolean;

  readonly #name: string;

  readonly #bound: () => RangeSet<UnicodeScalarValue>;

  readonly #kept?: readonly Rule.Any[];

  readonly #source?: Selection.Source;

  readonly #required?: Selection.Required;

  private constructor(
    tree: () => T,
    path: Selection.Route,
    grammar: G,
    gaps: readonly string[],
    passes: (tree: Node) => boolean,
    name: string,
    bound: () => RangeSet<UnicodeScalarValue>,
    kept?: readonly Rule.Any[],
    source?: Selection.Source,
    required?: Selection.Required
  ) {
    super(() =>
      path(tree(), Slots.edit).focus(grammar.optic(Slots.edit)).values()
    );

    this.#tree = tree;
    this.#path = path;
    this.#grammar = grammar;
    this.#gaps = gaps;
    this.#passes = passes;
    this.#name = name;
    this.#bound = bound;
    this.#kept = kept;
    this.#source = source;
    this.#required = required;
  }

  static [select]<
    T extends Node,
    B extends Node,
    H extends Selection.Target<B>,
  >(tree: T, target: H): Selection<T, B, H> {
    return Selection[trace]<B, H>(target).in(tree);
  }

  static [trace]<B extends Node, H extends Selection.Target<B>>(
    target: H
  ): Selection<never, B, H> {
    return new Selection(
      () => {
        throw new RangeError('A path selects nothing until it is in a tree');
      },
      root => Focus.of(root, (node): node is Node => target.is(node)),
      target,
      [],
      () => true,
      target.name(),
      () => target.characters()
    );
  }

  in<X extends Node>(tree: X): Selection<X, A, G, D> {
    return new Selection(
      () => tree,
      this.#path,
      this.#grammar,
      this.#gaps,
      this.#passes,
      this.#name,
      this.#bound,
      this.#kept,
      this.#source,
      this.#required
    );
  }

  #place(slots: Slots): Focus<T, Node> {
    return this.#path(this.#tree(), slots);
  }

  #focus(): Focus<T, A> {
    return this.#place(Slots.edit).focus(this.#grammar.optic(Slots.edit));
  }

  only(): A {
    if (this.#gaps.length > 0)
      throw new RangeError(
        `Exactly one node is not guaranteed at ${this.#gaps.join(', ')}`
      );

    const values = this.values().toArray();
    const [value] = values;

    if (value && values.length === 1) return value;

    throw new RangeError(
      `Expected exactly one node, found ${String(values.length)}`
    );
  }

  set(value: A): T;

  set(text: string): Misfit.Written<T, D>;

  set(value: A | string): T | Misfit.Written<T, Displacement> {
    const presets = Slots.fill.presetting(this.#grammar[preset](String(value)));
    const slots = this.#kept ? presets.keeping(this.#kept) : presets;
    const place = this.#place(slots);

    return typeof value === 'string'
      ? this.#spliced(this.#written(place, value, slots), () => value)
      : this.#put(place, value, slots);
  }

  #spliced(
    written: Misfit.Written<T, Displacement>,
    update: (text: string) => string
  ): Misfit.Written<T, Displacement> {
    const settlement = new Settlement(this.#kept);
    const selected = new Set<Node>(this.values());

    return written.orElse(refusal =>
      Maybe.from(this.#kept)
        .filter(() => refusal instanceof Misfit && selected.size > 0)
        .map(() =>
          Focus.of(this.#tree(), (node): node is Node => selected.has(node))
            .splice(update, node => settlement.settle(node))
            .flatMap(tree => settlement.settled(tree))
        )
        .getOr(new Failure(refusal))
    );
  }

  #put(place: Focus<T, Node>, value: A, slots: Slots): T {
    const placed: A[] = [];

    const tree = place.focus(this.#grammar.optic(slots)).modify(() => {
      placed.push(value);

      return value;
    });

    return this.#refusal(placed, candidate =>
      Misfit.of(candidate, String(value))
    ).match({
      onPresent: refusal => {
        throw new RangeError(String(refusal.error()));
      },
      onAbsent: () => this.#settled(placed, tree),
    });
  }

  #written(
    place: Focus<T, Node>,
    text: string,
    slots: Slots
  ): Misfit.Written<T, Displacement> {
    const placed: string[] = [];

    const update = () => {
      placed.push(text);

      return text;
    };

    return Displaced.caught(() =>
      this.#grammar[write](place, update, slots)
    ).flatMap(tree =>
      this.#refusal(placed, candidate => Misfit.of(candidate, text))
        .map<Misfit.Written<T, Displacement>>(refusal => refusal)
        .getOr(new Success(this.#settled(placed, tree)))
    );
  }

  #refusal(
    placed: readonly unknown[],
    refuse: (candidate: Misfit.Candidate) => ReturnType<typeof Misfit.of>
  ) {
    return Maybe.from(this.#required)
      .filter(() => placed.length === 0)
      .filter(() => this.#passes(this.#tree()))
      .filter(required => !required.reached(this.#tree()))
      .map(required => refuse(required.candidate));
  }

  #settled(placed: readonly unknown[], tree: T): T {
    return Maybe.from(tree)
      .filter(() => placed.length > 0)
      .getOr(this.#tree());
  }

  keeping(...parts: readonly Rule.Any[]): Selection.Keeping<T, A, G> {
    return new Selection(
      this.#tree,
      this.#path,
      this.#grammar,
      this.#gaps,
      this.#passes,
      this.#name,
      this.#bound,
      parts,
      this.#source,
      this.#required
    );
  }

  modify(update: (value: A) => A): T {
    return this.#focus().modify(update);
  }

  edit(update: (text: string) => string): Misfit.Written<T, D>;

  edit(update: (text: string) => string): Misfit.Written<T, Displacement> {
    const placed: string[] = [];

    return this.#spliced(
      this.#grammar
        [write](
          this.#place(Slots.edit),
          text => {
            placed.push(text);

            return update(text);
          },
          Slots.edit
        )
        .flatMap(tree =>
          this.#refusal(
            placed,
            candidate => new Failure(Insertion.missing(candidate.name()))
          )
            .map<Misfit.Written<T>>(refusal => refusal)
            .getOr(new Success(this.#settled(placed, tree)))
        ),
      update
    );
  }

  remove(): Codec.Removed<T, D>;

  remove(): Codec.Removed<T, Displacement> {
    return this.#removed((settle, rescue) =>
      this.#focus().remove(settle, rescue)
    );
  }

  prune(): Codec.Removed<T, D>;

  prune(): Codec.Removed<T, Displacement> {
    return this.#removed((settle, rescue) =>
      this.#focus().prune(settle, rescue)
    );
  }

  #removed(removal: Selection.Removal<T>): Codec.Removed<T, Displacement> {
    const settlement = new Settlement(this.#kept);
    const switching = Maybe.from(this.#kept).flatMap(parts =>
      Maybe.from(this.#source).map(source => ({
        source,
        slots: Slots.fill.keeping(parts),
      }))
    );
    const sources = new Set<Node>(
      switching
        .map(({ source }) =>
          source.path(this.#tree(), Slots.edit).values().toArray()
        )
        .getOr([])
    );

    const rescue = (node: Node) =>
      switching.match<Result<Node, Maybe<Displacement>>>({
        onPresent: ({ source, slots }) =>
          Selection.#switched(
            Focus.of(node, (inner): inner is Node => sources.has(inner)),
            source.removing,
            slots
          ),
        onAbsent: () => new Failure(new Absent()),
      });

    const switched = (objection: Omission | Loss) =>
      switching.match<Codec.Removed<T, Displacement>>({
        onPresent: ({ source, slots }) =>
          Selection.#switched(
            source.path(this.#tree(), Slots.edit),
            source.removing,
            slots
          ).mapError(blame => blame.getOr(objection)),
        onAbsent: () => new Failure(objection),
      });

    return removal(node => settlement.settle(node), rescue).match<
      Codec.Removed<T, Displacement>
    >({
      onSuccess: removed => settlement.settled(removed),
      onFailure: reason =>
        reason instanceof Objection ? switched(reason) : new Failure(reason),
    });
  }

  static #switched<X extends Node>(
    place: Focus<X, Node>,
    removing: Selection.Removing,
    slots: Slots
  ): Result<X, Maybe<Displacement>> {
    const blamed: Maybe<Displacement>[] = [new Absent()].filter(
      () => !place.find().present()
    );

    const written = place.modify(node =>
      removing(node, slots).match({
        onSuccess: removed => removed,
        onFailure: blame => {
          blamed.push(blame);

          return node;
        },
      })
    );

    const [blame] = [...blamed.filter(found => found.present()), ...blamed];

    return Maybe.from(blame)
      .map<Result<X, Maybe<Displacement>>>(found => new Failure(found))
      .getOr(new Success(written));
  }

  insert<E extends Node, S extends Node = never>(
    this: Selection.Any<T, Repetition<E, S>, D>,
    index: number,
    element: E
  ): T;

  insert<E extends Node, S extends Node = never>(
    this: Selection.Any<T, Repetition<E, S>, D>,
    index: number,
    text: string
  ): Displacement.Parsed<T, D>;

  insert<E extends Node, S extends Node = never>(
    this: Selection.Any<T, Repetition<E, S>, D>,
    index: number,
    element: E | string
  ): T | Displacement.Parsed<T, D>;

  insert(index: number, element: Node | string): T | Displacement.Parsed<T> {
    const lists = new Set<Node>(this.values());
    const presets = Slots.fill
      .presetting(this.#grammar[preset](String(element)))
      .inserting();
    const slots = this.#kept ? presets.keeping(this.#kept) : presets;
    const place = this.#grammar[insert](this.#place(slots), index, slots);
    const inserted: Node[] = [];
    const begun = (list: Repetition<Node, Node>) => {
      inserted.push(list);

      return lists.has(list) ? list : new Repetition<Node, Node>([]);
    };
    const refusal = () =>
      Maybe.from(Insertion.missing(this.#name)).filter(
        () => inserted.length === 0 && this.#passes(this.#tree())
      );
    const refused = (tree: T) =>
      refusal().match({
        onPresent: mismatch => {
          throw new RangeError(String(mismatch));
        },
        onAbsent: () => tree,
      });

    return typeof element === 'string'
      ? Displaced.caught(() =>
          new Writer<Insertion.Site>(site =>
            site.insertion
              .text(begun(site.list), element)
              .map(list => ({ ...site, list }))
          ).write(place)
        ).flatMap(tree =>
          refusal()
            .map<Displacement.Parsed<T>>(mismatch => new Failure(mismatch))
            .getOr(new Success(tree))
        )
      : refused(
          place.modify(site => ({
            ...site,
            list: site.insertion.node(begun(site.list), element).match({
              onSuccess: list => list,
              onFailure: mismatch => {
                throw new RangeError(
                  `Cannot demote the head: ${String(mismatch)}`
                );
              },
            }),
          }))
        );
  }

  append<E extends Node, S extends Node = never>(
    this: Selection.Any<T, Repetition<E, S>, D>,
    element: E
  ): T;

  append<E extends Node, S extends Node = never>(
    this: Selection.Any<T, Repetition<E, S>, D>,
    text: string
  ): Displacement.Parsed<T, D>;

  append(
    this: Selection.Any<T, Repetition<Node, Node>, D>,
    element: Node | string
  ): T | Displacement.Parsed<T, D> {
    return this.insert(Infinity, element);
  }

  prepend<E extends Node, S extends Node = never>(
    this: Selection.Any<T, Repetition<E, S>, D>,
    element: E
  ): T;

  prepend<E extends Node, S extends Node = never>(
    this: Selection.Any<T, Repetition<E, S>, D>,
    text: string
  ): Displacement.Parsed<T, D>;

  prepend(
    this: Selection.Any<T, Repetition<Node, Node>, D>,
    element: Node | string
  ): T | Displacement.Parsed<T, D> {
    return this.insert(0, element);
  }

  where(
    predicate: (value: A, index: number, values: readonly A[]) => boolean
  ): Selection<T, A, G, D> {
    const decided = new WeakMap<Node, ReadonlySet<Node>>();

    const passed = (tree: Node): ReadonlySet<Node> =>
      Maybe.from(decided.get(tree)).match({
        onPresent: values => values,
        onAbsent: () => {
          const values = new Set<Node>(
            this.#path(tree, Slots.edit)
              .focus(this.#grammar.optic(Slots.edit))
              .values()
              .toArray()
              .filter(predicate)
          );

          decided.set(tree, values);

          return values;
        },
      });

    const passing =
      (step: (slots: Slots) => Steps.Step) =>
      (slots: Slots, kept: ReadonlySet<Node>) => {
        const values = Optional.id<Node>()
          .andThen(step(slots))
          .andThen(this.#grammar.optic(slots));

        return Prism.fromPredicate(
          (node: Node): node is Node =>
            values.preview(node).match({
              onSuccess: value => kept.has(value),
              onFailure: () => false,
            }),
          () => undefined
        );
      };

    const here = passing(() => Optional.id<Node>());

    const narrowed = (source: Selection.Source): Selection.Source => {
      const holding = passing(source.step);

      return {
        ...source,
        path: (tree, slots) =>
          source.path(tree, slots).focus(holding(slots, passed(tree))),
      };
    };

    return new Selection(
      this.#tree,
      (tree, slots) => this.#path(tree, slots).focus(here(slots, passed(tree))),
      this.#grammar,
      [...this.#gaps, '/where'],
      tree => passed(tree).size > 0,
      this.#name,
      this.#bound,
      this.#kept,
      this.#source && narrowed(this.#source)
    );
  }

  name(): string {
    return this.#name;
  }

  characters(): RangeSet<UnicodeScalarValue> {
    return this.#grammar.characters().intersection(this.#bound());
  }

  focus<B>(
    optic: Optic<Exclude<Optic.Kind, 'traversal'>, A, B, unknown>
  ): Focus<T, B> {
    return this.#focus().focus(optic);
  }

  to<Name extends string, Elements extends Node>(
    rule: Production<Name, Elements>
  ): Selection<T, Nonterminal<Name, Elements>>;

  to<const R extends readonly Rule.Any[]>(
    rules: Rules<R>
  ): Selection<T, Rule.Selected<R[number]>, Union<Rule.Selected<R[number]>>>;

  to<S extends Rule.Any>(
    rule: S
  ): Selection<T, Selection.Of<S>, Selection.Grammar<Selection.Of<S>>>;

  to<B extends Node, H extends Selection.Grammar<B>>(
    target: Selection.Destination<H>
  ): Selection<T, B, H> {
    const { step, grammar, gaps, removing } = target[reach](this.#grammar);
    const path: Selection.Route = (tree, slots) =>
      this.#path(tree, slots).focus(step(slots));

    return new Selection(
      this.#tree,
      path,
      grammar,
      [...this.#gaps, ...gaps],
      this.#passes,
      target.name(),
      () => this.characters(),
      undefined,
      { path: this.#path, step, removing },
      {
        candidate: target,
        reached: tree =>
          path(tree, Slots.edit)
            .focus(grammar.optic(Slots.edit))
            .values()
            .some(() => true),
      }
    );
  }

  within<Name extends string, Elements extends Node>(
    rule: Production<Name, Elements>
  ): Selection<T, Nonterminal<Name, Elements>>;

  within<const R extends readonly Rule.Any[]>(
    rules: Rules<R>
  ): Selection<T, Rule.Selected<R[number]>, Union<Rule.Selected<R[number]>>>;

  within<B extends Node, H extends Selection.Grammar<B>>(
    target: Selection.Enclosed<B, H>
  ): Selection<T, B, H> {
    return new Selection(
      this.#tree,
      (tree, slots) =>
        this.#path(tree, slots)
          .focus(this.#grammar.optic(slots))
          .within((node): node is Node => target.is(node)),
      target[enclose](this.#grammar),
      [...this.#gaps, '/within'],
      this.#passes,
      target.name(),
      () => this.characters()
    );
  }

  elements<Name extends string, Elements extends Node>(
    this: Selection<
      T,
      Nonterminal<Name, Elements>,
      Codec<Nonterminal<Name, Elements>>,
      D
    >
  ): Selection<T, Elements>;

  elements<Name extends string, Elements extends Node>(
    this: Selection.Any<T, Nonterminal<Name, Elements>, D>
  ): Selection.Any<T, Elements>;

  elements(): Selection<T, Node, Selection.Grammar<Node>> {
    return this.#narrowed(Entries.part(0), []);
  }

  at<U extends readonly Node[], const I extends Node.Index<U>>(
    this: Selection<T, Sequence<U>, Codec<Sequence<U>>, D>,
    index: I
  ): Selection<T, U[I]>;

  at<U extends readonly Node[], const I extends Node.Index<U>>(
    this: Selection.Any<T, Sequence<U>, D>,
    index: I
  ): Selection.Any<T, U[I]>;

  at(index: number): Selection<T, Node, Selection.Grammar<Node>> {
    return this.#narrowed(Entries.part(index), []);
  }

  element<E extends Node, S extends Node = never>(
    this: Selection<T, Repetition<E, S>, Codec<Repetition<E, S>>, D>,
    index: number
  ): Selection<T, E>;

  element<E extends Node, S extends Node = never>(
    this: Selection.Any<T, Repetition<E, S>, D>,
    index: number
  ): Selection.Any<T, E>;

  element(index: number): Selection<T, Node, Selection.Grammar<Node>> {
    return this.#item(index);
  }

  items<E extends Node, S extends Node = never>(
    this: Selection<T, Repetition<E, S>, Codec<Repetition<E, S>>, D>
  ): Selection<T, E, Items<E>> {
    return new Selection(
      this.#tree,
      (tree, slots) => this.#path(tree, slots).items(),
      this.#grammar.items(),
      [...this.#gaps, '/items'],
      this.#passes,
      this.#name,
      () => this.characters(),
      undefined,
      undefined,
      this.#required
    );
  }

  first<E extends Node, S extends Node = never>(
    this: Selection<T, Repetition<E, S>, Codec<Repetition<E, S>>, D>
  ): Selection<T, E>;

  first<E extends Node, S extends Node = never>(
    this: Selection.Any<T, Repetition<E, S>, D>
  ): Selection.Any<T, E>;

  first(): Selection<T, Node, Selection.Grammar<Node>> {
    return this.#item(0);
  }

  last<E extends Node, S extends Node = never>(
    this: Selection<T, Repetition<E, S>, Codec<Repetition<E, S>>, D>
  ): Selection<T, E>;

  last<E extends Node, S extends Node = never>(
    this: Selection.Any<T, Repetition<E, S>, D>
  ): Selection.Any<T, E>;

  last(): Selection<T, Node, Selection.Grammar<Node>> {
    return this.#item(-1);
  }

  list<E extends Node, S extends Node = never>(
    this: Selection<
      T,
      Option<Repetition<E, S>>,
      Codec<Option<Repetition<E, S>>>,
      D
    >
  ): Selection<T, Repetition<E, S>>;

  list<E extends Node, S extends Node = never>(
    this: Selection.Any<T, Option<Repetition<E, S>>, D>
  ): Selection.Any<T, Repetition<E, S>>;

  list(): Selection.Any<T> {
    return this.#narrowed(Entries.list(), ['/option']);
  }

  value<U extends Node>(
    this: Selection<T, Option<U>, Codec<Option<U>>, D>
  ): Selection<T, U>;

  value<U extends Node>(
    this: Selection.Any<T, Option<U>, D>
  ): Selection.Any<T, U>;

  value(): Selection<T, Node, Selection.Grammar<Node>> {
    return this.#narrowed(Entries.part(0), ['/option']);
  }

  alternative<U extends readonly Node[], const I extends Node.Index<U>>(
    this: Selection<T, Choice<U>, Codec<Choice<U>>, D>,
    index: I
  ): Selection<T, U[I]>;

  alternative<U extends readonly Node[], const I extends Node.Index<U>>(
    this: Selection.Any<T, Choice<U>, D>,
    index: I
  ): Selection.Any<T, U[I]>;

  alternative(index: number): Selection<T, Node, Selection.Grammar<Node>> {
    return this.#narrowed(Entries.part(index), [`/choice[${String(index)}]`]);
  }

  #item(index: number): Selection<T, Node, Selection.Grammar<Node>> {
    return this.#narrowed(Entries.item(index), [`/element[${String(index)}]`]);
  }

  #narrowed(
    way: Entries.Way,
    gaps: readonly string[]
  ): Selection<T, Node, Selection.Grammar<Node>> {
    const { step, grammar } = this.#grammar[narrow](way);

    return new Selection(
      this.#tree,
      (tree, slots) => this.#path(tree, slots).focus(step(slots)),
      grammar,
      [...this.#gaps, ...gaps],
      this.#passes,
      this.#name,
      () => this.characters(),
      undefined,
      undefined,
      this.#required
    );
  }
}
