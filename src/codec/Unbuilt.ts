import { type Expectation } from '#project/expectation';
import { Mismatch } from '#project/mismatch';

export class Unbuilt extends RangeError {
  readonly #mismatch: Mismatch;

  constructor(reason: Expectation | Mismatch) {
    const mismatch =
      reason instanceof Mismatch
        ? reason
        : new Mismatch(0, [reason], 'nothing');

    super(`Cannot build a missing place: ${String(mismatch)}`);

    this.#mismatch = mismatch;
  }

  mismatch(): Mismatch {
    return this.#mismatch;
  }
}
