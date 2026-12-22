import { FallibleMorphism, PartialIso } from '@fundamentry/category';
import { type RangeSet } from '@fundamentry/range';
import { type UnicodeScalarValue } from '@fundamentry/scalar';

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

export class Restriction extends Rewrite<UnicodeScalarValue> {
  readonly #characters: RangeSet<UnicodeScalarValue>;

  readonly #within: PartialIso<
    UnicodeScalarValue,
    UnicodeScalarValue,
    string,
    string
  >;

  readonly #rewritten = new Cache<
    Expression<UnicodeScalarValue>,
    Expression<UnicodeScalarValue>
  >(new Map());

  constructor(characters: RangeSet<UnicodeScalarValue>) {
    super();

    const within = FallibleMorphism.fromPredicate(
      (codePoint: UnicodeScalarValue) => characters.contains(codePoint),
      codePoint =>
        `'${String(codePoint)}' is not among ${String(new Characters(characters))}`
    );

    this.#characters = characters;
    this.#within = PartialIso.of(within, within);
  }

  override rewrite(
    expression: Expression<UnicodeScalarValue>
  ): Expression<UnicodeScalarValue> {
    return this.#rewritten.get(expression, () => super.rewrite(expression));
  }

  override terminal<Value extends Node>(
    conversion: PartialIso<UnicodeScalarValue, Value, unknown, string>,
    expectation: Expectation
  ): Expression<UnicodeScalarValue> {
    return new Terminal(
      this.#within.andThen(conversion),
      expectation instanceof Characters
        ? new Characters(expectation.ranges().intersection(this.#characters))
        : expectation
    );
  }

  override label(
    element: Expression<UnicodeScalarValue>,
    expectation: Expectation
  ): Expression<UnicodeScalarValue> {
    return new Label(this.rewrite(element), expectation);
  }

  override rule(
    element: Expression<UnicodeScalarValue>,
    rule: Nonterminal.Rule<string>
  ): Expression<UnicodeScalarValue> {
    return new Rule(this.rewrite(element), () => rule);
  }

  override reference(
    target: () => Expression<UnicodeScalarValue>
  ): Expression<UnicodeScalarValue> {
    return new Reference(() => this.rewrite(target()));
  }
}
