import { FallibleMorphism, Morphism, Optional } from '@fundamentry/category';
import {
  Absent,
  Failure,
  Option,
  Present,
  type Result,
  Success,
} from '@fundamentry/coproduct';

import { Mismatch } from '#project/mismatch';
import { type Node, type Nonterminal } from '#project/tree';

import { Displacement } from './Displacement.js';
import { Insertion } from './Insertion.js';
import { Kept } from './Kept.js';
import { Path } from './Path.js';
import { type Route } from './Route.js';
import { occurrences } from './Routing.js';
import { type Slots } from './Slots.js';
import { type Steps } from './Steps.js';
import { Unbuilt } from './Unbuilt.js';

export namespace Junction {
  export type Reason = Unbuilt | Mismatch | Displacement;

  export type Attempt = Result<Node, Reason>;

  export interface Occurring<T> {
    [occurrences](target: T): readonly unknown[];
  }
}

export class Junction<R extends Route.Target> {
  static readonly #stages = [Unbuilt, Mismatch, Displacement];

  static readonly #alternatives = new Intl.ListFormat('en', {
    type: 'disjunction',
  });

  readonly #routes: readonly Route<R>[];

  readonly #at: Path;

  constructor(routes: readonly Route<R>[], at = Path.empty) {
    this.#routes = routes;
    this.#at = at;
  }

  optic(slots: Slots): Steps.Step {
    const admitted = (routes: readonly Route<R>[], value: Node) => {
      const [taken] = routes;
      const form = routes.find(route => route.admits(value));

      if (!form)
        throw new RangeError(
          `'${String(value)}' cannot take the place of ${String(this.#at)}${String(taken)}`
        );

      return form;
    };

    const replace = (node: Node, taken: Route<R>, value: Node) =>
      admitted([taken, ...this.alternates(taken)], value)
        .path()
        .choose(slots)
        .set(node, value);

    const create = (
      node: Node,
      route: Route<R>,
      update: Morphism<Node, Node>,
      creating: Slots
    ) =>
      route
        .path()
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
              this.opening(node).map(([entry, rest]) =>
                entry
                  .optic(slots)
                  .andThen(rest.optic(slots))
                  .modify(update)
                  .apply(node)
              )
            )
            .orElse(() =>
              this.switching(
                node,
                slots,
                (route, switched) =>
                  new Success(create(node, route, update, switched))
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
          route
            .path()
            .preview(node)
            .match<Option<T>>({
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

  opening(node: Node): Option<readonly [Path, Junction<R>]> {
    const openings = this.#routes.flatMap(route =>
      route
        .opening(node)
        .map(opening => [opening])
        .getOr([])
    );

    return Option.from(openings[0]).map(([entry]) => [
      entry,
      new Junction(
        openings.filter(([path]) => path.equals(entry)).map(([, rest]) => rest),
        this.#at.andThen(entry)
      ),
    ]);
  }

  switching(
    node: Node,
    slots: Slots,
    create: (route: Route<R>, switched: Slots) => Result<Node, Mismatch>
  ): Option<Node> {
    const attempt = (route: Route<R>, kept: Kept): Junction.Attempt => {
      try {
        return create(route, slots.presetting(kept.presets()))
          .flatMap(created =>
            kept.lost(created).match<Junction.Attempt>({
              onPresent: displacement => new Failure(displacement),
              onAbsent: () => new Success(created),
            })
          )
          .flatMap(created =>
            route
              .path()
              .preview(created)
              .map(place => slots.admits(node, created, place))
              .getOr(true)
              ? new Success(created)
              : new Failure(Insertion.missing(route.target().name()))
          );
      } catch (error) {
        if (error instanceof Unbuilt) return new Failure(error);

        throw error;
      }
    };

    const stage = (reason: Junction.Reason) =>
      Junction.#stages.findIndex(kind => reason instanceof kind);

    const preferred = (
      best: Junction.Attempt,
      next: Junction.Attempt
    ): Junction.Attempt =>
      best.match({
        onSuccess: created =>
          next.match({
            onSuccess: other =>
              String(other).length < String(created).length ? next : best,
            onFailure: () => best,
          }),
        onFailure: reason =>
          next.match({
            onSuccess: () => next,
            onFailure: other => (stage(other) > stage(reason) ? next : best),
          }),
      });

    return slots.kept().flatMap(parts => {
      const [first, ...others] = this.#routes.flatMap(route =>
        route
          .path()
          .switching(node)
          .map(holder => [attempt(route, new Kept(parts, holder))])
          .getOr([])
      );

      return Option.from(first).map(firstAttempt =>
        others.reduce(preferred, firstAttempt).match({
          onSuccess: created => created,
          onFailure: reason =>
            slots.unbuilt(
              node,
              reason instanceof Unbuilt ? reason.mismatch() : reason
            ),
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
              .path()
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
    return this.#routes.filter(route => taken.path().alternates(route.path()));
  }

  required<T extends Nonterminal.Rule<string>>(
    targets: readonly T[],
    routes: Junction.Occurring<T>
  ): this {
    if (this.#routes.length > 0) return this;

    const names = Junction.#alternatives.format(
      targets.map(target => target.name())
    );
    const repeated = targets.some(
      target => routes[occurrences](target).length > 0
    );

    throw new RangeError(
      repeated
        ? `0 routes lead to ${names}, found only where repeated; select with within instead`
        : `0 routes lead to ${names}`
    );
  }

  targets(): readonly R[] {
    return [...new Set(this.#routes.map(route => route.target()))];
  }

  or(other: Junction<R>): Junction<R> {
    return new Junction([...this.#routes, ...other.#routes], this.#at);
  }

  andThen<S extends Route.Target>(
    next: (target: R) => Junction<S>
  ): Junction<S> {
    return new Junction(
      this.#routes.flatMap((taken: Route<R>) =>
        next(taken.target()).#routes.map(route => taken.andThen(route))
      ),
      this.#at
    );
  }
}
