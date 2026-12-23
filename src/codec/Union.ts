import { Morphism, type Optional, type Prism } from '@fundamentry/category';
import {
  Failure,
  type Option,
  type Result,
  Success,
} from '@fundamentry/coproduct';
import { RangeSet } from '@fundamentry/range';
import { type UnicodeScalarValue } from '@fundamentry/scalar';

import { type Mismatch } from '#project/mismatch';
import { type Node, type Nonterminal } from '#project/tree';

import { type Defaults, preset } from './Defaults.js';
import { type Displacement } from './Displacement.js';
import { type Found } from './Found.js';
import { Junction } from './Junction.js';
import { Misfit } from './Misfit.js';
import { Route } from './Route.js';
import { gaps, occurrences, route, type Routing, union } from './Routing.js';
import { type Slots } from './Slots.js';
import { write, Writer } from './Writer.js';

export const members: unique symbol = Symbol('members');

export namespace Union {
  export interface Member extends Routing.Target, Routing {
    characters(): RangeSet<UnicodeScalarValue>;

    [preset](text: string): Defaults.Presets;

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

  static of<A extends Node>(targets: Union.Targets<A>): Union<A> {
    return new Union(
      new Junction(targets[members]().map(member => Route.to(member))),
      targets.optic()
    );
  }

  optic(slots: Slots): Optional<Node, A, unknown> {
    return this.#junction.optic(slots).andThen(this.#witness);
  }

  or(other: Union<A>): Union<A> {
    return new Union(this.#junction.or(other.#junction), this.#witness);
  }

  required<T extends Nonterminal.Rule<string>>(
    targets: readonly T[],
    routes: Junction.Occurring<T>
  ): Union<A> {
    return new Union(this.#junction.required(targets, routes), this.#witness);
  }

  removing(node: Node, slots: Slots): Result<Node, Option<Displacement>> {
    return this.#junction.removing(node, slots);
  }

  characters(): RangeSet<UnicodeScalarValue> {
    return this.#junction
      .targets()
      .reduce(
        (united, member) => united.union(member.characters()),
        RangeSet.empty<UnicodeScalarValue>()
      );
  }

  [preset](text: string): Defaults.Presets {
    return new Map(
      this.#junction.targets().flatMap(member => [...member[preset](text)])
    );
  }

  [route](target: Routing.Target): Junction<Found> {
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

  [occurrences](target: Routing.Target): readonly Found[] {
    return this.#junction
      .targets()
      .flatMap(member => member[occurrences](target));
  }

  [write]<T extends Node>(
    place: Writer.Place<T>,
    update: (text: string) => string,
    slots: Slots
  ): Misfit.Written<T> {
    return new Writer<Node, Mismatch | Misfit>(node =>
      this.#junction
        .along(node, (taken, value) =>
          this.#put(node, taken, update(String(value)), slots)
        )
        .orElse(() =>
          this.#junction.opening(node).map(([entry, rest]) =>
            new Union(rest, this.#witness)[write](
              {
                modify: rewrite =>
                  entry.optic(slots).modify(Morphism.of(rewrite)).apply(node),
              },
              update,
              slots
            )
          )
        )
        .orElse(() =>
          this.#junction
            .switching(node, slots, (way, switched) =>
              new Writer(value =>
                way.target().parse(update(String(value)))
              ).rewrite(Union.#place(node, way, switched))
            )
            .map<Misfit.Written<Node>>(switched => new Success(switched))
        )
        .getOr(new Success(node))
    ).write(place);
  }

  #put(
    node: Node,
    taken: Route<Union.Member>,
    text: string,
    slots: Slots
  ): Misfit.Written<Node> {
    return this.#junction
      .alternates(taken)
      .reduce<Misfit.Written<Node>>(
        (result, alternate) =>
          result.orElse(refusal =>
            this.#take(node, alternate, text, slots).orElse(
              () => new Failure(refusal)
            )
          ),
        this.#take(node, taken, text, slots)
      );
  }

  #parsed(way: Route<Union.Member>, text: string): Misfit.Written<Node> {
    return way
      .target()
      .parse(text)
      .orElse(mismatch =>
        Misfit.among(this.#junction.targets(), text, mismatch)
      );
  }

  #take(
    node: Node,
    way: Route<Union.Member>,
    text: string,
    slots: Slots
  ): Misfit.Written<Node> {
    return this.#parsed(way, text).map(parsed =>
      way.path().choose(slots).set(node, parsed)
    );
  }

  static #place(
    node: Node,
    way: Route<Union.Member>,
    slots: Slots
  ): Writer.Place<Node> {
    return {
      modify: rewrite =>
        way.path().optic(slots).modify(Morphism.of(rewrite)).apply(node),
    };
  }
}
