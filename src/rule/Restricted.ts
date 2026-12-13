import {
  Codec,
  gaps,
  Junction,
  Route,
  route,
  type Routing,
} from '#project/codec';
import { type Node, type Nonterminal } from '#project/tree';

import { Production } from './Production.js';
import { type Rule } from './Rule.js';
import { reach, type Selection } from './Selection.js';

export class Restricted<const Name extends string, Elements extends Node>
  extends Production<Name, Elements>
  implements Rule.Any<Name, Nonterminal<Name, Elements>>
{
  readonly #rule: Rule<Name, Elements>;

  constructor(rule: Rule<Name, Elements>, elements: Codec<Elements>) {
    super(
      Codec.named(
        () => rule,
        () => elements
      )
    );

    this.#rule = rule;
  }

  name(): Name {
    return this.#rule.name();
  }

  override restricted(
    ...characters: readonly Codec.CharacterSet[]
  ): Restricted<Name, Elements> {
    return new Restricted(
      this.#rule,
      this.elements().restricted(...characters)
    );
  }

  [reach](routes: Routing): Selection.Reached<this> {
    const junction = routes[route](this.#rule)
      .required([this])
      .andThen(() => new Junction([Route.to(this)]));

    return {
      step: slots => junction.optic(slots),
      grammar: this,
      gaps: routes[gaps](this.#rule),
      removing: (node, slots) => junction.removing(node, slots),
    };
  }
}
