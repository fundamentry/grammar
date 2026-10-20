import {
  Failure,
  type Option,
  type Result,
  Success,
} from '@fundamentry/coproduct';
import { Equatable } from '@fundamentry/trait';

import { type Codec } from '#project/codec';
import { Data } from '#project/data';
import { type Mismatch } from '#project/mismatch';
import { type Node } from '#project/tree';

import { type Divergence } from './Divergence.js';
import { Refusal } from './Refusal.js';

export class Reading<T extends Node> extends Data {
  readonly #tree: T;

  readonly #mismatch?: Mismatch;

  readonly #report?: Divergence | Refusal;

  private constructor(
    tree: T,
    mismatch?: Mismatch,
    report?: Divergence | Refusal
  ) {
    super();

    this.#tree = tree;
    this.#mismatch = mismatch;
    this.#report = report;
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

  writable(): Result<T, Refusal> {
    return this.isCurrent()
      ? new Success(this.#tree)
      : new Failure(Refusal.stale());
  }

  diagnostics(): readonly (Divergence | Mismatch | Refusal)[] {
    return [this.#mismatch, this.#report].filter(
      diagnostic => diagnostic !== undefined
    );
  }

  next(parsed: Codec.Parsed<T>): Reading<T> {
    return parsed.match({
      onSuccess: tree => Reading.current(tree),
      onFailure: mismatch => Reading.stale(this.#tree, mismatch),
    });
  }

  checked(check: (read: T) => Option<Divergence>): Reading<T> {
    return this.isCurrent()
      ? check(this.#tree)
          .map(divergence => this.reported(divergence))
          .getOr(this)
      : this;
  }

  reported(report: Divergence | Refusal): Reading<T> {
    return new Reading(this.#tree, this.#mismatch, report);
  }

  override equals(other: unknown): boolean {
    return (
      other instanceof Reading &&
      this.#tree.equals(other.#tree) &&
      Equatable.equals<unknown>(this.#mismatch, other.#mismatch) &&
      Equatable.equals<unknown>(this.#report, other.#report)
    );
  }

  override toString(): string {
    return [this.#tree, ...this.diagnostics()].join('\n');
  }
}
