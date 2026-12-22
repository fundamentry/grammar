import { RangeSet } from '@fundamentry/range';
import { type UnicodeScalarValue } from '@fundamentry/scalar';

import { Characters, type Expectation } from '#project/expectation';
import { type Expression } from '#project/expression';
import { type Nonterminal } from '#project/tree';

export namespace Repertoire {
  export type Seen = Set<Nonterminal.Rule<string>>;
}

export class Repertoire implements Expression.Visitor<
  UnicodeScalarValue,
  Repertoire.Seen,
  RangeSet<UnicodeScalarValue>
> {
  of(expression: Expression<UnicodeScalarValue>): RangeSet<UnicodeScalarValue> {
    return expression.accept(this, new Set());
  }

  terminal(_: unknown, expectation: Expectation): RangeSet<UnicodeScalarValue> {
    return expectation instanceof Characters
      ? expectation.ranges()
      : RangeSet.empty();
  }

  concatenation(
    elements: readonly Expression<UnicodeScalarValue>[],
    seen: Repertoire.Seen
  ): RangeSet<UnicodeScalarValue> {
    return this.#united(elements, seen);
  }

  alternation(
    alternatives: Expression.Alternatives<UnicodeScalarValue>,
    seen: Repertoire.Seen
  ): RangeSet<UnicodeScalarValue> {
    return this.#united(alternatives, seen);
  }

  optional(
    element: Expression<UnicodeScalarValue>,
    seen: Repertoire.Seen
  ): RangeSet<UnicodeScalarValue> {
    return element.accept(this, seen);
  }

  repetition(
    element: Expression<UnicodeScalarValue>,
    _: unknown,
    seen: Repertoire.Seen
  ): RangeSet<UnicodeScalarValue> {
    return element.accept(this, seen);
  }

  separated(
    list: Expression.List<UnicodeScalarValue>,
    seen: Repertoire.Seen
  ): RangeSet<UnicodeScalarValue> {
    return list.expansion().accept(this, seen);
  }

  label(
    element: Expression<UnicodeScalarValue>,
    _: unknown,
    seen: Repertoire.Seen
  ): RangeSet<UnicodeScalarValue> {
    return element.accept(this, seen);
  }

  rule(
    element: Expression<UnicodeScalarValue>,
    rule: Nonterminal.Rule<string>,
    seen: Repertoire.Seen
  ): RangeSet<UnicodeScalarValue> {
    if (seen.has(rule)) return RangeSet.empty();

    seen.add(rule);

    return element.accept(this, seen);
  }

  reference(
    target: () => Expression<UnicodeScalarValue>,
    seen: Repertoire.Seen
  ): RangeSet<UnicodeScalarValue> {
    return target().accept(this, seen);
  }

  #united(
    expressions: readonly Expression<UnicodeScalarValue>[],
    seen: Repertoire.Seen
  ): RangeSet<UnicodeScalarValue> {
    return expressions.reduce(
      (united, expression) => united.union(expression.accept(this, seen)),
      RangeSet.empty<UnicodeScalarValue>()
    );
  }
}
