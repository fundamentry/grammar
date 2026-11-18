import { FallibleMorphism, Morphism, Optional } from '@fundamentry/category';
import { Absent, Option, Present } from '@fundamentry/coproduct';

import { type Node, type Nonterminal } from '#project/tree';

import { type Route } from './Route.js';
import { type Slots } from './Slots.js';
import { type Steps } from './Steps.js';

export class Junction<R extends Nonterminal.Rule<string>> {
  static readonly #alternatives = new Intl.ListFormat('en', {
    type: 'disjunction',
  });

  readonly #routes: readonly Route<R>[];

  constructor(routes: readonly Route<R>[]) {
    this.#routes = routes;
  }

  optic(slots: Slots): Steps.Step {
    const admitted = (routes: readonly Route<R>[], value: Node) => {
      const [taken] = routes;
      const form = routes.find(route => route.admits(value));

      if (!form)
        throw new RangeError(
          `'${String(value)}' cannot take the place of ${String(taken)}`
        );

      return form;
    };

    const replace = (node: Node, taken: Route<R>, value: Node) =>
      admitted([taken, ...this.alternates(taken)], value)
        .choose(slots)
        .set(node, value);

    const create = (
      node: Node,
      route: Route<R>,
      update: Morphism<Node, Node>
    ) =>
      route
        .optic(slots)
        .modify(
          Morphism.of(value => {
            const created = update.apply(value);

            admitted([route], created);

            return created;
          })
        )
        .apply(node);

    return Optional.of(
      FallibleMorphism.of(node =>
        this.along(node, (_, value) => value).orFail(undefined)
      ),
      Morphism.of(update =>
        Morphism.of(node =>
          this.along(node, (taken, value) =>
            replace(node, taken, update.apply(value))
          )
            .orElse(() =>
              this.fitting(node, route => create(node, route, update))
            )
            .getOr(node)
        )
      )
    );
  }

  along<T>(node: Node, visit: (taken: Route<R>, value: Node) => T): Option<T> {
    return this.#routes.reduce<Option<T>>(
      (found, route) =>
        found.orElse(() =>
          route.preview(node).match<Option<T>>({
            onSuccess: value => new Present(visit(route, value)),
            onFailure: () => new Absent(),
          })
        ),
      new Absent()
    );
  }

  fitting<T>(node: Node, visit: (route: Route<R>) => T): Option<T> {
    return Option.from(this.#routes.find(route => route.fits(node))).map(visit);
  }

  alternates(taken: Route<R>): readonly Route<R>[] {
    return this.#routes.filter(route => taken.alternates(route));
  }

  required(targets: readonly Nonterminal.Rule<string>[]): this {
    if (this.#routes.length > 0) return this;

    throw new RangeError(
      `0 routes lead to ${Junction.#alternatives.format(
        targets.map(target => target.name())
      )}`
    );
  }

  targets(): readonly R[] {
    return [...new Set(this.#routes.map(route => route.target()))];
  }

  andThen<S extends Nonterminal.Rule<string>>(
    next: (target: R) => Junction<S>
  ): Junction<S> {
    return new Junction(
      this.#routes.flatMap((taken: Route<R>) =>
        next(taken.target()).#routes.map(route => taken.andThen(route))
      )
    );
  }
}
