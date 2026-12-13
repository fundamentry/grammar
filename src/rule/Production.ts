import { Option } from '@fundamentry/coproduct';

import {
  Codec,
  gaps,
  members,
  route,
  type Routing,
  type Union,
} from '#project/codec';
import { type Node, type Nonterminal } from '#project/tree';

import { reach, select, Selection } from './Selection.js';

export abstract class Production<
  const Name extends string,
  Elements extends Node,
> extends Codec<Nonterminal<Name, Elements>> {
  abstract name(): Name;

  abstract rule(): Nonterminal.Rule<Name>;

  abstract restricting<V extends Node>(grammar: Codec<V>): Codec<V>;

  in<T extends Node>(tree: T): Selection<T, Nonterminal<Name, Elements>> {
    return Selection[select](tree, this);
  }

  [members](): readonly Union.Member[] {
    return [this];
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
