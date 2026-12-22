import { type UnicodeScalarValue } from '@fundamentry/scalar';

import { type Expression } from '#project/expression';

export class Separating implements Expression.Visitor<
  UnicodeScalarValue,
  number,
  number
> {
  terminal(): number {
    return 0;
  }

  concatenation(): number {
    return 0;
  }

  alternation(): number {
    return 0;
  }

  optional(): number {
    return 0;
  }

  repetition(): number {
    return 0;
  }

  separated(list: Expression.List<UnicodeScalarValue>, count: number): number {
    return list.separators(count);
  }

  label(
    element: Expression<UnicodeScalarValue>,
    _: unknown,
    count: number
  ): number {
    return element.accept(this, count);
  }

  rule(): number {
    return 0;
  }

  reference(
    target: () => Expression<UnicodeScalarValue>,
    count: number
  ): number {
    return target().accept(this, count);
  }
}
