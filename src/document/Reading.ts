import { Equatable } from '@fundamentry/trait';

import { type Codec } from '#project/codec';
import { Data } from '#project/data';
import { type Mismatch } from '#project/mismatch';
import { type Node } from '#project/tree';

export class Reading<T extends Node> extends Data {
  readonly #tree: T;

  readonly #mismatch?: Mismatch;

  private constructor(tree: T, mismatch?: Mismatch) {
    super();

    this.#tree = tree;
    this.#mismatch = mismatch;
  }

  static current<T extends Node>(tree: T): Reading<T> {
    return new Reading(tree);
  }

  static stale<T extends Node>(tree: T, mismatch: Mismatch): Reading<T> {
    return new Reading(tree, mismatch);
  }

  tree(): T {
    return this.#tree;
  }

  isCurrent(): boolean {
    return !this.#mismatch;
  }

  diagnostics(): readonly Mismatch[] {
    return this.#mismatch ? [this.#mismatch] : [];
  }

  next(parsed: Codec.Parsed<T>): Reading<T> {
    return parsed.match({
      onSuccess: tree => Reading.current(tree),
      onFailure: mismatch => Reading.stale(this.#tree, mismatch),
    });
  }

  override equals(other: unknown): boolean {
    return (
      other instanceof Reading &&
      this.#tree.equals(other.#tree) &&
      Equatable.equals<unknown>(this.#mismatch, other.#mismatch)
    );
  }

  override toString(): string {
    return [this.#tree, ...this.diagnostics()].join('\n');
  }
}
