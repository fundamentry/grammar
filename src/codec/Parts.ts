import { type UnicodeScalarValue } from '@fundamentry/scalar';

import { type Expression } from '#project/expression';

export class Parts implements Expression.Visitor<
  UnicodeScalarValue,
  undefined,
  readonly Expression<UnicodeScalarValue>[]
> {
  readonly #expression: Expression<UnicodeScalarValue>;

  constructor(expression: Expression<UnicodeScalarValue>) {
    this.#expression = expression;
  }

  at(index: number): Expression<UnicodeScalarValue> {
    const part = this.#expression.accept(this, undefined)[index];

    if (!part) throw new RangeError(`No part at ${String(index)}`);

    return part;
  }

  from(index: number): readonly Expression<UnicodeScalarValue>[] {
    return this.#expression.accept(this, undefined).slice(index);
  }

  terminal(): readonly Expression<UnicodeScalarValue>[] {
    return [];
  }

  concatenation(
    elements: readonly Expression<UnicodeScalarValue>[]
  ): readonly Expression<UnicodeScalarValue>[] {
    return elements;
  }

  alternation(
    alternatives: Expression.Alternatives<UnicodeScalarValue>
  ): readonly Expression<UnicodeScalarValue>[] {
    return alternatives;
  }

  optional(
    element: Expression<UnicodeScalarValue>
  ): readonly Expression<UnicodeScalarValue>[] {
    return [element];
  }

  repetition(
    element: Expression<UnicodeScalarValue>
  ): readonly Expression<UnicodeScalarValue>[] {
    return [element];
  }

  separated(
    list: Expression.List<UnicodeScalarValue>
  ): readonly Expression<UnicodeScalarValue>[] {
    return [list.element(), list.separator(), list.head()];
  }

  label(
    element: Expression<UnicodeScalarValue>
  ): readonly Expression<UnicodeScalarValue>[] {
    return element.accept(this, undefined);
  }

  rule(
    element: Expression<UnicodeScalarValue>
  ): readonly Expression<UnicodeScalarValue>[] {
    return [element];
  }

  reference(
    target: () => Expression<UnicodeScalarValue>
  ): readonly Expression<UnicodeScalarValue>[] {
    return target().accept(this, undefined);
  }
}
