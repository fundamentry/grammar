import { Data } from '#project/data';
import { Mismatch } from '#project/mismatch';
import { type Node } from '#project/tree';

export namespace Refusal {
  export type Reason = Mismatch | readonly Node[];
}

export class Refusal extends Data {
  readonly #message: string;

  private constructor(message: string) {
    super();

    this.#message = message;
  }

  static stale(): Refusal {
    return new Refusal(
      'Refused the updates: the tree does not read the current text'
    );
  }

  static failed(index: number, reason: Refusal.Reason): Refusal {
    const explanation =
      reason instanceof Mismatch
        ? `${String(reason)} at offset ${String(reason.offset())} of the text it wrote`
        : `it would lose ${reason.map(node => `'${String(node)}'`).join(', ')}`;

    return new Refusal(
      `Refused the update at index ${String(index)}: ${explanation}`
    );
  }

  override equals(other: unknown): boolean {
    return other instanceof Refusal && this.#message === other.#message;
  }

  override toString(): string {
    return this.#message;
  }
}
