import { type UnicodeScalarValue } from '@fundamentry/scalar';

import { type Expression } from '#project/expression';
import { type Nonterminal } from '#project/tree';

import { Move } from './Move.js';
import { Route } from './Route.js';
import { type Steps } from './Steps.js';

export namespace Routes {
  export interface Target extends Route.Target {
    rule(): Nonterminal.Rule<string>;
  }

  export type Rules = ReadonlySet<Nonterminal.Rule<string>>;

  export type Fallbacks = (
    expression: Expression<UnicodeScalarValue>
  ) => Steps.Fallback;

  export type Finding<in R, out F> = (
    target: R,
    expression: Expression<UnicodeScalarValue>
  ) => F;

  export interface Visit {
    readonly rules: Rules;

    readonly at: Expression<UnicodeScalarValue>;
  }
}

export class Routes<
  R extends Routes.Target = Routes.Target,
  F extends Route.Target = R,
> implements Expression.Visitor<
  UnicodeScalarValue,
  Routes.Visit,
  readonly Route<F>[]
> {
  readonly #targets: readonly R[];

  readonly #fallbacks: Routes.Fallbacks;

  readonly #found: Routes.Finding<R, F>;

  constructor(
    targets: readonly R[],
    fallbacks: Routes.Fallbacks,
    found: Routes.Finding<R, F>
  ) {
    this.#targets = targets;
    this.#fallbacks = fallbacks;
    this.#found = found;
  }

  from(expression: Expression<UnicodeScalarValue>): readonly Route<F>[] {
    return this.#visit(expression, new Set());
  }

  exclusive(expression: Expression<UnicodeScalarValue>): readonly Route<F>[] {
    const routes = this.from(expression);
    const [clash] = routes.flatMap((route: Route<F>, index) =>
      routes
        .slice(index + 1)
        .filter(other => !route.path().excludes(other.path()))
        .map(other => `${String(route)} and ${String(other)}`)
    );

    if (clash) throw new RangeError(`Routes ${clash} can meet in one tree`);

    return routes;
  }

  terminal(): readonly Route<F>[] {
    return [];
  }

  concatenation(
    elements: readonly Expression<UnicodeScalarValue>[],
    { rules }: Routes.Visit
  ): readonly Route<F>[] {
    return elements.flatMap((element, index) =>
      this.#visit(element, rules).map(route =>
        route.after(Move.sequence(index))
      )
    );
  }

  alternation(
    alternatives: Expression.Alternatives<UnicodeScalarValue>,
    { rules }: Routes.Visit
  ): readonly Route<F>[] {
    return alternatives.flatMap((alternative, index) =>
      this.#visit(alternative, rules).map(route =>
        route.after(
          Move.choice(
            index,
            this.#fallbacks(alternative),
            alternatives.map(other => this.#fallbacks(other))
          )
        )
      )
    );
  }

  optional(
    element: Expression<UnicodeScalarValue>,
    { rules }: Routes.Visit
  ): readonly Route<F>[] {
    return this.#visit(element, rules).map(route =>
      route.after(Move.option(this.#fallbacks(element)))
    );
  }

  repetition(): readonly Route<F>[] {
    return [];
  }

  separated(): readonly Route<F>[] {
    return [];
  }

  label(
    element: Expression<UnicodeScalarValue>,
    _: unknown,
    { rules }: Routes.Visit
  ): readonly Route<F>[] {
    return this.#visit(element, rules);
  }

  rule(
    element: Expression<UnicodeScalarValue>,
    rule: Nonterminal.Rule<string>,
    { rules, at }: Routes.Visit
  ): readonly Route<F>[] {
    const target = this.#targets.find(member => member.rule() === rule);

    if (target) return [Route.to(this.#found(target, at))];

    return rules.has(rule)
      ? []
      : this.#visit(element, new Set(rules).add(rule)).map(route =>
          route.after(Move.rule(rule))
        );
  }

  reference(
    target: () => Expression<UnicodeScalarValue>,
    { rules }: Routes.Visit
  ): readonly Route<F>[] {
    return this.#visit(target(), rules);
  }

  #visit(
    expression: Expression<UnicodeScalarValue>,
    rules: Routes.Rules
  ): readonly Route<F>[] {
    return expression.accept(this, { rules, at: expression });
  }
}
