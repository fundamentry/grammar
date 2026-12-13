import { FallibleMorphism, PartialIso } from '@fundamentry/category';
import { type RangeSet } from '@fundamentry/range';
import { type CodePoint } from '@fundamentry/scalar';

import { Cache } from '#project/cache';
import { type Expectation, Characters } from '#project/expectation';
import {
  type Expression,
  Label,
  Reference,
  Rewrite,
  Rule,
  Terminal,
} from '#project/expression';
import { type Node, type Nonterminal } from '#project/tree';

export class Restriction extends Rewrite<CodePoint> {
  readonly #characters: RangeSet<CodePoint>;

  readonly #within: PartialIso<CodePoint, CodePoint, string, string>;

  readonly #rewritten = new Cache<Expression<CodePoint>, Expression<CodePoint>>(
    new Map()
  );

  constructor(characters: RangeSet<CodePoint>) {
    super();

    const within = FallibleMorphism.fromPredicate(
      (codePoint: CodePoint) => characters.contains(codePoint),
      codePoint =>
        `'${String(codePoint)}' is not among ${String(new Characters(characters))}`
    );

    this.#characters = characters;
    this.#within = PartialIso.of(within, within);
  }

  override rewrite(expression: Expression<CodePoint>): Expression<CodePoint> {
    return this.#rewritten.get(expression, () => super.rewrite(expression));
  }

  override terminal<Value extends Node>(
    conversion: PartialIso<CodePoint, Value, unknown, string>,
    expectation: Expectation
  ): Expression<CodePoint> {
    return new Terminal(
      this.#within.andThen(conversion),
      expectation instanceof Characters
        ? new Characters(expectation.ranges().intersection(this.#characters))
        : expectation
    );
  }

  override label(
    element: Expression<CodePoint>,
    expectation: Expectation
  ): Expression<CodePoint> {
    return new Label(this.rewrite(element), expectation);
  }

  override rule(
    element: Expression<CodePoint>,
    rule: Nonterminal.Rule<string>
  ): Expression<CodePoint> {
    return new Rule(this.rewrite(element), () => rule);
  }

  override reference(
    target: () => Expression<CodePoint>
  ): Expression<CodePoint> {
    return new Reference(() => this.rewrite(target()));
  }
}
