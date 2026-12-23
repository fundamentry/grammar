import { Optional } from '@fundamentry/category';
import {
  Absent,
  Option,
  Present,
  type Result,
  Success,
} from '@fundamentry/coproduct';

import { Data } from '#project/data';
import { type Node } from '#project/tree';

import { type Move } from './Move.js';
import { type Slots } from './Slots.js';
import { type Steps } from './Steps.js';

export class Path extends Data {
  static readonly empty = new Path([]);

  readonly #moves: readonly Move[];

  private constructor(moves: readonly Move[]) {
    super();

    this.#moves = moves;
  }

  after(move: Move): Path {
    return new Path([move, ...this.#moves]);
  }

  andThen(next: Path): Path {
    return new Path([...this.#moves, ...next.#moves]);
  }

  opening(node: Node): Option<readonly [Path, Path]> {
    const opening = (current: Node, index: number): Option<number> =>
      Option.from(this.#moves[index]).flatMap(move =>
        move.preview(current).match<Option<number>>({
          onSuccess: next => opening(next, index + 1),
          onFailure: () =>
            move.blocks(current) ? new Absent() : new Present(index + 1),
        })
      );

    return opening(node, 0).map(at => [
      new Path(this.#moves.slice(0, at)),
      new Path(this.#moves.slice(at)),
    ]);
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
    const before = new Path(this.#moves.slice(0, index)).optic(slots);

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

  excludes(other: Path): boolean {
    return this.#moves.some(
      (move, index) =>
        move.excludes(other.#moves[index]) && this.#shares(other, index)
    );
  }

  alternates(other: Path): boolean {
    const last = this.#moves.length - 1;

    return (
      other.#moves.length === this.#moves.length &&
      this.#shares(other, last) &&
      Boolean(this.#moves.at(-1)?.excludes(other.#moves.at(-1)))
    );
  }

  override equals(other: unknown): boolean {
    return other instanceof Path && this.toString() === other.toString();
  }

  override toString(): string {
    return this.#moves.map(move => `/${String(move)}`).join('');
  }

  #through(step: (move: Move) => Steps.Step): Steps.Step {
    return this.#moves.reduce<Steps.Step>(
      (optic, move) => optic.andThen(step(move)),
      Optional.id<Node>()
    );
  }

  #shares(other: Path, length: number): boolean {
    return this.#moves
      .slice(0, length)
      .every((move, index) => move.equals(other.#moves[index]));
  }
}
