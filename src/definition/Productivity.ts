import { type Range } from '@fundamentry/range';
import { type CodePoint, Integer } from '@fundamentry/scalar';

import { type Expectation, Characters } from '#project/expectation';
import { type Expression } from '#project/expression';
import { type Nonterminal } from '#project/tree';

export namespace Productivity {
  export type Pending = ReadonlySet<Expression<CodePoint>>;
}

export class Productivity implements Expression.Visitor<
  CodePoint,
  Productivity.Pending,
  boolean
> {
  readonly #productive = new Set<Nonterminal.Rule<string>>();

  readonly #bodies = new Map<Nonterminal.Rule<string>, Expression<CodePoint>>();

  constructor(root: Expression<CodePoint>) {
    while (this.#grows(root));
  }

  holds(expression: Expression<CodePoint>): boolean {
    return expression.accept(this, new Set());
  }

  terminal(_: unknown, expectation: Expectation): boolean {
    return !(expectation instanceof Characters && expectation.isEmpty());
  }

  concatenation(
    elements: readonly Expression<CodePoint>[],
    pending: Productivity.Pending
  ): boolean {
    return elements
      .map(element => element.accept(this, pending))
      .every(Boolean);
  }

  alternation(
    alternatives: Expression.Alternatives<CodePoint>,
    pending: Productivity.Pending
  ): boolean {
    return alternatives
      .map(alternative => alternative.accept(this, pending))
      .some(Boolean);
  }

  optional(
    element: Expression<CodePoint>,
    pending: Productivity.Pending
  ): boolean {
    element.accept(this, pending);

    return true;
  }

  repetition(
    element: Expression<CodePoint>,
    bounds: Range<Integer>,
    pending: Productivity.Pending
  ): boolean {
    const productive = element.accept(this, pending);

    return productive || bounds.contains(Integer.of(0));
  }

  separated(
    list: Expression.List<CodePoint>,
    pending: Productivity.Pending
  ): boolean {
    return list.expansion().accept(this, pending);
  }

  label(
    element: Expression<CodePoint>,
    _: unknown,
    pending: Productivity.Pending
  ): boolean {
    return element.accept(this, pending);
  }

  rule(body: Expression<CodePoint>, rule: Nonterminal.Rule<string>): boolean {
    this.#bodies.set(rule, body);

    return this.#productive.has(rule);
  }

  reference(
    target: () => Expression<CodePoint>,
    pending: Productivity.Pending
  ): boolean {
    const expression = target();

    return (
      !pending.has(expression) &&
      expression.accept(this, new Set(pending).add(expression))
    );
  }

  #known(): number {
    return this.#productive.size + this.#bodies.size;
  }

  #grows(root: Expression<CodePoint>): boolean {
    const known = this.#known();

    this.holds(root);

    [...this.#bodies]
      .filter(([, body]) => this.holds(body))
      .forEach(([rule]) => this.#productive.add(rule));

    return this.#known() > known;
  }
}
