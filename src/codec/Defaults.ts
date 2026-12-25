import {
  Failure,
  Option,
  Present,
  type Result,
  Success,
} from '@fundamentry/coproduct';
import { BelowValue, Range, RangeSet, ValueCut } from '@fundamentry/range';
import {
  type NonNegativeInteger,
  type UnicodeScalarValue,
} from '@fundamentry/scalar';

import {
  Characters,
  type Expectation,
  Named,
  Quoted,
} from '#project/expectation';
import { type Expression } from '#project/expression';
import { Mismatch } from '#project/mismatch';
import { type Nonterminal } from '#project/tree';

export const preset: unique symbol = Symbol('preset');

export namespace Defaults {
  export type Text = Result<string, Expectation | Mismatch>;

  export type Shortest = Result<string, Expectation>;

  export type Rules = ReadonlySet<Nonterminal.Rule<string>>;

  export type Key = Expression<UnicodeScalarValue> | Nonterminal.Rule<string>;

  export interface Preset {
    readonly text: string;
  }

  export type Presets = ReadonlyMap<Key, Preset>;

  export interface Draft {
    readonly text: string;

    readonly held: ReadonlySet<Preset>;

    readonly ambiguity: readonly Expectation[];
  }

  export type Drafted = Result<Draft, Expectation>;
}

export class Defaults implements Expression.Visitor<
  UnicodeScalarValue,
  Defaults.Rules,
  Defaults.Drafted
> {
  static readonly #empty: Defaults.Draft = {
    text: '',
    held: new Set(),
    ambiguity: [],
  };

  readonly #presets: Defaults.Presets;

  constructor(presets: Defaults.Presets = new Map()) {
    this.#presets = presets;
  }

  text(expression: Expression<UnicodeScalarValue>): Defaults.Text {
    return this.#visit(expression, new Set()).flatMap(({ text, ambiguity }) =>
      ambiguity.length > 0
        ? new Failure(new Mismatch(0, ambiguity, 'nothing'))
        : new Success(text)
    );
  }

  shortest(expression: Expression<UnicodeScalarValue>): Defaults.Shortest {
    return this.#visit(expression, new Set()).map(({ text }) => text);
  }

  terminal(_: unknown, expectation: Expectation): Defaults.Drafted {
    return new Present(expectation)
      .filter(candidate => candidate instanceof Characters)
      .filter(characters => !characters.isEmpty())
      .map(characters => characters.ranges().span().lower())
      .filter(lower => lower instanceof ValueCut)
      .map(lower => lower.value())
      .filter(first =>
        expectation.equals(new Characters(RangeSet.of(Range.singleton(first))))
      )
      .map(first => ({
        text: String(first),
        held: new Set<Defaults.Preset>(),
        ambiguity: [],
      }))
      .orFail(expectation);
  }

  concatenation(
    elements: readonly Expression<UnicodeScalarValue>[],
    rules: Defaults.Rules
  ): Defaults.Drafted {
    return elements.reduce<Defaults.Drafted>(
      (drafted, element) =>
        drafted.flatMap(prefix =>
          this.#following(prefix, element, rules).map(suffix =>
            Defaults.#joined(prefix, suffix)
          )
        ),
      new Success(Defaults.#empty)
    );
  }

  alternation(
    [first, ...others]: Expression.Alternatives<UnicodeScalarValue>,
    rules: Defaults.Rules
  ): Defaults.Drafted {
    const ranked = (draft: Defaults.Draft, other: Defaults.Draft) =>
      draft.held.size - other.held.size ||
      other.text.length - draft.text.length;

    const candidates = ({ text, ambiguity }: Defaults.Draft) =>
      ambiguity.length > 0 ? ambiguity : [Quoted.of(text)];

    const kept = (draft: Defaults.Draft, other: Defaults.Draft) =>
      ranked(draft, other) > 0 || draft.text === other.text
        ? draft
        : { ...draft, ambiguity: [...candidates(draft), ...candidates(other)] };

    const compared = (draft: Defaults.Draft, other: Defaults.Draft) =>
      ranked(draft, other) < 0 ? other : kept(draft, other);

    const preferred = (drafted: Defaults.Drafted, other: Defaults.Drafted) =>
      drafted.match<Defaults.Drafted>({
        onSuccess: draft =>
          new Success(
            other.match({
              onSuccess: candidate => compared(draft, candidate),
              onFailure: () => draft,
            })
          ),
        onFailure: () => other.orElse(() => drafted),
      });

    return others.reduce<Defaults.Drafted>(
      (drafted, other) => preferred(drafted, this.#visit(other, rules)),
      this.#visit(first, rules)
    );
  }

  optional(
    element: Expression<UnicodeScalarValue>,
    rules: Defaults.Rules
  ): Defaults.Drafted {
    const drafted = this.#visit(element, rules);

    return Defaults.#holds(drafted) ? drafted : new Success(Defaults.#empty);
  }

  repetition(
    element: Expression<UnicodeScalarValue>,
    bounds: Range<NonNegativeInteger>,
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
    list: Expression.List<UnicodeScalarValue>,
    rules: Defaults.Rules
  ): Defaults.Drafted {
    return this.#visit(list.expansion(), rules);
  }

  label(
    element: Expression<UnicodeScalarValue>,
    _: unknown,
    rules: Defaults.Rules
  ): Defaults.Drafted {
    return this.#visit(element, rules);
  }

  rule(
    element: Expression<UnicodeScalarValue>,
    rule: Nonterminal.Rule<string>,
    rules: Defaults.Rules
  ): Defaults.Drafted {
    const named = new Named(rule.name());

    return this.#preset(rule, () =>
      rules.has(rule)
        ? new Failure(named)
        : this.#visit(element, new Set(rules).add(rule))
            .map(draft => ({
              ...draft,
              ambiguity: draft.ambiguity.slice(0, 1).map(() => named),
            }))
            .mapError(() => named)
    );
  }

  reference(
    target: () => Expression<UnicodeScalarValue>,
    rules: Defaults.Rules
  ): Defaults.Drafted {
    return this.#visit(target(), rules);
  }

  #visit(
    expression: Expression<UnicodeScalarValue>,
    rules: Defaults.Rules
  ): Defaults.Drafted {
    return this.#preset(expression, () => expression.accept(this, rules));
  }

  #following(
    prefix: Defaults.Draft,
    element: Expression<UnicodeScalarValue>,
    rules: Defaults.Rules
  ): Defaults.Drafted {
    const remaining = new Defaults(
      new Map([...this.#presets].filter(([, given]) => !prefix.held.has(given)))
    );

    return remaining
      .#visit(element, rules)
      .orElse(() => this.#visit(element, rules));
  }

  #preset(
    key: Defaults.Key,
    otherwise: () => Defaults.Drafted
  ): Defaults.Drafted {
    return Option.from(this.#presets.get(key)).match<Defaults.Drafted>({
      onPresent: found =>
        new Success({
          text: found.text,
          held: new Set([found]),
          ambiguity: [],
        }),
      onAbsent: otherwise,
    });
  }

  static #holds(drafted: Defaults.Drafted): boolean {
    return drafted.match({
      onSuccess: ({ held }) => held.size > 0,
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
      held: new Set([...prefix.held, ...suffix.held]),
      ambiguity: [...prefix.ambiguity, ...suffix.ambiguity],
    };
  }
}
