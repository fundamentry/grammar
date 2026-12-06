import { type CodePoint } from '@fundamentry/scalar';

import { type Expression } from '#project/expression';

export class Separating implements Expression.Visitor<
  CodePoint,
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

  separated(list: Expression.List<CodePoint>, count: number): number {
    return list.separators(count);
  }

  label(element: Expression<CodePoint>, _: unknown, count: number): number {
    return element.accept(this, count);
  }

  rule(): number {
    return 0;
  }

  reference(target: () => Expression<CodePoint>, count: number): number {
    return target().accept(this, count);
  }
}
