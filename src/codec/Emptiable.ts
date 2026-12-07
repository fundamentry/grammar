import { Range } from '@fundamentry/range';
import { type CodePoint, Integer } from '@fundamentry/scalar';

import { type Expectation } from '#project/expectation';
import {
  type Expression,
  Label,
  Repetition as Repeated,
} from '#project/expression';

export class Emptiable implements Expression.Visitor<
  CodePoint,
  undefined,
  Expression<CodePoint>
> {
  static readonly #none = Range.singleton(Integer.of(0));

  terminal(): Expression<CodePoint> {
    return Emptiable.#unlisted();
  }

  concatenation(): Expression<CodePoint> {
    return Emptiable.#unlisted();
  }

  alternation(): Expression<CodePoint> {
    return Emptiable.#unlisted();
  }

  optional(): Expression<CodePoint> {
    return Emptiable.#unlisted();
  }

  repetition(
    element: Expression<CodePoint>,
    bounds: Range<Integer>
  ): Expression<CodePoint> {
    return new Repeated(element, bounds.span(Emptiable.#none));
  }

  separated(list: Expression.List<CodePoint>): Expression<CodePoint> {
    return list.bounded(list.bounds().span(Emptiable.#none));
  }

  label(
    element: Expression<CodePoint>,
    expectation: Expectation
  ): Expression<CodePoint> {
    return new Label(element.accept(this, undefined), expectation);
  }

  rule(): Expression<CodePoint> {
    return Emptiable.#unlisted();
  }

  reference(target: () => Expression<CodePoint>): Expression<CodePoint> {
    return target().accept(this, undefined);
  }

  static #unlisted(): never {
    throw new RangeError('Cannot empty what is not a list');
  }
}
