import { FallibleMorphism, Morphism, Optional } from '@fundamentry/category';
import {
  Absent,
  Failure,
  Option,
  Present,
  type Result,
  Success,
} from '@fundamentry/coproduct';

import { type Mismatch } from '#project/mismatch';
import { type Node, type Nonterminal } from '#project/tree';

import { Displacement } from './Displacement.js';
import { Kept } from './Kept.js';
import { type Route } from './Route.js';
import { type Slots } from './Slots.js';
import { type Steps } from './Steps.js';
import { Unbuilt } from './Unbuilt.js';

export class Junction<R extends Route.Target> {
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
      update: Morphism<Node, Node>,
      creating: Slots
    ) =>
      route
        .optic(creating)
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
              this.fitting(node, route => create(node, route, update, slots))
            )
            .orElse(() =>
              this.switching(node, slots, (route, switched) =>
                create(node, route, update, switched)
              )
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
            onSuccess: value =>
              new Present(value)
                .filter(admitted => route.admits(admitted))
                .map(admitted => visit(route, admitted)),
            onFailure: () => new Absent(),
          })
        ),
      new Absent()
    );
  }

  fitting<T>(node: Node, visit: (route: Route<R>) => T): Option<T> {
    return Option.from(this.#routes.find(route => route.fits(node))).map(visit);
  }

  switching(
    node: Node,
    slots: Slots,
    create: (route: Route<R>, switched: Slots) => Node
  ): Option<Node> {
    const attempt = (
      route: Route<R>,
      kept: Kept
    ): Result<Node, Mismatch | Displacement> => {
      try {
        const created = create(route, slots.presetting(kept.presets()));

        return kept.lost(created).match<Result<Node, Mismatch | Displacement>>({
          onPresent: displacement => new Failure(displacement),
          onAbsent: () => new Success(created),
        });
      } catch (error) {
        if (error instanceof Unbuilt) return new Failure(error.mismatch());

        throw error;
      }
    };

    return slots.kept().flatMap(parts => {
      const [first, ...others] = this.#routes.flatMap(route =>
        route
          .switching(node)
          .map(holder => [() => attempt(route, new Kept(parts, holder))])
          .getOr([])
      );

      return Option.from(first).map(firstAttempt =>
        others
          .reduce(
            (result, next) =>
              result.orElse(reason =>
                next().mapError(other =>
                  other instanceof Displacement &&
                  !(reason instanceof Displacement)
                    ? other
                    : reason
                )
              ),
            firstAttempt()
          )
          .match({
            onSuccess: created => created,
            onFailure: reason => slots.unbuilt(node, reason),
          })
      );
    });
  }

  removing(node: Node, slots: Slots): Result<Node, Option<Displacement>> {
    const nothing = new Failure<Option<Displacement>>(new Absent());

    return slots.kept().match<Result<Node, Option<Displacement>>>({
      onAbsent: () => nothing,
      onPresent: parts => {
        const kept = new Kept(parts, node);
        const switched = slots.presetting(kept.presets());

        const built = (bypass: Steps.Step): Option<Node> => {
          try {
            return new Present(
              bypass.modify(Morphism.of(value => value)).apply(node)
            );
          } catch (error) {
            if (error instanceof Unbuilt) return new Absent();

            throw error;
          }
        };

        const removed = (created: Node): Result<Node, Option<Displacement>> =>
          kept.lost(created).match<Result<Node, Option<Displacement>>>({
            onPresent: displacement => new Failure(new Present(displacement)),
            onAbsent: () =>
              this.along(created, () => created).present()
                ? nothing
                : new Success(created),
          });

        const attempt = (bypass: Steps.Step) =>
          built(bypass).match({
            onPresent: removed,
            onAbsent: () => nothing,
          });

        return this.along(node, taken => taken)
          .map((taken: Route<R>) =>
            taken
              .bypasses(switched)
              .reduce<Result<Node, Option<Displacement>>>(
                (result, bypass) =>
                  result.orElse(blame =>
                    attempt(bypass).mapError(next => blame.orElse(() => next))
                  ),
                nothing
              )
          )
          .getOr(nothing);
      },
    });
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

  or(other: Junction<R>): Junction<R> {
    return new Junction([...this.#routes, ...other.#routes]);
  }

  andThen<S extends Route.Target>(
    next: (target: R) => Junction<S>
  ): Junction<S> {
    return new Junction(
      this.#routes.flatMap((taken: Route<R>) =>
        next(taken.target()).#routes.map(route => taken.andThen(route))
      )
    );
  }
}
