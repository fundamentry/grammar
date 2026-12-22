import { BelowValue, type Range } from '@fundamentry/range';
import { NonNegativeInteger } from '@fundamentry/scalar';

import { Data } from '#project/data';

export namespace Term {
  export type Precedence = 'alternation' | 'concatenation' | 'element';
}

export class Term extends Data {
  static readonly #precedences: readonly Term.Precedence[] = [
    'alternation',
    'concatenation',
    'element',
  ];

  static readonly #empty = Term.element('""');

  readonly #text: string;

  readonly #precedence: Term.Precedence;

  private constructor(text: string, precedence: Term.Precedence) {
    super();

    this.#text = text;
    this.#precedence = precedence;
  }

  static element(text: string): Term {
    return new Term(text, 'element');
  }

  static concatenation(...terms: readonly Term[]): Term {
    const [first, ...others] = terms.filter(term => !term.equals(Term.#empty));

    if (!first) return Term.#empty;

    if (others.length === 0) return first;

    return new Term(
      [first, ...others].map(term => term.within('concatenation')).join(' '),
      'concatenation'
    );
  }

  static alternation(first: Term, ...others: readonly Term[]): Term {
    if (others.length === 0) return first;

    return new Term(
      [first, ...others].map(term => term.within('alternation')).join(' / '),
      'alternation'
    );
  }

  optional(): Term {
    return Term.element(`[${this.#text}]`);
  }

  repeated(bounds: Range<NonNegativeInteger>): Term {
    const canonical = bounds.canonical();

    const count = (value?: NonNegativeInteger) =>
      value?.value() ? value.toString() : '';

    const lower = canonical.lower();
    const upper = canonical.upper();

    const minimum =
      lower instanceof BelowValue ? lower.value() : NonNegativeInteger.of(0);
    const maximum =
      upper instanceof BelowValue ? upper.value().decrement() : undefined;

    const prefix = maximum?.equals(minimum)
      ? minimum.toString()
      : `${count(minimum)}*${count(maximum)}`;

    return Term.element(`${prefix}${this.within('element')}`);
  }

  within(precedence: Term.Precedence): string {
    return Term.#precedences.indexOf(this.#precedence) >=
      Term.#precedences.indexOf(precedence)
      ? this.#text
      : `(${this.#text})`;
  }

  override equals(other: unknown): boolean {
    return (
      other instanceof Term &&
      this.#text === other.#text &&
      this.#precedence === other.#precedence
    );
  }

  override toString(): string {
    return this.#text;
  }
}
