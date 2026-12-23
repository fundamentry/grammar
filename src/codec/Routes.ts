import { type UnicodeScalarValue } from '@fundamentry/scalar';

import { type Expression } from '#project/expression';
import { type Nonterminal } from '#project/tree';

import { type Entries } from './Entries.js';
import { Route } from './Route.js';

export namespace Routes {
  export interface Target extends Route.Target {
    rule(): Nonterminal.Rule<string>;
  }

  export type Rules = ReadonlySet<Nonterminal.Rule<string>>;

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

  readonly #entries: Entries;

  readonly #found: Routes.Finding<R, F>;

  constructor(
    targets: readonly R[],
    entries: Entries,
    found: Routes.Finding<R, F>
  ) {
    this.#targets = targets;
    this.#entries = entries;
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

  concatenation(_: unknown, visit: Routes.Visit): readonly Route<F>[] {
    return this.#inward(visit);
  }

  alternation(_: unknown, visit: Routes.Visit): readonly Route<F>[] {
    return this.#inward(visit);
  }

  optional(_: unknown, visit: Routes.Visit): readonly Route<F>[] {
    return this.#inward(visit);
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
    _: unknown,
    rule: Nonterminal.Rule<string>,
    { rules, at }: Routes.Visit
  ): readonly Route<F>[] {
    const target = this.#targets.find(member => member.rule() === rule);

    if (target) return [Route.to(this.#found(target, at))];

    return rules.has(rule)
      ? []
      : this.#inward({ rules: new Set(rules).add(rule), at });
  }

  reference(
    target: () => Expression<UnicodeScalarValue>,
    { rules }: Routes.Visit
  ): readonly Route<F>[] {
    return this.#visit(target(), rules);
  }

  #inward({ rules, at }: Routes.Visit): readonly Route<F>[] {
    return this.#entries
      .from(at)
      .flatMap(([move, part]) =>
        this.#visit(part, rules).map(route => route.after(move))
      );
  }

  #visit(
    expression: Expression<UnicodeScalarValue>,
    rules: Routes.Rules
  ): readonly Route<F>[] {
    return expression.accept(this, { rules, at: expression });
  }
}
