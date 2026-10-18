import { Data } from '#project/data';

import { type Edit } from './Edit.js';

export class Patch extends Data {
  readonly #edits: readonly Edit[];

  constructor(edits: readonly Edit[]) {
    super();

    this.#edits = edits.toSorted((first, second) => first.compareTo(second));

    const conflict = this.#edits.findIndex((edit, index) =>
      this.#edits.at(index + 1)?.conflicts(edit)
    );

    if (conflict >= 0)
      throw new RangeError(
        `Edits ${this.#edits.slice(conflict, conflict + 2).join(' and ')} conflict`
      );
  }

  apply(text: string): string {
    return this.#edits
      .map(edit => edit.within(text))
      .reduceRight((patched, edit) => edit.apply(patched), text);
  }

  override equals(other: unknown): boolean {
    return (
      other instanceof Patch &&
      this.#edits.length === other.#edits.length &&
      this.#edits.every((edit, index) => edit.equals(other.#edits[index]))
    );
  }

  override toString(): string {
    return this.#edits.join(', ');
  }
}
