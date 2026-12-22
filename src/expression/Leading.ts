import { type Range } from '@fundamentry/range';
import { type NonNegativeInteger } from '@fundamentry/scalar';

import { type Node, Repetition, Sequence } from '#project/tree';

import { Concatenation } from './Concatenation.js';
import { type Expression } from './Expression.js';
import { List } from './List.js';
import { Repetition as Repeated } from './Repetition.js';

export class Leading<Token> extends List<Token> {
  readonly #opening: Expression<Token> = new Concatenation([]);

  constructor(
    element: Expression<Token>,
    separator: Expression<Token>,
    bounds: Range<NonNegativeInteger>
  ) {
    super(
      element,
      separator,
      bounds,
      new Repeated(new Concatenation([separator, element]), bounds)
    );
  }

  override head(): Expression<Token> {
    return this.element();
  }

  override separators(count: number): number {
    return count;
  }

  override opening(): Expression<Token> {
    return this.#opening;
  }

  override pairs(): Range<NonNegativeInteger> {
    return this.bounds();
  }

  override spread(list: Repetition<Node, Node>): Node {
    const separators = list.separators();

    return new Repetition(
      list
        .elements()
        .flatMap((item, index) =>
          separators
            .slice(index, index + 1)
            .map(separator => new Sequence([separator, item]))
        )
    );
  }

  override bounded(bounds: Range<NonNegativeInteger>): Leading<Token> {
    return new Leading(this.element(), this.separator(), bounds);
  }

  override rewrite(
    rewrite: (expression: Expression<Token>) => Expression<Token>
  ): Leading<Token> {
    return new Leading(
      rewrite(this.element()),
      rewrite(this.separator()),
      this.bounds()
    );
  }
}
