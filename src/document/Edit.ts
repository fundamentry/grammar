import { Range } from '@fundamentry/range';
import { Integer } from '@fundamentry/scalar';
import { Comparable } from '@fundamentry/trait';

import { Data } from '#project/data';

export class Edit extends Data implements Comparable<Edit> {
  readonly #range: Range<Integer>;

  readonly #text: string;

  constructor(range: Range<Integer>, text: string) {
    super();

    this.#range = range.canonical();
    this.#text = text;
  }

  apply(text: string): string {
    const codePoints = Array.from(text);
    const span = this.#span(codePoints);

    const start = span.lower().value().value();
    const end = span.upper().value().value();

    return codePoints.toSpliced(start, end - start, this.#text).join('');
  }

  within(text: string): Edit {
    return new Edit(this.#span(Array.from(text)), this.#text);
  }

  conflicts(other: Edit): boolean {
    return !(
      this.#range.precedes(other.#range) || other.#range.precedes(this.#range)
    );
  }

  compareTo(other: Edit): number {
    return this.#range.compareTo(other.#range);
  }

  [Comparable.symbol](other: Edit): number {
    return this.compareTo(other);
  }

  override equals(other: unknown): boolean {
    return (
      other instanceof Edit &&
      this.#range.equals(other.#range) &&
      this.#text === other.#text
    );
  }

  override toString(): string {
    return `${String(this.#range)} ${JSON.stringify(this.#text)}`;
  }

  #span(codePoints: readonly string[]): Range.ClosedOpen<Integer> {
    return this.#range
      .clamp(Range.closedOpen(Integer.of(0), Integer.of(codePoints.length)))
      .canonical();
  }
}
