import { type RangeSet } from '@fundamentry/range';
import { type UnicodeScalarValue } from '@fundamentry/scalar';

import { type Node } from '#project/tree';

import { type Defaults, preset } from './Defaults.js';
import { type Found } from './Found.js';
import { type Junction } from './Junction.js';
import { gaps, occurrences, route, type Routing, union } from './Routing.js';
import { type members, type Union } from './Union.js';

export namespace Forwarding {
  export interface Grammar extends Routing {
    characters(): RangeSet<UnicodeScalarValue>;

    [preset](text: string): Defaults.Presets;
  }
}

export abstract class Forwarding implements Routing {
  characters(): RangeSet<UnicodeScalarValue> {
    return this.forwarded().characters();
  }

  [preset](text: string): Defaults.Presets {
    return this.forwarded()[preset](text);
  }

  [route](target: Routing.Target): Junction<Found> {
    return this.forwarded()[route](target);
  }

  [gaps](
    targets: Pick<Union.Targets<Node>, typeof members>
  ): readonly string[] {
    return this.forwarded()[gaps](targets);
  }

  [union]<A extends Node>(targets: Union.Targets<A>): Union<A> {
    return this.forwarded()[union](targets);
  }

  [occurrences](target: Routing.Target): readonly Found[] {
    return this.forwarded()[occurrences](target);
  }

  protected abstract forwarded(): Forwarding.Grammar;
}
