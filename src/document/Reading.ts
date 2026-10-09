import { type Codec } from '#project/codec';
import { Data } from '#project/data';
import { type Mismatch } from '#project/mismatch';
import { type Node } from '#project/tree';

export class Reading<T extends Node> extends Data {
  readonly #tree: T;

  readonly #diagnostics: readonly Mismatch[];

  constructor(tree: T, diagnostics: readonly Mismatch[] = []) {
    super();

    this.#tree = tree;
    this.#diagnostics = diagnostics;
  }

  tree(): T {
    return this.#tree;
  }

  diagnostics(): readonly Mismatch[] {
    return this.#diagnostics;
  }

  next(parsed: Codec.Parsed<T>): Reading<T> {
    return parsed.match({
      onSuccess: tree => new Reading(tree),
      onFailure: mismatch => new Reading(this.#tree, [mismatch]),
    });
  }

  override equals(other: unknown): boolean {
    return (
      other instanceof Reading &&
      this.#tree.equals(other.#tree) &&
      this.#diagnostics.length === other.#diagnostics.length &&
      this.#diagnostics.every((diagnostic, index) =>
        diagnostic.equals(other.#diagnostics[index])
      )
    );
  }

  override toString(): string {
    return [this.#tree, ...this.#diagnostics].join('\n');
  }
}
