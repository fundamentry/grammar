import { type RangeSet } from '@fundamentry/range';
import { type UnicodeScalarValue } from '@fundamentry/scalar';

import { CharacterSet, Codec } from '#project/codec';
import { type Node, type Nonterminal } from '#project/tree';

import { Production } from './Production.js';
import { type Rule } from './Rule.js';

export class Restricted<const Name extends string, Elements extends Node>
  extends Production<Name, Elements>
  implements Rule.Any<Name, Nonterminal<Name, Elements>>
{
  readonly #rule: Rule<Name, Elements>;

  readonly #characters: RangeSet<UnicodeScalarValue>;

  constructor(
    rule: Rule<Name, Elements>,
    characters: RangeSet<UnicodeScalarValue>
  ) {
    super(
      Codec.named(
        () => rule,
        () => this.restricting(rule.elements())
      )
    );

    this.#rule = rule;
    this.#characters = characters;
  }

  name(): Name {
    return this.#rule.name();
  }

  override rule(): Rule<Name, Elements> {
    return this.#rule;
  }

  override restricted(
    ...characters: readonly Codec.CharacterSet[]
  ): Restricted<Name, Elements> {
    return new Restricted(
      this.#rule,
      this.#characters.intersection(new CharacterSet(characters).ranges())
    );
  }

  override restricting<V extends Node>(grammar: Codec<V>): Codec<V> {
    return grammar.restricted(this.#characters);
  }
}
