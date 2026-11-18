import { type Node, type Nonterminal } from '#project/tree';

import { type Junction } from './Junction.js';
import { type members, type Union } from './Union.js';

export const route: unique symbol = Symbol('route');

export const union: unique symbol = Symbol('union');

export const gaps: unique symbol = Symbol('gaps');

export interface Routing {
  [route](target: Nonterminal.Rule<string>): Junction<Nonterminal.Rule<string>>;

  [gaps](targets: Pick<Union.Targets<Node>, typeof members>): readonly string[];

  [union]<A extends Node>(targets: Union.Targets<A>): Union<A>;
}
