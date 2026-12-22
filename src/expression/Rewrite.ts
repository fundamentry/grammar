import { type PartialIso } from '@fundamentry/category';
import { type Range } from '@fundamentry/range';
import { type NonNegativeInteger } from '@fundamentry/scalar';

import { type Expectation } from '#project/expectation';
import { type Node, type Nonterminal } from '#project/tree';

import { Alternation } from './Alternation.js';
import { Concatenation } from './Concatenation.js';
import { type Expression } from './Expression.js';
import { Optional } from './Optional.js';
import { Repetition } from './Repetition.js';

export abstract class Rewrite<Token> implements Expression.Visitor<
  Token,
  Expression<Token>,
  Expression<Token>
> {
  rewrite(expression: Expression<Token>): Expression<Token> {
    return expression.accept(this, expression);
  }

  concatenation(elements: readonly Expression<Token>[]): Expression<Token> {
    return new Concatenation(elements.map(element => this.rewrite(element)));
  }

  alternation([
    first,
    ...others
  ]: Expression.Alternatives<Token>): Expression<Token> {
    return new Alternation([
      this.rewrite(first),
      ...others.map(other => this.rewrite(other)),
    ]);
  }

  optional(element: Expression<Token>): Expression<Token> {
    return new Optional(this.rewrite(element));
  }

  repetition(
    element: Expression<Token>,
    bounds: Range<NonNegativeInteger>
  ): Expression<Token> {
    return new Repetition(this.rewrite(element), bounds);
  }

  separated(list: Expression.List<Token>): Expression<Token> {
    return list.rewrite(expression => this.rewrite(expression));
  }

  abstract terminal<Value extends Node>(
    conversion: PartialIso<Token, Value, unknown, string>,
    expectation: Expectation,
    original: Expression<Token>
  ): Expression<Token>;

  abstract label(
    element: Expression<Token>,
    expectation: Expectation,
    original: Expression<Token>
  ): Expression<Token>;

  abstract rule(
    element: Expression<Token>,
    rule: Nonterminal.Rule<string>,
    original: Expression<Token>
  ): Expression<Token>;

  abstract reference(
    target: () => Expression<Token>,
    original: Expression<Token>
  ): Expression<Token>;
}
