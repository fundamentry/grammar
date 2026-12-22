import { Range } from '@fundamentry/range';
import { NonNegativeInteger } from '@fundamentry/scalar';

import { type Expression } from './Expression.js';

export class Repetition<Token> implements Expression<Token> {
  readonly #element: Expression<Token>;

  readonly #bounds: Range<NonNegativeInteger>;

  constructor(element: Expression<Token>, bounds: Range<NonNegativeInteger>) {
    const counts = bounds.clamp(Range.atLeast(NonNegativeInteger.of(0)));

    if (counts.canonical().isEmpty())
      throw new RangeError(`Invalid repetition bounds: ${String(bounds)}`);

    this.#element = element;
    this.#bounds = bounds;
  }

  accept<Input, Output>(
    visitor: Expression.Visitor<Token, Input, Output>,
    input: Input
  ): Output {
    return visitor.repetition(this.#element, this.#bounds, input);
  }
}
