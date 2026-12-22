import { Range } from '@fundamentry/range';
import {
  NonNegativeInteger,
  type UnicodeScalarValue,
} from '@fundamentry/scalar';

import { type Expectation } from '#project/expectation';
import {
  type Expression,
  Label,
  Repetition as Repeated,
} from '#project/expression';

export class Emptiable implements Expression.Visitor<
  UnicodeScalarValue,
  undefined,
  Expression<UnicodeScalarValue>
> {
  static readonly #none = Range.singleton(NonNegativeInteger.of(0));

  terminal(): Expression<UnicodeScalarValue> {
    return Emptiable.#unlisted();
  }

  concatenation(): Expression<UnicodeScalarValue> {
    return Emptiable.#unlisted();
  }

  alternation(): Expression<UnicodeScalarValue> {
    return Emptiable.#unlisted();
  }

  optional(): Expression<UnicodeScalarValue> {
    return Emptiable.#unlisted();
  }

  repetition(
    element: Expression<UnicodeScalarValue>,
    bounds: Range<NonNegativeInteger>
  ): Expression<UnicodeScalarValue> {
    return new Repeated(element, bounds.span(Emptiable.#none));
  }

  separated(
    list: Expression.List<UnicodeScalarValue>
  ): Expression<UnicodeScalarValue> {
    return list.bounded(list.bounds().span(Emptiable.#none));
  }

  label(
    element: Expression<UnicodeScalarValue>,
    expectation: Expectation
  ): Expression<UnicodeScalarValue> {
    return new Label(element.accept(this, undefined), expectation);
  }

  rule(): Expression<UnicodeScalarValue> {
    return Emptiable.#unlisted();
  }

  reference(
    target: () => Expression<UnicodeScalarValue>
  ): Expression<UnicodeScalarValue> {
    return target().accept(this, undefined);
  }

  static #unlisted(): never {
    throw new RangeError('Cannot empty what is not a list');
  }
}
