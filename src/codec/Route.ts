import { type Option } from '@fundamentry/coproduct';

import { Data } from '#project/data';
import { type Node, type Nonterminal } from '#project/tree';

import { type Move } from './Move.js';
import { Path } from './Path.js';

export namespace Route {
  export interface Target extends Nonterminal.Rule<string> {
    is(node: Node): boolean;
  }
}

export class Route<R extends Route.Target = Route.Target> extends Data {
  readonly #path: Path;

  readonly #target: R;

  private constructor(path: Path, target: R) {
    super();

    this.#path = path;
    this.#target = target;
  }

  static to<R extends Route.Target>(target: R): Route<R> {
    return new Route(Path.empty, target);
  }

  after(move: Move): Route<R> {
    return new Route(this.#path.after(move), this.#target);
  }

  andThen<S extends Route.Target>(next: Route<S>): Route<S> {
    return new Route(this.#path.andThen(next.#path), next.#target);
  }

  opening(node: Node): Option<readonly [Path, Route<R>]> {
    return this.#path
      .opening(node)
      .map(([entry, rest]) => [entry, new Route(rest, this.#target)]);
  }

  path(): Path {
    return this.#path;
  }

  target(): R {
    return this.#target;
  }

  admits(node: Node): boolean {
    return this.#target.is(node);
  }

  override equals(other: unknown): boolean {
    return (
      other instanceof Route &&
      this.#target === other.#target &&
      this.#path.equals(other.#path)
    );
  }

  override toString(): string {
    return `${String(this.#path)}/${this.#target.name()}`;
  }
}
