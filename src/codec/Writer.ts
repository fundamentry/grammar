import { Failure, type Result, Success } from '@fundamentry/coproduct';

import { type Mismatch } from '#project/mismatch';
import { type Node } from '#project/tree';

import { Unbuilt } from './Unbuilt.js';

export const write: unique symbol = Symbol('write');

export namespace Writer {
  export interface Place<T, N = Node> {
    modify(update: (node: N) => N): T;
  }
}

export class Writer<N = Node, E = Mismatch> {
  readonly #rewrite: (node: N) => Result<N, E>;

  constructor(rewrite: (node: N) => Result<N, E>) {
    this.#rewrite = rewrite;
  }

  write<T>(place: Writer.Place<T, N>): Result<T, E | Mismatch> {
    const failures: Failure<E>[] = [];

    try {
      return this.#rewritten(place, failures);
    } catch (error) {
      const [failure] = failures;

      if (failure) return failure;

      if (error instanceof Unbuilt) return new Failure(error.mismatch());

      throw error;
    }
  }

  rewrite<T>(place: Writer.Place<T, N>): Result<T, E> {
    return this.#rewritten(place, []);
  }

  #rewritten<T>(
    place: Writer.Place<T, N>,
    failures: Failure<E>[]
  ): Result<T, E> {
    const written = place.modify(node =>
      this.#rewrite(node).match({
        onSuccess: rewritten => rewritten,
        onFailure: refusal => {
          failures.push(new Failure(refusal));

          return node;
        },
      })
    );

    return failures.at(0) ?? new Success(written);
  }
}
