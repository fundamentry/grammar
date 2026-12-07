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
    return Separated.shift(bounds, Integer.of(1), count => count.decrement());
  }

  static items(groups: Range<Integer>): Range<Integer> {
    return Separated.shift(groups, Integer.of(0), count => count.increment());
  }

  static shift(
    bounds: Range<Integer>,
    least: Integer,
    shift: (count: Integer) => Integer
  ): Range<Integer> {
    const counts = bounds.clamp(Range.atLeast(least)).canonical();
    const lower = counts.lower();
    const upper = counts.upper();

    if (!(lower instanceof BelowValue) || counts.isEmpty())
      throw new RangeError(`Invalid list bounds: ${String(bounds)}`);

    return upper instanceof BelowValue
      ? Range.closedOpen(shift(lower.value()), shift(upper.value()))
      : Range.atLeast(shift(lower.value()));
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

  override bounded(bounds: Range<Integer>): Separated<Token> {
    return new Separated(this.element(), this.separator(), bounds, this.#head);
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
