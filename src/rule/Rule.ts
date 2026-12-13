import { Option } from '@fundamentry/coproduct';

import {
  Codec,
  type Defaults,
  gaps,
  members,
  type preset,
  route,
  type Routing,
  type Union,
} from '#project/codec';
import { type Node, Nonterminal } from '#project/tree';

import { Production } from './Production.js';
import { Restricted } from './Restricted.js';
import { Rules } from './Rules.js';
import { reach, type Selection } from './Selection.js';

export namespace Rule {
  export interface Any<Name extends string = string, N extends Node = Node> {
    name(): Name;

    is(node: Node): node is N;

    parse(input: string): Codec.Parsed<N>;

    restricted(...characters: readonly Codec.CharacterSet[]): Rule.Any<Name, N>;

    in<T extends Node>(tree: T): Selection.Any<T>;

    [members](): readonly Union.Member[];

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

  as<const N extends string>(
    name: N
  ): Rules<readonly [Rule<Name, Elements>], N> {
    return new Rules<readonly [Rule<Name, Elements>], N>([this], name);
  }

  node(elements: Elements): Nonterminal<Name, Elements> {
    return new Nonterminal(this, elements);
  }

  override restricted(
    ...characters: readonly Codec.CharacterSet[]
  ): Restricted<Name, Elements> {
    return new Restricted(this, this.elements().restricted(...characters));
  }

  is(node: Node): node is Nonterminal<Name, Elements> {
    return node instanceof Nonterminal && node.rule() === this;
  }

  [reach](routes: Routing): Selection.Reached<Codec<Node> | this> {
    const junction = routes[route](this).required([this]);
    const [found] = junction.targets();

    return {
      step: slots => junction.optic(slots),
      grammar: Option.from(found)
        .map<Codec<Node> | this>(target => target.grammar())
        .getOr(this),
      gaps: routes[gaps](this),
      removing: (node, slots) => junction.removing(node, slots),
    };
  }
}
