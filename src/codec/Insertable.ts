import { type UnicodeScalarValue } from '@fundamentry/scalar';

import { type Expression } from '#project/expression';

export class Insertable implements Expression.Visitor<
  UnicodeScalarValue,
  undefined,
  void
> {
  terminal(): void {
    Insertable.#unlisted();
  }

  concatenation(): void {
    Insertable.#unlisted();
  }

  alternation(): void {
    Insertable.#unlisted();
  }

  optional(): void {
    Insertable.#unlisted();
  }

  repetition(): void {
    return undefined;
  }

  separated(): void {
    return undefined;
  }

  label(element: Expression<UnicodeScalarValue>): void {
    element.accept(this, undefined);
  }

  rule(): void {
    Insertable.#unlisted();
  }

  reference(target: () => Expression<UnicodeScalarValue>): void {
    target().accept(this, undefined);
  }

  static #unlisted(): never {
    throw new RangeError('Cannot insert into what is not a list');
  }
}
