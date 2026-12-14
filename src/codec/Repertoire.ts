import { RangeSet } from '@fundamentry/range';
import { type CodePoint } from '@fundamentry/scalar';

import { Characters, type Expectation } from '#project/expectation';
import { type Expression } from '#project/expression';
import { type Nonterminal } from '#project/tree';

export namespace Repertoire {
  export type Seen = Set<Nonterminal.Rule<string>>;
}

export class Repertoire implements Expression.Visitor<
  CodePoint,
  Repertoire.Seen,
  RangeSet<CodePoint>
> {
  of(expression: Expression<CodePoint>): RangeSet<CodePoint> {
    return expression.accept(this, new Set());
  }

  terminal(_: unknown, expectation: Expectation): RangeSet<CodePoint> {
    return expectation instanceof Characters
      ? expectation.ranges()
      : RangeSet.empty();
  }

  concatenation(
    elements: readonly Expression<CodePoint>[],
    seen: Repertoire.Seen
  ): RangeSet<CodePoint> {
    return this.#united(elements, seen);
  }

  alternation(
    alternatives: Expression.Alternatives<CodePoint>,
    seen: Repertoire.Seen
  ): RangeSet<CodePoint> {
    return this.#united(alternatives, seen);
  }

  optional(
    element: Expression<CodePoint>,
    seen: Repertoire.Seen
  ): RangeSet<CodePoint> {
    return element.accept(this, seen);
  }

  repetition(
    element: Expression<CodePoint>,
    _: unknown,
    seen: Repertoire.Seen
  ): RangeSet<CodePoint> {
    return element.accept(this, seen);
  }

  separated(
    list: Expression.List<CodePoint>,
    seen: Repertoire.Seen
  ): RangeSet<CodePoint> {
    return list.expansion().accept(this, seen);
  }

  label(
    element: Expression<CodePoint>,
    _: unknown,
    seen: Repertoire.Seen
  ): RangeSet<CodePoint> {
    return element.accept(this, seen);
  }

  rule(
    element: Expression<CodePoint>,
    rule: Nonterminal.Rule<string>,
    seen: Repertoire.Seen
  ): RangeSet<CodePoint> {
    if (seen.has(rule)) return RangeSet.empty();

    seen.add(rule);

    return element.accept(this, seen);
  }

  reference(
    target: () => Expression<CodePoint>,
    seen: Repertoire.Seen
  ): RangeSet<CodePoint> {
    return target().accept(this, seen);
  }

  #united(
    expressions: readonly Expression<CodePoint>[],
    seen: Repertoire.Seen
  ): RangeSet<CodePoint> {
    return expressions.reduce(
      (united, expression) => united.union(expression.accept(this, seen)),
      RangeSet.empty<CodePoint>()
    );
  }
}
