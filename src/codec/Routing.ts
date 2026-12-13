import { type Node } from '#project/tree';

import { type Codec } from './Codec.js';
import { type Found } from './Found.js';
import { type Junction } from './Junction.js';
import { type Routes } from './Routes.js';
import { type members, type Union } from './Union.js';

export const route: unique symbol = Symbol('route');

export const union: unique symbol = Symbol('union');

export const gaps: unique symbol = Symbol('gaps');

export const occurrences: unique symbol = Symbol('occurrences');

export namespace Routing {
  export interface Target extends Routes.Target {
    restricting(grammar: Codec<Node>): Codec<Node>;
  }
}

export interface Routing {
  [route](target: Routing.Target): Junction<Found>;

  [gaps](targets: Pick<Union.Targets<Node>, typeof members>): readonly string[];

  [union]<A extends Node>(targets: Union.Targets<A>): Union<A>;

  [occurrences](target: Routing.Target): readonly Found[];
}
