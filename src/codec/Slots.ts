import { type Result } from '@fundamentry/coproduct';

import { type Node } from '#project/tree';

import { type Defaults } from './Defaults.js';
import { type Steps } from './Steps.js';

export class Slots {
  static readonly edit = new Slots((created, initial) =>
    created.equals(initial)
  );

  static readonly fill = new Slots(() => false);

  readonly #keeps: (created: Node, initial: Node) => boolean;

  readonly #presets: Defaults.Presets;

  private constructor(
    keeps: (created: Node, initial: Node) => boolean,
    presets: Defaults.Presets = new Map()
  ) {
    this.#keeps = keeps;
    this.#presets = presets;
  }

  presetting(presets: Defaults.Presets): Slots {
    return new Slots(this.#keeps, presets);
  }

  keeps(created: Node, initial: Node): boolean {
    return this.#keeps(created, initial);
  }

  default(fallback: Steps.Fallback): Result<Node, unknown> {
    return fallback
      .default(this.#presets)
      .orElse(() => fallback.default(new Map()));
  }
}
