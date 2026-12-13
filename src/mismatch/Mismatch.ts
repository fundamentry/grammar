import { Data } from '#project/data';
import { type Expectation } from '#project/expectation';

export class Mismatch extends Data {
  static readonly #alternatives = new Intl.ListFormat('en', {
    type: 'disjunction',
  });

  readonly #offset: number;

  readonly #expected: readonly Expectation[];

  readonly #found: string;

  constructor(offset: number, expected: readonly Expectation[], found: string) {
    super();

    this.#offset = offset;
    this.#expected = expected;
    this.#found = found;
  }

  offset(): number {
    return this.#offset;
  }

  expected(): readonly Expectation[] {
    return this.#expected;
  }

  found(): string {
    return this.#found;
  }

  or(other: Mismatch): Mismatch {
    if (this.#offset !== other.#offset)
      return this.#offset > other.#offset ? this : other;

    return new Mismatch(
      this.#offset,
      [
        ...this.#expected,
        ...other.#expected.filter(
          expectation =>
            !this.#expected.some(known => known.equals(expectation))
        ),
      ],
      this.#found
    );
  }

  override equals(other: unknown): boolean {
    return (
      other instanceof Mismatch &&
      this.#offset === other.#offset &&
      this.toString() === other.toString()
    );
  }

  override toString(): string {
    const expected =
      Mismatch.#alternatives.format(this.#expected.map(String)) || 'nothing';

    return `Expected ${expected}, got ${this.found()}`;
  }
}
