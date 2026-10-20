import { Option } from '@fundamentry/coproduct';

import { Data } from '#project/data';
import { Mismatch } from '#project/mismatch';
import { type Node } from '#project/tree';

export namespace Refusal {
  export type Reason = Mismatch | readonly Node[];
}

export class Refusal extends Data {
  readonly #failure?: readonly [index: number, reason: Refusal.Reason];

  private constructor(failure?: readonly [number, Refusal.Reason]) {
    super();

    this.#failure = failure;
  }

  static stale(): Refusal {
    return new Refusal();
  }

  static failed(index: number, reason: Refusal.Reason): Refusal {
    return new Refusal([index, reason]);
  }

  index(): Option<number> {
    return Option.from(this.#failure).map(([index]) => index);
  }

  reason(): Option<Refusal.Reason> {
    return Option.from(this.#failure).map(([, reason]) => reason);
  }

  override equals(other: unknown): boolean {
    return other instanceof Refusal && this.toString() === other.toString();
  }

  override toString(): string {
    const explanation = (reason: Refusal.Reason) =>
      reason instanceof Mismatch
        ? `${String(reason)} at offset ${String(reason.offset())} of the text it wrote`
        : `it would lose ${reason.map(node => `'${String(node)}'`).join(', ')}`;

    return Option.from(this.#failure)
      .map(
        ([index, reason]) =>
          `Refused the update at index ${String(index)}: ${explanation(reason)}`
      )
      .getOr('Refused: the tree does not read the current text');
  }
}
