import { type Range } from '@fundamentry/range';
import { type NonNegativeInteger } from '@fundamentry/scalar';

import { type Node, type Repetition } from '#project/tree';

import { Concatenation } from './Concatenation.js';
import { type Expression } from './Expression.js';

export abstract class List<Token> implements Expression<Token> {
  readonly #element: Expression<Token>;

  readonly #separator: Expression<Token>;

  readonly #bounds: Range<NonNegativeInteger>;

  readonly #expansion: Expression<Token>;

  readonly #pair: Expression<Token>;

  constructor(
    element: Expression<Token>,
    separator: Expression<Token>,
    bounds: Range<NonNegativeInteger>,
    expansion: Expression<Token>
  ) {
    this.#element = element;
    this.#separator = separator;
    this.#bounds = bounds;
    this.#expansion = expansion;
    this.#pair = new Concatenation([separator, element]);
  }

  element(): Expression<Token> {
    return this.#element;
  }

  separator(): Expression<Token> {
    return this.#separator;
  }

  bounds(): Range<NonNegativeInteger> {
    return this.#bounds;
  }

  expansion(): Expression<Token> {
    return this.#expansion;
  }

  pair(): Expression<Token> {
    return this.#pair;
  }

  accept<Input, Output>(
    visitor: Expression.Visitor<Token, Input, Output>,
    input: Input
  ): Output {
    return visitor.separated(this, input);
  }

  abstract head(): Expression<Token>;

  abstract separators(count: number): number;

  abstract opening(): Expression<Token>;

  abstract pairs(): Range<NonNegativeInteger>;

  abstract spread(list: Repetition<Node, Node>): Node;

  abstract bounded(bounds: Range<NonNegativeInteger>): List<Token>;

  abstract rewrite(
    rewrite: (expression: Expression<Token>) => Expression<Token>
  ): List<Token>;
}
