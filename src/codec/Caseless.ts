import { type PartialIso } from '@fundamentry/category';
import { type CodePoint } from '@fundamentry/scalar';

import { type Expectation, Quoted, Characters } from '#project/expectation';
import { type Expression, Label, Rewrite } from '#project/expression';
import { type Node } from '#project/tree';

export class Caseless extends Rewrite<CodePoint> {
  readonly #characters: (characters: Characters) => Expression<CodePoint>;

  constructor(characters: (characters: Characters) => Expression<CodePoint>) {
    super();

    this.#characters = characters;
  }

  override terminal<Value extends Node>(
    _: PartialIso<CodePoint, Value, unknown, string>,
    expectation: Expectation,
    original: Expression<CodePoint>
  ): Expression<CodePoint> {
    return expectation instanceof Characters
      ? this.#characters(expectation.caseless())
      : original;
  }

  override label(
    element: Expression<CodePoint>,
    expectation: Expectation
  ): Expression<CodePoint> {
    return new Label(
      this.rewrite(element),
      expectation instanceof Quoted ? expectation.caseless() : expectation
    );
  }

  override rule(
    _: Expression<CodePoint>,
    __: unknown,
    original: Expression<CodePoint>
  ): Expression<CodePoint> {
    return original;
  }

  override reference(
    _: () => Expression<CodePoint>,
    original: Expression<CodePoint>
  ): Expression<CodePoint> {
    return original;
  }
}
