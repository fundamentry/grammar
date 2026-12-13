import { type Node } from '#project/tree';

import { type Found } from './Found.js';
import { type Junction } from './Junction.js';
import { type Route } from './Route.js';
import { type members, type Union } from './Union.js';

export const route: unique symbol = Symbol('route');

export const union: unique symbol = Symbol('union');

export const gaps: unique symbol = Symbol('gaps');

export interface Routing {
  [route](target: Route.Target): Junction<Found>;

  [gaps](targets: Pick<Union.Targets<Node>, typeof members>): readonly string[];

  [union]<A extends Node>(targets: Union.Targets<A>): Union<A>;
}
