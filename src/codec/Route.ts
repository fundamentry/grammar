import { Optional } from '@fundamentry/category';
import {
  Absent,
  Option,
  Present,
  type Result,
  Success,
} from '@fundamentry/coproduct';

import { Data } from '#project/data';
import { type Node, type Nonterminal } from '#project/tree';

import { type Move } from './Move.js';
import { type Slots } from './Slots.js';
import { type Steps } from './Steps.js';

export namespace Route {
  export interface Target extends Nonterminal.Rule<string> {
    is(node: Node): boolean;
  }
}

export class Route<R extends Route.Target = Route.Target> extends Data {
  readonly #moves: readonly Move[];

  readonly #target: R;

  private constructor(moves: readonly Move[], target: R) {
    super();

    this.#moves = moves;
    this.#target = target;
  }

  static to<R extends Route.Target>(target: R): Route<R> {
    return new Route([], target);
  }

  after(move: Move): Route<R> {
    return new Route([move, ...this.#moves], this.#target);
  }

  andThen<S extends Route.Target>(next: Route<S>): Route<S> {
    return new Route([...this.#moves, ...next.#moves], next.#target);
  }

  target(): R {
    return this.#target;
  }

  admits(node: Node): boolean {
    return this.#target.is(node);
  }

  fits(node: Node): boolean {
    const fits = (current: Node, [move, ...rest]: readonly Move[]): boolean =>
      !move ||
      move.preview(current).match({
        onSuccess: next => fits(next, rest),
        onFailure: () => !move.blocks(current),
      });

    return fits(node, this.#moves);
  }

  switching(node: Node): Option<Node> {
    const switching = (
      current: Node,
      [move, ...rest]: readonly Move[]
    ): Option<Node> =>
      Option.from(move).flatMap(next =>
        next.preview(current).match({
          onSuccess: value => switching(value, rest),
          onFailure: () =>
            next.switches(current) ? new Present(current) : new Absent(),
        })
      );

    return switching(node, this.#moves);
  }

  optic(slots: Slots): Steps.Step {
    return this.#through(move => move.step(slots));
  }

  bypasses(slots: Slots): readonly Steps.Step[] {
    const index = this.#moves.findLastIndex(
      move => move.bypasses(slots).length > 0
    );
    const before = new Route(this.#moves.slice(0, index), this.#target).optic(
      slots
    );

    return Option.from(this.#moves[index])
      .map(move => move.bypasses(slots).map(bypass => before.andThen(bypass)))
      .getOr([]);
  }

  preview(node: Node): Result<Node, unknown> {
    return this.#moves.reduce<Result<Node, unknown>>(
      (result, move) => result.flatMap(current => move.preview(current)),
      new Success(node)
    );
  }

  choose(slots: Slots): Steps.Step {
    return this.#through(move => move.choose(slots));
  }

  excludes(other: Route<R>): boolean {
    return this.#moves.some(
      (move, index) =>
        move.excludes(other.#moves[index]) && this.#shares(other, index)
    );
  }

  alternates(other: Route<R>): boolean {
    const last = this.#moves.length - 1;

    return (
      other.#moves.length === this.#moves.length &&
      this.#shares(other, last) &&
      Boolean(this.#moves.at(-1)?.excludes(other.#moves.at(-1)))
    );
  }

  override equals(other: unknown): boolean {
    return (
      other instanceof Route &&
      this.#target === other.#target &&
      this.toString() === other.toString()
    );
  }

  override toString(): string {
    return `/${[...this.#moves, this.#target.name()].join('/')}`;
  }

  #through(step: (move: Move) => Steps.Step): Steps.Step {
    return this.#moves.reduce<Steps.Step>(
      (optic, move) => optic.andThen(step(move)),
      Optional.id<Node>()
    );
  }

  #shares(other: Route<R>, length: number): boolean {
    return this.#moves
      .slice(0, length)
      .every((move, index) => move.equals(other.#moves[index]));
  }
}
