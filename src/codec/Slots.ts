import { Option, type Result } from '@fundamentry/coproduct';

import { type Expectation } from '#project/expectation';
import { type Mismatch } from '#project/mismatch';
import { type Node } from '#project/tree';

import { type Defaults } from './Defaults.js';
import { Displaced } from './Displaced.js';
import { Displacement } from './Displacement.js';
import { type Kept } from './Kept.js';
import { Unbuilt } from './Unbuilt.js';

export namespace Slots {
  export type Reason = Expectation | Mismatch | Displacement;
}

export class Slots {
  static readonly edit = new Slots(
    (created, initial) => created.equals(initial),
    slot => slot,
    new Map()
  );

  static readonly fill = new Slots(
    () => false,
    (_, reason) => {
      throw reason instanceof Displacement
        ? new Displaced(reason)
        : new Unbuilt(reason);
    },
    new Map()
  );

  readonly #keeps: (created: Node, initial: Node) => boolean;

  readonly #unbuilt: <S extends Node>(slot: S, reason: Slots.Reason) => S;

  readonly #presets: Defaults.Presets;

  readonly #parts?: readonly Kept.Part[];

  private constructor(
    keeps: (created: Node, initial: Node) => boolean,
    unbuilt: <S extends Node>(slot: S, reason: Slots.Reason) => S,
    presets: Defaults.Presets,
    parts?: readonly Kept.Part[]
  ) {
    this.#keeps = keeps;
    this.#unbuilt = unbuilt;
    this.#presets = presets;
    this.#parts = parts;
  }

  presetting(presets: Defaults.Presets): Slots {
    return new Slots(
      this.#keeps,
      this.#unbuilt,
      new Map([...this.#presets, ...presets]),
      this.#parts
    );
  }

  keeping(parts: readonly Kept.Part[]): Slots {
    return new Slots(this.#keeps, this.#unbuilt, this.#presets, parts);
  }

  kept(): Option<readonly Kept.Part[]> {
    return Option.from(this.#parts);
  }

  keeps(created: Node, initial: Node): boolean {
    return this.#keeps(created, initial);
  }

  default<N extends Node>(fallback: {
    default(presets: Defaults.Presets): Result<N, Expectation | Mismatch>;
  }): Result<N, Slots.Reason> {
    return fallback
      .default(this.#presets)
      .orElse(reason => fallback.default(new Map()).mapError(() => reason));
  }

  unbuilt<S extends Node>(slot: S, reason: Slots.Reason): S {
    return this.#unbuilt(slot, reason);
  }
}
