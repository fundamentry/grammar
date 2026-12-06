import { BelowValue, Range } from '@fundamentry/range';
import { Integer } from '@fundamentry/scalar';

import { type Node, Option, Repetition, Sequence } from '#project/tree';

import { Concatenation } from './Concatenation.js';
import { type Expression } from './Expression.js';
import { List } from './List.js';
import { Optional } from './Optional.js';
import { Repetition as Repeated } from './Repetition.js';

export class Separated<Token> extends List<Token> {
  readonly #head: Expression<Token>;

  constructor(
    element: Expression<Token>,
    separator: Expression<Token>,
    bounds: Range<Integer>,
    head: Expression<Token> = element
  ) {
    super(
      element,
      separator,
      bounds,
      Separated.expand(element, separator, bounds, head)
    );

    this.#head = head;
  }

  static expand<Token>(
    element: Expression<Token>,
    separator: Expression<Token>,
    bounds: Range<Integer>,
    head: Expression<Token> = element
  ): Expression<Token> {
    const list = new Concatenation([
      head,
      new Repeated(
        new Concatenation([separator, element]),
        Separated.rest(bounds)
      ),
    ]);

    return bounds.contains(Integer.of(0)) ? new Optional(list) : list;
  }

  static rest(bounds: Range<Integer>): Range<Integer> {
    const items = bounds.clamp(Range.atLeast(Integer.of(1))).canonical();
    const lower = items.lower();
    const upper = items.upper();

    if (!(lower instanceof BelowValue) || items.isEmpty())
      throw new RangeError(`Invalid list bounds: ${String(bounds)}`);

    return upper instanceof BelowValue
      ? Range.closedOpen(lower.value().decrement(), upper.value().decrement())
      : Range.atLeast(lower.value().decrement());
  }

  override head(): Expression<Token> {
    return this.#head;
  }

  override separators(count: number): number {
    return Math.max(count - 1, 0);
  }

  override collect(expanded: Node): Repetition<Node, Node> {
    const lists = expanded instanceof Option ? expanded.children() : [expanded];
    const parts = lists.flatMap(list => list.children());
    const pairs = parts.slice(1).flatMap(rest => rest.children());

    return new Repetition(
      [
        ...parts.slice(0, 1),
        ...pairs.flatMap(pair => pair.children().slice(1)),
      ],
      pairs.flatMap(pair => pair.children().slice(0, 1))
    );
  }

  override spread(list: Repetition<Node, Node>): Node {
    const [first, ...rest] = list.elements();
    const separators = list.separators();
    const pairs = rest.flatMap((item, index) =>
      separators
        .slice(index, index + 1)
        .map(separator => new Sequence([separator, item]))
    );
    const spread = first && new Sequence([first, new Repetition(pairs)]);

    return this.bounds().contains(Integer.of(0))
      ? new Option(spread)
      : (spread ?? new Sequence([]));
  }

  override rewrite(
    rewrite: (expression: Expression<Token>) => Expression<Token>
  ): Separated<Token> {
    return new Separated(
      rewrite(this.element()),
      rewrite(this.separator()),
      this.bounds(),
      rewrite(this.#head)
    );
  }
}
