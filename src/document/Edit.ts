import { Range } from '@fundamentry/range';
import { Integer } from '@fundamentry/scalar';

import { Data } from '#project/data';

export class Edit extends Data {
  readonly #range: Range<Integer>;

  readonly #text: string;

  constructor(range: Range<Integer>, text: string) {
    super();

    this.#range = range.canonical();
    this.#text = text;
  }

  apply(text: string): string {
    const codePoints = Array.from(text);

    const span = this.#range.clamp(
      Range.closedOpen(Integer.of(0), Integer.of(codePoints.length))
    );

    const start = span.lower().value().value();
    const end = span.upper().value().value();

    return codePoints.toSpliced(start, end - start, this.#text).join('');
  }

  override equals(other: unknown): boolean {
    return (
      other instanceof Edit &&
      this.#range.compareTo(other.#range) === 0 &&
      this.#text === other.#text
    );
  }

  override toString(): string {
    return `${String(this.#range)} ${JSON.stringify(this.#text)}`;
  }
}
