import { type RangeSet } from '@fundamentry/range';
import { type UnicodeScalarValue } from '@fundamentry/scalar';

import {
  type alphabet,
  CharacterSet,
  Codec,
  type Defaults,
  members,
  type preset,
  type Routing,
  type Union,
} from '#project/codec';
import { type Node, Nonterminal } from '#project/tree';

import { Production } from './Production.js';
import { Renamed } from './Renamed.js';
import { Restricted } from './Restricted.js';
import { Rules } from './Rules.js';
import { type reach, type Selection } from './Selection.js';

export namespace Rule {
  export interface Any<Name extends string = string, N extends Node = Node> {
    name(): Name;

    is(node: Node): node is N;

    parse(input: string): Codec.Parsed<N>;

    restricted(...characters: readonly Codec.CharacterSet[]): Rule.Any<Name, N>;

    characters(): RangeSet<UnicodeScalarValue>;

    in<T extends Node>(tree: T): Selection.Any<T>;

    path(): Selection.Path<N>;

    [members](): readonly Union.Member[];

    [alphabet](): RangeSet<UnicodeScalarValue>;

    [preset](text: string): Defaults.Presets;

    [reach](routes: Routing): Selection.Reached<unknown>;
  }

  export type Selected<R> = R extends {
    is(node: Node): node is infer N extends Node;
  }
    ? N
    : never;

  export type Value<R> = R extends { print(value: infer N): unknown }
    ? N
    : never;

  export type Of<N> =
    N extends Nonterminal<infer Name, infer Elements>
      ? Rule<Name, Elements>
      : never;
}

export class Rule<
  const Name extends string,
  Elements extends Node,
> extends Production<Name, Elements> {
  readonly #name: Name;

  constructor(
    name: Name,
    body: (codec: typeof Codec.builder) => Codec<Elements>
  ) {
    super(
      Codec.named(
        () => this,
        () => body(Codec.builder)
      )
    );
    this.#name = name;
  }

  static any<const R extends readonly Rule.Any[]>(
    ...rules: Rules.Of<R>
  ): Rules<R> {
    return new Rules(rules, rules.map(rule => rule.name()).join(' / '));
  }

  name(): Name {
    return this.#name;
  }

  as<const N extends string>(name: N): Renamed<N, Name, Elements> {
    return new Renamed(this, name);
  }

  node(elements: Elements): Nonterminal<Name, Elements> {
    return new Nonterminal(this, elements);
  }

  override restricted(
    ...characters: readonly Codec.CharacterSet[]
  ): Restricted<Name, Elements> {
    return new Restricted(this, new CharacterSet(characters).ranges());
  }

  override rule(): this {
    return this;
  }

  override restricting<V extends Node>(grammar: Codec<V>): Codec<V> {
    return grammar;
  }

  is(node: Node): node is Nonterminal<Name, Elements> {
    return node instanceof Nonterminal && node.rule() === this;
  }
}
