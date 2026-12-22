import { type PartialIso } from '@fundamentry/category';
import { type UnicodeScalarValue } from '@fundamentry/scalar';

import { type Expectation, Quoted, Characters } from '#project/expectation';
import { type Expression, Label, Rewrite } from '#project/expression';
import { type Node } from '#project/tree';

export class Caseless extends Rewrite<UnicodeScalarValue> {
  readonly #characters: (
    characters: Characters
  ) => Expression<UnicodeScalarValue>;

  constructor(
    characters: (characters: Characters) => Expression<UnicodeScalarValue>
  ) {
    super();

    this.#characters = characters;
  }

  override terminal<Value extends Node>(
    _: PartialIso<UnicodeScalarValue, Value, unknown, string>,
    expectation: Expectation,
    original: Expression<UnicodeScalarValue>
  ): Expression<UnicodeScalarValue> {
    return expectation instanceof Characters
      ? this.#characters(expectation.caseless())
      : original;
  }

  override label(
    element: Expression<UnicodeScalarValue>,
    expectation: Expectation
  ): Expression<UnicodeScalarValue> {
    return new Label(
      this.rewrite(element),
      expectation instanceof Quoted ? expectation.caseless() : expectation
    );
  }

  override rule(
    _: Expression<UnicodeScalarValue>,
    __: unknown,
    original: Expression<UnicodeScalarValue>
  ): Expression<UnicodeScalarValue> {
    return original;
  }

  override reference(
    _: () => Expression<UnicodeScalarValue>,
    original: Expression<UnicodeScalarValue>
  ): Expression<UnicodeScalarValue> {
    return original;
  }
}
