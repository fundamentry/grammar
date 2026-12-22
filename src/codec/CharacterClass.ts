import { Absent, Option, Present } from '@fundamentry/coproduct';
import { type RangeSet } from '@fundamentry/range';
import { type UnicodeScalarValue } from '@fundamentry/scalar';

import { Characters, type Expectation } from '#project/expectation';
import { type Expression } from '#project/expression';
import { type Nonterminal } from '#project/tree';

import { type Routes } from './Routes.js';

export class CharacterClass implements Expression.Visitor<
  UnicodeScalarValue,
  Routes.Rules,
  Option<RangeSet<UnicodeScalarValue>>
> {
  of(
    expression: Expression<UnicodeScalarValue>
  ): Option<RangeSet<UnicodeScalarValue>> {
    return expression.accept(this, new Set());
  }

  terminal(
    _: unknown,
    expectation: Expectation
  ): Option<RangeSet<UnicodeScalarValue>> {
    return new Present(expectation)
      .filter(candidate => candidate instanceof Characters)
      .map(characters => characters.ranges());
  }

  concatenation(
    elements: readonly Expression<UnicodeScalarValue>[],
    rules: Routes.Rules
  ): Option<RangeSet<UnicodeScalarValue>> {
    const [only, ...others] = elements;

    return Option.from(only)
      .filter(() => others.length === 0)
      .flatMap(element => element.accept(this, rules));
  }

  alternation(
    [first, ...others]: Expression.Alternatives<UnicodeScalarValue>,
    rules: Routes.Rules
  ): Option<RangeSet<UnicodeScalarValue>> {
    return others.reduce(
      (united, other) =>
        united.flatMap(ranges =>
          other.accept(this, rules).map(more => ranges.union(more))
        ),
      first.accept(this, rules)
    );
  }

  optional(): Option<RangeSet<UnicodeScalarValue>> {
    return new Absent();
  }

  repetition(): Option<RangeSet<UnicodeScalarValue>> {
    return new Absent();
  }

  separated(): Option<RangeSet<UnicodeScalarValue>> {
    return new Absent();
  }

  label(
    element: Expression<UnicodeScalarValue>,
    _: unknown,
    rules: Routes.Rules
  ): Option<RangeSet<UnicodeScalarValue>> {
    return element.accept(this, rules);
  }

  rule(
    element: Expression<UnicodeScalarValue>,
    rule: Nonterminal.Rule<string>,
    rules: Routes.Rules
  ): Option<RangeSet<UnicodeScalarValue>> {
    return rules.has(rule)
      ? new Absent()
      : element.accept(this, new Set(rules).add(rule));
  }

  reference(
    target: () => Expression<UnicodeScalarValue>,
    rules: Routes.Rules
  ): Option<RangeSet<UnicodeScalarValue>> {
    return target().accept(this, rules);
  }
}
