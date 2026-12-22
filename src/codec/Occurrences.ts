import { type UnicodeScalarValue } from '@fundamentry/scalar';

import { type Expression } from '#project/expression';
import { type Nonterminal } from '#project/tree';

import { type Routes } from './Routes.js';

export class Occurrences<
  R extends Routes.Target,
  F,
> implements Expression.Visitor<
  UnicodeScalarValue,
  Routes.Visit,
  readonly F[]
> {
  readonly #target: R;

  readonly #found: Routes.Finding<R, F>;

  constructor(target: R, found: Routes.Finding<R, F>) {
    this.#target = target;
    this.#found = found;
  }

  from(expression: Expression<UnicodeScalarValue>): readonly F[] {
    return this.#visit(expression, new Set());
  }

  terminal(): readonly F[] {
    return [];
  }

  concatenation(
    elements: readonly Expression<UnicodeScalarValue>[],
    { rules }: Routes.Visit
  ): readonly F[] {
    return elements.flatMap(element => this.#visit(element, rules));
  }

  alternation(
    alternatives: Expression.Alternatives<UnicodeScalarValue>,
    { rules }: Routes.Visit
  ): readonly F[] {
    return alternatives.flatMap(alternative => this.#visit(alternative, rules));
  }

  optional(
    element: Expression<UnicodeScalarValue>,
    { rules }: Routes.Visit
  ): readonly F[] {
    return this.#visit(element, rules);
  }

  repetition(
    element: Expression<UnicodeScalarValue>,
    _: unknown,
    { rules }: Routes.Visit
  ): readonly F[] {
    return this.#visit(element, rules);
  }

  separated(
    list: Expression.List<UnicodeScalarValue>,
    { rules }: Routes.Visit
  ): readonly F[] {
    return this.#visit(list.expansion(), rules);
  }

  label(
    element: Expression<UnicodeScalarValue>,
    _: unknown,
    { rules }: Routes.Visit
  ): readonly F[] {
    return this.#visit(element, rules);
  }

  rule(
    element: Expression<UnicodeScalarValue>,
    rule: Nonterminal.Rule<string>,
    { rules, at }: Routes.Visit
  ): readonly F[] {
    if (this.#target.rule() === rule) return [this.#found(this.#target, at)];

    return rules.has(rule)
      ? []
      : this.#visit(element, new Set(rules).add(rule));
  }

  reference(
    target: () => Expression<UnicodeScalarValue>,
    { rules }: Routes.Visit
  ): readonly F[] {
    return this.#visit(target(), rules);
  }

  #visit(
    expression: Expression<UnicodeScalarValue>,
    rules: Routes.Rules
  ): readonly F[] {
    return expression.accept(this, { rules, at: expression });
  }
}
