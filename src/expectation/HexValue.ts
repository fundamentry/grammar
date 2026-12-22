import { Range } from '@fundamentry/range';
import { UnicodeScalarValue } from '@fundamentry/scalar';

import { Data } from '#project/data';

export class HexValue extends Data {
  static readonly #codePoints = Range.closed(
    UnicodeScalarValue.of(0),
    UnicodeScalarValue.of(0x10ffff)
  );

  readonly #values: readonly number[];

  readonly #separator: string;

  private constructor(values: readonly number[], separator: string) {
    super();

    this.#values = values;
    this.#separator = separator;
  }

  static range(range: Range<UnicodeScalarValue>): HexValue {
    const bounded = range.clamp(HexValue.#codePoints);
    const lower = bounded.lower().value();
    const upper = bounded.upper().value();
    const first =
      bounded.lowerBoundType() === 'OPEN' ? lower.increment() : lower;
    const last =
      bounded.upperBoundType() === 'OPEN' ? upper.decrement() : upper;

    return new HexValue(
      first.equals(last) ? [first.value()] : [first.value(), last.value()],
      '-'
    );
  }

  static sequence(codePoints: readonly UnicodeScalarValue[]): HexValue {
    return new HexValue(
      codePoints.map(codePoint => codePoint.value()),
      '.'
    );
  }

  override equals(other: unknown): boolean {
    return other instanceof HexValue && this.toString() === other.toString();
  }

  override toString(): string {
    return `%x${this.#values.map(value => value.toString(16).toUpperCase().padStart(2, '0')).join(this.#separator)}`;
  }
}
