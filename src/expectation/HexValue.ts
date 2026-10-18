import { Range } from '@fundamentry/range';
import { CodePoint } from '@fundamentry/scalar';

import { Data } from '#project/data';

export class HexValue extends Data {
  static readonly #codePoints = Range.closed(
    CodePoint.of(0),
    CodePoint.of(0x10ffff)
  );

  readonly #values: readonly number[];

  readonly #separator: string;

  private constructor(values: readonly number[], separator: string) {
    super();

    this.#values = values;
    this.#separator = separator;
  }

  static range(range: Range<CodePoint>): HexValue {
    const bounded = range.clamp(HexValue.#codePoints);
    const first =
      bounded.lower().value().value() +
      Number(bounded.lowerBoundType() === 'OPEN');
    const last =
      bounded.upper().value().value() -
      Number(bounded.upperBoundType() === 'OPEN');

    return new HexValue(first === last ? [first] : [first, last], '-');
  }

  static sequence(codePoints: readonly CodePoint[]): HexValue {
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
