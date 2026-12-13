import { type PartialIso } from '@fundamentry/category';
import { Absent, Option, Present } from '@fundamentry/coproduct';

import { Characters, type Expectation, Named } from '#project/expectation';
import { type Expression, type Fallback } from '#project/expression';
import { Choice, type Node, Nonterminal, Sequence } from '#project/tree';

export namespace Singles {
  export interface Single<in out Token> {
    readonly match: (token: Token) => Option<Node>;
    readonly expected: readonly Expectation[];
  }
}

export class Singles<in out Token> implements Fallback.Preferred<
  Token,
  undefined,
  Singles.Single<Token>
> {
  readonly #known = new Map<Expression<Token>, Option<Singles.Single<Token>>>();

  of(expression: Expression<Token>): Option<Singles.Single<Token>> {
    return this.#known.get(expression) ?? this.#analyse(expression);
  }

  terminal<Value extends Node>(
    conversion: PartialIso<Token, Value, unknown, string>,
    expectation: Expectation
  ): Present<Singles.Single<Token>> {
    return new Present({
      match: token =>
        conversion.to(token).match<Option<Node>>({
          onSuccess: value => new Present(value),
          onFailure: () => new Absent(),
        }),
      expected: [expectation].filter(
        expected => !(expected instanceof Characters && expected.isEmpty())
      ),
    });
  }

  concatenation(
    elements: readonly Expression<Token>[]
  ): Option<Singles.Single<Token>> {
    const [only, ...others] = elements;

    return Option.from(only)
      .filter(() => others.length === 0)
      .flatMap(element => this.of(element))
      .map(single =>
        Singles.#wrapped(
          single,
          value => new Sequence([value]),
          single.expected
        )
      );
  }

  alternation(
    alternatives: Expression.Alternatives<Token>
  ): Option<Singles.Single<Token>> {
    return Option.all(
      alternatives.map(alternative => this.of(alternative))
    ).map(singles => ({
      match: token =>
        singles.reduce<Option<Node>>(
          (found, { match }, index) =>
            found.orElse(() =>
              match(token).map(value => new Choice(index, value))
            ),
          new Absent()
        ),
      expected: singles.flatMap(({ expected }) => expected),
    }));
  }

  optional(): Absent {
    return new Absent();
  }

  repetition(): Absent {
    return new Absent();
  }

  separated(): Absent {
    return new Absent();
  }

  label(
    element: Expression<Token>,
    expectation: Expectation
  ): Option<Singles.Single<Token>> {
    return this.of(element).map(({ match, expected }) => ({
      match,
      expected: [expectation].filter(() => expected.length > 0),
    }));
  }

  rule(
    element: Expression<Token>,
    rule: Nonterminal.Rule<string>
  ): Option<Singles.Single<Token>> {
    return this.of(element).map(single =>
      Singles.#wrapped(
        single,
        value => new Nonterminal(rule, value),
        [new Named(rule.name())].filter(() => single.expected.length > 0)
      )
    );
  }

  reference(target: () => Expression<Token>): Option<Singles.Single<Token>> {
    return this.of(target());
  }

  #analyse(expression: Expression<Token>): Option<Singles.Single<Token>> {
    this.#known.set(expression, new Absent());

    const single = expression.accept(this, undefined);

    this.#known.set(expression, single);

    return single;
  }

  static #wrapped<Token>(
    { match }: Singles.Single<Token>,
    wrap: (value: Node) => Node,
    expected: readonly Expectation[]
  ): Singles.Single<Token> {
    return {
      match: token => match(token).map(wrap),
      expected,
    };
  }
}
