import { Morphism, type Optional, type Prism } from '@fundamentry/category';
import { Failure, type Result, Success } from '@fundamentry/coproduct';

import { type Mismatch } from '#project/mismatch';
import { type Focus, type Node, type Nonterminal } from '#project/tree';

import { Junction } from './Junction.js';
import { Route } from './Route.js';
import { type Slots } from './Slots.js';
import { write, Writer } from './Writer.js';

export const members: unique symbol = Symbol('members');

export const route: unique symbol = Symbol('route');

export const union: unique symbol = Symbol('union');

export const gaps: unique symbol = Symbol('gaps');

export namespace Union {
  export interface Routes {
    [route](
      target: Nonterminal.Rule<string>
    ): Junction<Nonterminal.Rule<string>>;

    [gaps](targets: Pick<Targets<Node>, typeof members>): readonly string[];

    [union]<A extends Node>(targets: Targets<A>): Union<A>;
  }

  export interface Member extends Nonterminal.Rule<string>, Routes {
    is(node: Node): boolean;

    parse(input: string): Result<Node, Mismatch>;
  }

  export interface Targets<A extends Node> {
    [members](): readonly Member[];

    optic(): Prism<Node, A, unknown>;
  }
}

export class Union<A extends Node> {
  readonly #junction: Junction<Union.Member>;

  readonly #witness: Prism<Node, A, unknown>;

  constructor(
    junction: Junction<Union.Member>,
    witness: Prism<Node, A, unknown>
  ) {
    this.#junction = junction;
    this.#witness = witness;
  }

  static here<A extends Node>(targets: Union.Targets<A>): Union<A> {
    return new Union(
      new Junction(targets[members]().map(member => Route.to(member))),
      targets.optic()
    );
  }

  optic(slots: Slots): Optional<Node, A, unknown> {
    return this.#junction.optic(slots).andThen(this.#witness);
  }

  required(targets: readonly Nonterminal.Rule<string>[]): Union<A> {
    return new Union(this.#junction.required(targets), this.#witness);
  }

  [route](
    target: Nonterminal.Rule<string>
  ): Junction<Nonterminal.Rule<string>> {
    return this.#junction.andThen(member => member[route](target));
  }

  [gaps](
    targets: Pick<Union.Targets<Node>, typeof members>
  ): readonly string[] {
    return this.#junction.targets().flatMap(member => member[gaps](targets));
  }

  [union]<B extends Node>(targets: Union.Targets<B>): Union<B> {
    return new Union(
      this.#junction.andThen(member => member[union](targets).#junction),
      targets.optic()
    );
  }

  [write]<T extends Node>(
    place: Focus<T, Node>,
    update: (text: string) => string,
    slots: Slots
  ): Result<T, Mismatch> {
    return new Writer(node =>
      this.#junction
        .along(node, (taken, value) =>
          this.#put(node, taken, update(String(value)), slots)
        )
        .orElse(() =>
          this.#junction.fitting(node, way =>
            Union.#create(node, way, update, slots)
          )
        )
        .getOr(new Success(node))
    ).write(place);
  }

  #put(
    node: Node,
    taken: Route<Union.Member>,
    text: string,
    slots: Slots
  ): Result<Node, Mismatch> {
    return this.#junction
      .alternates(taken)
      .reduce(
        (result, alternate) =>
          result.orElse(mismatch =>
            Union.#take(node, alternate, text, slots).orElse(
              () => new Failure(mismatch)
            )
          ),
        Union.#take(node, taken, text, slots)
      );
  }

  static #create(
    node: Node,
    way: Route<Union.Member>,
    update: (text: string) => string,
    slots: Slots
  ): Result<Node, Mismatch> {
    return new Writer(value => way.target().parse(update(String(value)))).write(
      {
        modify: rewrite =>
          way.optic(slots).modify(Morphism.of(rewrite)).apply(node),
      }
    );
  }

  static #take(
    node: Node,
    way: Route<Union.Member>,
    text: string,
    slots: Slots
  ): Result<Node, Mismatch> {
    return way
      .target()
      .parse(text)
      .map(parsed => way.choose(slots).set(node, parsed));
  }
}
