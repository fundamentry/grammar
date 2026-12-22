import { type PartialIso } from '@fundamentry/category';
import { type Range } from '@fundamentry/range';
import { type NonNegativeInteger } from '@fundamentry/scalar';

import { type Expectation } from '#project/expectation';
import { type Node, type Nonterminal } from '#project/tree';

import { type List as Listed } from './List.js';

export interface Expression<Token> {
  accept<Input, Output>(
    visitor: Expression.Visitor<Token, Input, Output>,
    input: Input
  ): Output;
}

export namespace Expression {
  export type Alternatives<Token> = readonly [
    Expression<Token>,
    ...Expression<Token>[],
  ];

  export type List<Token> = Listed<Token>;

  export interface Visitor<Token, Input, Output> extends Composites<
    Token,
    Input,
    Output
  > {
    terminal<Value extends Node>(
      conversion: PartialIso<Token, Value, unknown, string>,
      expectation: Expectation,
      input: Input
    ): Output;
  }

  export interface Composites<Token, Input, Output> {
    concatenation(elements: readonly Expression<Token>[], input: Input): Output;

    alternation(alternatives: Alternatives<Token>, input: Input): Output;

    optional(element: Expression<Token>, input: Input): Output;

    repetition(
      element: Expression<Token>,
      bounds: Range<NonNegativeInteger>,
      input: Input
    ): Output;

    separated(list: List<Token>, input: Input): Output;

    label(
      element: Expression<Token>,
      expectation: Expectation,
      input: Input
    ): Output;

    rule(
      element: Expression<Token>,
      rule: Nonterminal.Rule<string>,
      input: Input
    ): Output;

    reference(target: () => Expression<Token>, input: Input): Output;
  }
}
