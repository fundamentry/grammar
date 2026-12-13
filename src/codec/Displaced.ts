import { Failure, type Result } from '@fundamentry/coproduct';

import { type Mismatch } from '#project/mismatch';

import { type Displacement } from './Displacement.js';

export class Displaced extends RangeError {
  readonly #displacement: Displacement;

  constructor(displacement: Displacement) {
    super(String(displacement));

    this.#displacement = displacement;
  }

  static caught<T, E = Mismatch>(
    write: () => Result<T, E>
  ): Result<T, E | Displacement> {
    try {
      return write();
    } catch (error) {
      if (error instanceof Displaced) return new Failure(error.#displacement);

      throw error;
    }
  }

  displacement(): Displacement {
    return this.#displacement;
  }
}
