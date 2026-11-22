import { Option } from '@fundamentry/coproduct';

import { type Node } from '#project/tree';

import { type Defaults, preset } from './Defaults.js';
import { Displacement } from './Displacement.js';

export namespace Kept {
  export interface Part {
    name(): string;

    is(node: Node): boolean;

    [preset](text: string): Defaults.Presets;
  }
}

export class Kept {
  readonly #texts: readonly (readonly [Kept.Part, string])[];

  constructor(parts: readonly Kept.Part[], holder: Node) {
    this.#texts = parts.flatMap(part =>
      Option.from(holder.nodes().find(node => part.is(node)))
        .map(node => [[part, String(node)] as const])
        .getOr([])
    );
  }

  presets(): Defaults.Presets {
    return new Map(
      this.#texts.flatMap(([part, text]) => [...part[preset](text)])
    );
  }

  lost(holder: Node): Option<Displacement> {
    const nodes = holder.nodes().toArray();

    return Option.from(
      this.#texts.find(
        ([part, text]) =>
          !nodes.some(node => part.is(node) && String(node) === text)
      )
    ).map(([part, text]) => new Displacement(part.name(), text));
  }
}
