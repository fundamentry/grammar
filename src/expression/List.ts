import { type Range } from '@fundamentry/range';
import { type Integer } from '@fundamentry/scalar';

import { type Node, type Repetition } from '#project/tree';

import { type Expression } from './Expression.js';

export abstract class List<Token> implements Expression<Token> {
  readonly #element: Expression<Token>;

  readonly #separator: Expression<Token>;

  readonly #bounds: Range<Integer>;

  readonly #expansion: Expression<Token>;

  constructor(
    element: Expression<Token>,
    separator: Expression<Token>,
    bounds: Range<Integer>,
    expansion: Expression<Token>
  ) {
    this.#element = element;
    this.#separator = separator;
    this.#bounds = bounds;
    this.#expansion = expansion;
  }

  element(): Expression<Token> {
    return this.#element;
  }

  separator(): Expression<Token> {
    return this.#separator;
  }

  bounds(): Range<Integer> {
    return this.#bounds;
  }

  expansion(): Expression<Token> {
    return this.#expansion;
  }

  accept<Input, Output>(
    visitor: Expression.Visitor<Token, Input, Output>,
    input: Input
  ): Output {
    return visitor.separated(this, input);
  }

  abstract head(): Expression<Token>;

  abstract separators(count: number): number;

  abstract collect(expanded: Node): Repetition<Node, Node>;

  abstract spread(list: Repetition<Node, Node>): Node;

  abstract bounded(bounds: Range<Integer>): List<Token>;

  abstract rewrite(
    rewrite: (expression: Expression<Token>) => Expression<Token>
  ): List<Token>;
}
