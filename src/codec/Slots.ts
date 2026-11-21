import { type Result } from '@fundamentry/coproduct';

import { type Expectation } from '#project/expectation';
import { type Mismatch } from '#project/mismatch';
import { type Node } from '#project/tree';

import { type Defaults } from './Defaults.js';
import { type Steps } from './Steps.js';
import { Unbuilt } from './Unbuilt.js';

export namespace Slots {
  export type Reason = Expectation | Mismatch;
}

export class Slots {
  static readonly edit = new Slots(
    (created, initial) => created.equals(initial),
    slot => slot
  );

  static readonly fill = new Slots(
    () => false,
    (_, reason) => {
      throw new Unbuilt(reason);
    }
  );

  readonly #keeps: (created: Node, initial: Node) => boolean;

  readonly #unbuilt: <S extends Node>(slot: S, reason: Slots.Reason) => S;

  readonly #presets: Defaults.Presets;

  private constructor(
    keeps: (created: Node, initial: Node) => boolean,
    unbuilt: <S extends Node>(slot: S, reason: Slots.Reason) => S,
    presets: Defaults.Presets = new Map()
  ) {
    this.#keeps = keeps;
    this.#unbuilt = unbuilt;
    this.#presets = presets;
  }

  presetting(presets: Defaults.Presets): Slots {
    return new Slots(this.#keeps, this.#unbuilt, presets);
  }

  keeps(created: Node, initial: Node): boolean {
    return this.#keeps(created, initial);
  }

  default(fallback: Steps.Fallback): Result<Node, Slots.Reason> {
    return fallback
      .default(this.#presets)
      .orElse(reason => fallback.default(new Map()).mapError(() => reason));
  }

  unbuilt<S extends Node>(slot: S, reason: Slots.Reason): S {
    return this.#unbuilt(slot, reason);
  }
}
