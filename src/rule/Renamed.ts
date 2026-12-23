import { Codec } from '#project/codec';
import { type Node, type Nonterminal } from '#project/tree';

import { Production } from './Production.js';
import { type Restricted } from './Restricted.js';
import { type Rule } from './Rule.js';

export namespace Renamed {
  export type Of<Name extends string, Elements extends Node> =
    Rule<Name, Elements> | Restricted<Name, Elements>;
}

export class Renamed<
  const Label extends string,
  const Name extends string,
  Elements extends Node,
>
  extends Production<Name, Elements>
  implements Rule.Any<Label, Nonterminal<Name, Elements>>
{
  readonly #production: Renamed.Of<Name, Elements>;

  readonly #label: Label;

  constructor(production: Renamed.Of<Name, Elements>, label: Label) {
    super(
      Codec.named(
        () => production.rule(),
        () => production.elements()
      )
    );

    this.#production = production;
    this.#label = label;
  }

  name(): Label {
    return this.#label;
  }

  override rule(): Rule<Name, Elements> {
    return this.#production.rule();
  }

  override is(node: Node): node is Nonterminal<Name, Elements> {
    return this.#production.is(node);
  }

  override restricted(
    ...characters: readonly Codec.CharacterSet[]
  ): Renamed<Label, Name, Elements> {
    return new Renamed(this.#production.restricted(...characters), this.#label);
  }

  override restricting<V extends Node>(grammar: Codec<V>): Codec<V> {
    return this.#production.restricting(grammar);
  }
}
