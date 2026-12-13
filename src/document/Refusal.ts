import { Option } from '@fundamentry/coproduct';

import { type Misfit } from '#project/codec';
import { Data } from '#project/data';
import { type Mismatch } from '#project/mismatch';
import { type Loss, type Omission } from '#project/tree';

export namespace Refusal {
  export type Reason = Mismatch | Misfit | Omission | Loss;
}

export class Refusal<E = Refusal.Reason> extends Data {
  readonly #failure?: readonly [index: number, reason: E];

  private constructor(failure?: readonly [number, E]) {
    super();

    this.#failure = failure;
  }

  static stale(): Refusal<never> {
    return new Refusal<never>();
  }

  static failed<E>(index: number, reason: E): Refusal<E> {
    return new Refusal([index, reason]);
  }

  index(): Option<number> {
    return Option.from(this.#failure).map(([index]) => index);
  }

  reason(): Option<E> {
    return Option.from(this.#failure).map(([, reason]) => reason);
  }

  override equals(other: unknown): boolean {
    return other instanceof Refusal && this.toString() === other.toString();
  }

  override toString(): string {
    return Option.from(this.#failure)
      .map(
        ([index, reason]) =>
          `Refused the update at index ${String(index)}: ${String(reason)}`
      )
      .getOr('Refused: the tree does not read the current text');
  }
}
