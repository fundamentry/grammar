import { Optional, Prism } from '@fundamentry/category';
import { Option } from '@fundamentry/coproduct';
import { type RangeSet } from '@fundamentry/range';
import { type UnicodeScalarValue } from '@fundamentry/scalar';

import {
  alphabet,
  type Codec,
  Forwarding,
  gaps,
  Junction,
  members,
  type Insertion,
  insert,
  Misfit,
  narrow,
  type Entries,
  occurrences,
  Route,
  type Routing,
  type Slots,
  union,
  Union,
  write,
  Writer,
} from '#project/codec';
import { type Focus, type Node } from '#project/tree';

import { type Rule } from './Rule.js';
import { enclose, reach, select, Selection, trace } from './Selection.js';

export namespace Rules {
  export type Of<R extends readonly Rule.Any[]> = R &
    Rules.Selecting<Rule.Selected<R[number]>>;

  export type Selecting<N extends Node> = readonly [
    Rule.Any<string, N>,
    ...Rule.Any<string, N>[],
  ];

  export interface Owned {
    readonly rule: Union.Member;

    readonly node: Node;
  }
}

export class Rules<
  const R extends readonly Rule.Any[],
  const Name extends string = string,
> extends Forwarding {
  readonly #rules: Rules.Of<R>;

  readonly #name: Name;

  readonly #union: Union<Rule.Selected<R[number]>>;

  constructor(rules: Rules.Of<R>, name: Name) {
    super();

    this.#rules = rules;
    this.#name = name;
    this.#union = Union.of(this);
  }

  name(): Name {
    return this.#name;
  }

  as<const N extends string>(name: N): Rules<R, N> {
    return new Rules(this.#rules, name);
  }

  is(node: Node): node is Rule.Selected<R[number]> {
    return this.#rules.some(rule => rule.is(node));
  }

  parse(input: string): Codec.Parsed<Rule.Selected<R[number]>> {
    const [first, ...others]: Rules.Selecting<Rule.Selected<R[number]>> =
      this.#rules;

    return others.reduce<Codec.Parsed<Rule.Selected<R[number]>>>(
      (parsed, rule) =>
        parsed.orElse(mismatch =>
          rule.parse(input).mapError(other => mismatch.or(other))
        ),
      first.parse(input)
    );
  }

  restricted(
    ...characters: readonly Codec.CharacterSet[]
  ): Rules<Rules.Selecting<Rule.Selected<R[number]>>, Name> {
    const [first, ...others]: Rules.Selecting<Rule.Selected<R[number]>> =
      this.#rules;

    return new Rules<Rules.Selecting<Rule.Selected<R[number]>>, Name>(
      [
        first.restricted(...characters),
        ...others.map(other => other.restricted(...characters)),
      ],
      this.#name
    );
  }

  optic(): Prism<Node, Rule.Selected<R[number]>, undefined> {
    return Prism.fromPredicate(
      node => this.is(node),
      () => undefined
    );
  }

  path(): Selection.Path<Rule.Selected<R[number]>> {
    return Selection[trace](this);
  }

  in<T extends Node>(
    tree: T
  ): Selection<T, Rule.Selected<R[number]>, Rules<R>> {
    return Selection[select](tree, this);
  }

  [alphabet](): RangeSet<UnicodeScalarValue> {
    const [first, ...others]: Rules.Selecting<Rule.Selected<R[number]>> =
      this.#rules;

    return others.reduce(
      (united, other) => united.union(other[alphabet]()),
      first[alphabet]()
    );
  }

  [members](): readonly Union.Member[] {
    return this.#rules.flatMap(rule => rule[members]());
  }

  [reach](routes: Routing): Selection.Reached<Union<Rule.Selected<R[number]>>> {
    const grammar = routes[union](this).required(this[members](), routes);

    return {
      step: () => Optional.id(),
      grammar,
      gaps: routes[gaps](this),
      removing: (node, slots) => grammar.removing(node, slots),
    };
  }

  [enclose](routes: Routing): Union<Rule.Selected<R[number]>> {
    return new Union(
      new Junction(
        this[members]().map(member => {
          const [found = member]: readonly Union.Member[] =
            routes[occurrences](member);

          return Route.to(found);
        })
      ),
      this.optic()
    );
  }

  [narrow](way: Entries.Way): Entries.Narrowed<Union<Node>> {
    return this.#union[narrow](way);
  }

  [insert]<T extends Node>(
    place: Focus<T, Node>,
    index: number,
    slots: Slots
  ): Writer.Place<T, Insertion.Site> {
    return this.#union[insert](place, index, slots);
  }

  protected forwarded(): Union<Rule.Selected<R[number]>> {
    return this.#union;
  }

  [write]<T extends Node>(
    place: Focus<T, Node>,
    update: (text: string) => string
  ): Misfit.Written<T> {
    const rules = this[members]();

    const parsed = (
      rule: Union.Member,
      text: string
    ): Misfit.Written<Rules.Owned> =>
      rule
        .parse(text)
        .map<Rules.Owned>(node => ({ rule, node }))
        .orElse(mismatch => Misfit.among(rules, text, mismatch));

    return new Writer(({ rule, node }: Rules.Owned) =>
      parsed(rule, update(String(node)))
    ).write(
      place.focus(
        Prism.of(
          node =>
            Option.from(rules.find(rule => rule.is(node)))
              .map(rule => ({ rule, node }))
              .orFail(undefined),
          ({ node }) => node
        )
      )
    );
  }
}
