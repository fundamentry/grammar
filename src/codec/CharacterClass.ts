import { Absent, Option, Present } from '@fundamentry/coproduct';
import { type RangeSet } from '@fundamentry/range';
import { type CodePoint } from '@fundamentry/scalar';

import { Characters, type Expectation } from '#project/expectation';
import { type Expression } from '#project/expression';
import { type Nonterminal } from '#project/tree';

import { type Routes } from './Routes.js';

export class CharacterClass implements Expression.Visitor<
  CodePoint,
  Routes.Rules,
  Option<RangeSet<CodePoint>>
> {
  of(expression: Expression<CodePoint>): Option<RangeSet<CodePoint>> {
    return expression.accept(this, new Set());
  }

  terminal(_: unknown, expectation: Expectation): Option<RangeSet<CodePoint>> {
    return new Present(expectation)
      .filter(candidate => candidate instanceof Characters)
      .map(characters => characters.ranges());
  }

  concatenation(
    elements: readonly Expression<CodePoint>[],
    rules: Routes.Rules
  ): Option<RangeSet<CodePoint>> {
    const [only, ...others] = elements;

    return Option.from(only)
      .filter(() => others.length === 0)
      .flatMap(element => element.accept(this, rules));
  }

  alternation(
    [first, ...others]: Expression.Alternatives<CodePoint>,
    rules: Routes.Rules
  ): Option<RangeSet<CodePoint>> {
    return others.reduce(
      (united, other) =>
        united.flatMap(ranges =>
          other.accept(this, rules).map(more => ranges.union(more))
        ),
      first.accept(this, rules)
    );
  }

  optional(): Option<RangeSet<CodePoint>> {
    return new Absent();
  }

  repetition(): Option<RangeSet<CodePoint>> {
    return new Absent();
  }

  separated(): Option<RangeSet<CodePoint>> {
    return new Absent();
  }

  label(
    element: Expression<CodePoint>,
    _: unknown,
    rules: Routes.Rules
  ): Option<RangeSet<CodePoint>> {
    return element.accept(this, rules);
  }

  rule(
    element: Expression<CodePoint>,
    rule: Nonterminal.Rule<string>,
    rules: Routes.Rules
  ): Option<RangeSet<CodePoint>> {
    return rules.has(rule)
      ? new Absent()
      : element.accept(this, new Set(rules).add(rule));
  }

  reference(
    target: () => Expression<CodePoint>,
    rules: Routes.Rules
  ): Option<RangeSet<CodePoint>> {
    return target().accept(this, rules);
  }
}
