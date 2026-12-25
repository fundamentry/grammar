import { Option } from '@fundamentry/coproduct';

import {
  Codec,
  type Defaults,
  gaps,
  members,
  occurrences,
  preset,
  route,
  type Routing,
  type Union,
} from '#project/codec';
import { type Node, type Nonterminal } from '#project/tree';

import { enclose, reach, select, Selection, trace } from './Selection.js';

export abstract class Production<
  const Name extends string,
  Elements extends Node,
> extends Codec<Nonterminal<Name, Elements>> {
  abstract name(): string;

  abstract rule(): Nonterminal.Rule<Name>;

  abstract restricting<V extends Node>(grammar: Codec<V>): Codec<V>;

  path(): Selection.Path<Nonterminal<Name, Elements>> {
    return Selection[trace](this);
  }

  in<T extends Node>(tree: T): Selection<T, Nonterminal<Name, Elements>> {
    return Selection[select](tree, this);
  }

  override [preset](text: string): Defaults.Presets {
    return new Map([[this.rule(), { text }]]);
  }

  [members](): readonly Union.Member[] {
    return [this];
  }

  [reach](routes: Routing): Selection.Reached<Codec<Node> | this> {
    const junction = routes[route](this).required([this], routes);

    return {
      step: slots => junction.optic(slots),
      grammar: this[enclose](routes),
      gaps: routes[gaps](this),
      removing: (node, slots) => junction.removing(node, slots),
    };
  }

  [enclose](routes: Routing): Codec<Node> | this {
    const [found] = routes[occurrences](this);

    return Option.from(found)
      .map<Codec<Node> | this>(target => target.grammar())
      .getOr(this);
  }
}
