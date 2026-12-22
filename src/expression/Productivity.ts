import { type Range } from '@fundamentry/range';
import { NonNegativeInteger } from '@fundamentry/scalar';

import { type Expectation, Characters } from '#project/expectation';

import { type Expression } from './Expression.js';

export namespace Productivity {
  export type Pending<Token> = ReadonlySet<Expression<Token>>;
}

export class Productivity<in out Token> implements Expression.Visitor<
  Token,
  Productivity.Pending<Token>,
  boolean
> {
  readonly #productive = new Set<Expression<Token>>();

  readonly #bodies = new Set<Expression<Token>>();

  constructor(root: Expression<Token>) {
    while (this.#grows(root));
  }

  holds(expression: Expression<Token>): boolean {
    return expression.accept(this, new Set());
  }

  terminal(_: unknown, expectation: Expectation): boolean {
    return !(expectation instanceof Characters && expectation.isEmpty());
  }

  concatenation(
    elements: readonly Expression<Token>[],
    pending: Productivity.Pending<Token>
  ): boolean {
    return elements
      .map(element => element.accept(this, pending))
      .every(Boolean);
  }

  alternation(
    alternatives: Expression.Alternatives<Token>,
    pending: Productivity.Pending<Token>
  ): boolean {
    return alternatives
      .map(alternative => alternative.accept(this, pending))
      .some(Boolean);
  }

  optional(
    element: Expression<Token>,
    pending: Productivity.Pending<Token>
  ): boolean {
    element.accept(this, pending);

    return true;
  }

  repetition(
    element: Expression<Token>,
    bounds: Range<NonNegativeInteger>,
    pending: Productivity.Pending<Token>
  ): boolean {
    const productive = element.accept(this, pending);

    return productive || bounds.contains(NonNegativeInteger.of(0));
  }

  separated(
    list: Expression.List<Token>,
    pending: Productivity.Pending<Token>
  ): boolean {
    return list.expansion().accept(this, pending);
  }

  label(
    element: Expression<Token>,
    _: unknown,
    pending: Productivity.Pending<Token>
  ): boolean {
    return element.accept(this, pending);
  }

  rule(body: Expression<Token>): boolean {
    this.#bodies.add(body);

    return this.#productive.has(body);
  }

  reference(
    target: () => Expression<Token>,
    pending: Productivity.Pending<Token>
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

  #grows(root: Expression<Token>): boolean {
    const known = this.#known();

    this.holds(root);

    [...this.#bodies]
      .filter(body => this.holds(body))
      .forEach(body => this.#productive.add(body));

    return this.#known() > known;
  }
}
