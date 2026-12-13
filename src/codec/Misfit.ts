import { Failure, Option, type Result } from '@fundamentry/coproduct';

import { Data } from '#project/data';
import { type Mismatch } from '#project/mismatch';
import { type Node } from '#project/tree';

export namespace Misfit {
  export interface Candidate {
    name(): string;

    parse(input: string): Result<Node, Mismatch>;
  }

  export type Written<T, D = never> = Result<T, Mismatch | Misfit | D>;
}

export class Misfit extends Data {
  readonly #part: string;

  readonly #text: string;

  constructor(part: string, text: string) {
    super();

    this.#part = part;
    this.#text = text;
  }

  static of(
    candidate: Misfit.Candidate,
    text: string
  ): Failure<Mismatch | Misfit> {
    return new Failure(
      candidate.parse(text).match<Mismatch | Misfit>({
        onSuccess: () => new Misfit(candidate.name(), text),
        onFailure: mismatch => mismatch,
      })
    );
  }

  static among(
    candidates: readonly Misfit.Candidate[],
    text: string,
    mismatch: Mismatch
  ): Failure<Mismatch | Misfit> {
    const parsed = candidates.map(
      candidate => [candidate, candidate.parse(text)] as const
    );
    const [first = mismatch, ...others] = parsed.flatMap(([, result]) =>
      result.match({ onSuccess: () => [], onFailure: refused => [refused] })
    );

    return new Failure(
      Option.from(parsed.find(([, result]) => result.ok()))
        .map(([candidate]) => new Misfit(candidate.name(), text))
        .getOr(others.reduce((refused, other) => refused.or(other), first))
    );
  }

  part(): string {
    return this.#part;
  }

  text(): string {
    return this.#text;
  }

  override equals(other: unknown): boolean {
    return (
      other instanceof Misfit &&
      this.#part === other.#part &&
      this.#text === other.#text
    );
  }

  override toString(): string {
    return `Cannot place ${this.#part} '${this.#text}'`;
  }
}
