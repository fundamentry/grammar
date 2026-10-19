import { Equatable } from '@fundamentry/trait';

import { type Codec } from '#project/codec';
import { Data } from '#project/data';
import { type Mismatch } from '#project/mismatch';
import { type Node } from '#project/tree';

import { type Refusal } from './Refusal.js';

export class Reading<T extends Node> extends Data {
  readonly #tree: T;

  readonly #mismatch?: Mismatch;

  readonly #refusal?: Refusal;

  private constructor(tree: T, mismatch?: Mismatch, refusal?: Refusal) {
    super();

    this.#tree = tree;
    this.#mismatch = mismatch;
    this.#refusal = refusal;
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

  diagnostics(): readonly (Mismatch | Refusal)[] {
    return [this.#mismatch, this.#refusal].filter(
      diagnostic => diagnostic !== undefined
    );
  }

  next(parsed: Codec.Parsed<T>): Reading<T> {
    return parsed.match({
      onSuccess: tree => Reading.current(tree),
      onFailure: mismatch => Reading.stale(this.#tree, mismatch),
    });
  }

  refused(refusal: Refusal): Reading<T> {
    return new Reading(this.#tree, this.#mismatch, refusal);
  }

  override equals(other: unknown): boolean {
    return (
      other instanceof Reading &&
      this.#tree.equals(other.#tree) &&
      Equatable.equals<unknown>(this.#mismatch, other.#mismatch) &&
      Equatable.equals<unknown>(this.#refusal, other.#refusal)
    );
  }

  override toString(): string {
    return [this.#tree, ...this.diagnostics()].join('\n');
  }
}
