import {
  Failure,
  Option,
  Present,
  type Result,
  Success,
} from '@fundamentry/coproduct';
import { BelowValue, Range, RangeSet, ValueCut } from '@fundamentry/range';
import { type CodePoint, type Integer } from '@fundamentry/scalar';

import { Characters, type Expectation, Named } from '#project/expectation';
import { type Expression } from '#project/expression';
import { type Nonterminal } from '#project/tree';

export const preset: unique symbol = Symbol('preset');

export namespace Defaults {
  export type Text = Result<string, Expectation>;

  export type Rules = ReadonlySet<Nonterminal.Rule<string>>;

  export type Presets = ReadonlyMap<Expression<CodePoint>, string>;

  export interface Draft {
    readonly text: string;

    readonly presets: number;
  }

  export type Drafted = Result<Draft, Expectation>;
}

export class Defaults implements Expression.Visitor<
  CodePoint,
  Defaults.Rules,
  Defaults.Drafted
> {
  static readonly #empty: Defaults.Draft = { text: '', presets: 0 };

  readonly #presets: Defaults.Presets;

  constructor(presets: Defaults.Presets = new Map()) {
    this.#presets = presets;
  }

  text(expression: Expression<CodePoint>): Defaults.Text {
    return this.#visit(expression, new Set()).map(({ text }) => text);
  }

  terminal(_: unknown, expectation: Expectation): Defaults.Drafted {
    return new Present(expectation)
      .filter(candidate => candidate instanceof Characters)
      .map(characters => characters.ranges().span().lower())
      .filter(lower => lower instanceof ValueCut)
      .map(lower => lower.value())
      .filter(first =>
        expectation.equals(new Characters(RangeSet.of(Range.singleton(first))))
      )
      .map(first => ({ text: String(first), presets: 0 }))
      .orFail(expectation);
  }

  concatenation(
    elements: readonly Expression<CodePoint>[],
    rules: Defaults.Rules
  ): Defaults.Drafted {
    return elements.reduce<Defaults.Drafted>(
      (drafted, element) =>
        drafted.flatMap(prefix =>
          this.#visit(element, rules).map(suffix =>
            Defaults.#joined(prefix, suffix)
          )
        ),
      new Success(Defaults.#empty)
    );
  }

  alternation(
    [first, ...others]: Expression.Alternatives<CodePoint>,
    rules: Defaults.Rules
  ): Defaults.Drafted {
    const better = (draft: Defaults.Draft, other: Defaults.Draft) =>
      other.presets === draft.presets
        ? other.text.length < draft.text.length
        : other.presets > draft.presets;

    const preferred = (drafted: Defaults.Drafted, other: Defaults.Drafted) =>
      drafted.ok() && !(other.ok() && better(drafted.value(), other.value()))
        ? drafted
        : other.orElse(() => drafted);

    return others.reduce<Defaults.Drafted>(
      (drafted, other) => preferred(drafted, this.#visit(other, rules)),
      this.#visit(first, rules)
    );
  }

  optional(
    element: Expression<CodePoint>,
    rules: Defaults.Rules
  ): Defaults.Drafted {
    const drafted = this.#visit(element, rules);

    return Defaults.#holds(drafted) ? drafted : new Success(Defaults.#empty);
  }

  repetition(
    element: Expression<CodePoint>,
    bounds: Range<Integer>,
    rules: Defaults.Rules
  ): Defaults.Drafted {
    const lower = bounds.canonical().lower();
    const minimum = lower instanceof BelowValue ? lower.value().value() : 0;
    const drafted = this.#visit(element, rules);

    return Defaults.#holds(drafted)
      ? drafted.flatMap(held =>
          Defaults.#copies(
            new Defaults().#visit(element, rules),
            minimum - 1
          ).map(rest => Defaults.#joined(held, rest))
        )
      : Defaults.#copies(drafted, minimum);
  }

  separated(
    _: unknown,
    __: unknown,
    ___: unknown,
    expansion: Expression<CodePoint>,
    rules: Defaults.Rules
  ): Defaults.Drafted {
    return this.#visit(expansion, rules);
  }

  label(
    element: Expression<CodePoint>,
    _: unknown,
    rules: Defaults.Rules
  ): Defaults.Drafted {
    return this.#visit(element, rules);
  }

  rule(
    element: Expression<CodePoint>,
    rule: Nonterminal.Rule<string>,
    rules: Defaults.Rules
  ): Defaults.Drafted {
    return rules.has(rule)
      ? new Failure(new Named(rule.name()))
      : this.#visit(element, new Set(rules).add(rule)).mapError(
          () => new Named(rule.name())
        );
  }

  reference(
    target: () => Expression<CodePoint>,
    rules: Defaults.Rules
  ): Defaults.Drafted {
    return this.#visit(target(), rules);
  }

  #visit(
    expression: Expression<CodePoint>,
    rules: Defaults.Rules
  ): Defaults.Drafted {
    return Option.from(this.#presets.get(expression)).match<Defaults.Drafted>({
      onPresent: text => new Success({ text, presets: 1 }),
      onAbsent: () => expression.accept(this, rules),
    });
  }

  static #holds(drafted: Defaults.Drafted): boolean {
    return drafted.match({
      onSuccess: ({ presets }) => presets > 0,
      onFailure: () => false,
    });
  }

  static #copies(drafted: Defaults.Drafted, count: number): Defaults.Drafted {
    return Array.from(
      { length: Math.max(count, 0) },
      () => drafted
    ).reduce<Defaults.Drafted>(
      (copied, copy) =>
        copied.flatMap(prefix =>
          copy.map(suffix => Defaults.#joined(prefix, suffix))
        ),
      new Success(Defaults.#empty)
    );
  }

  static #joined(
    prefix: Defaults.Draft,
    suffix: Defaults.Draft
  ): Defaults.Draft {
    return {
      text: prefix.text + suffix.text,
      presets: prefix.presets + suffix.presets,
    };
  }
}
