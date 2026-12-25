import { Morphism, Optional, Prism } from '@fundamentry/category';
import {
  Failure,
  type Option as Maybe,
  type Result,
  Success,
} from '@fundamentry/coproduct';
import { RangeSet } from '@fundamentry/range';
import { type UnicodeScalarValue } from '@fundamentry/scalar';

import { type Mismatch } from '#project/mismatch';
import {
  type Choice,
  type Focus,
  type Node,
  type Nonterminal,
  type Option,
  type Sequence,
} from '#project/tree';

import { type Codec } from './Codec.js';
import { type Defaults, preset } from './Defaults.js';
import { type Displacement } from './Displacement.js';
import { Entries, entry, narrow } from './Entries.js';
import { Found } from './Found.js';
import { type Insertion, insert, insertion } from './Insertion.js';
import { Junction } from './Junction.js';
import { Misfit } from './Misfit.js';
import { type Move } from './Move.js';
import { Route } from './Route.js';
import { gaps, occurrences, route, type Routing, union } from './Routing.js';
import { type Slots } from './Slots.js';
import { Steps } from './Steps.js';
import { write, Writer } from './Writer.js';

export const members: unique symbol = Symbol('members');

export namespace Union {
  export interface Member extends Routing.Target, Routing {
    characters(): RangeSet<UnicodeScalarValue>;

    [preset](text: string): Defaults.Presets;

    parse(input: string): Result<Node, Mismatch>;

    [entry](way: Entries.Way): readonly [Move, Codec<Node>];

    [insertion](index: number): Insertion;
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

  elements<Name extends string, Elements extends Node>(
    this: Union<Nonterminal<Name, Elements>>
  ): Union<Elements> {
    return this.#entering(Entries.part(0));
  }

  at<T extends readonly Node[], const I extends Node.Index<T>>(
    this: Union<Sequence<T>>,
    index: I
  ): Union<T[I]> {
    return this.#entering(Entries.part(index));
  }

  alternative<T extends readonly Node[], const I extends Node.Index<T>>(
    this: Union<Choice<T>>,
    index: I
  ): Union<T[I]> {
    return this.#entering(Entries.part(index));
  }

  value<T extends Node>(this: Union<Option<T>>): Union<T> {
    return this.#entering(Entries.part(0));
  }

  required<T extends Nonterminal.Rule<string>>(
    targets: readonly T[],
    routes: Junction.Occurring<T>
  ): Union<A> {
    return new Union(this.#junction.required(targets, routes), this.#witness);
  }

  removing(node: Node, slots: Slots): Result<Node, Maybe<Displacement>> {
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
    const shared = { text };

    return new Map(
      this.#junction
        .targets()
        .flatMap(member =>
          [...member[preset](text).keys()].map(key => [key, shared] as const)
        )
    );
  }

  [narrow](way: Entries.Way): Entries.Narrowed<Union<Node>> {
    return { step: () => Optional.id(), grammar: this.#entering(way) };
  }

  [insert]<T extends Node>(
    place: Focus<T, Node>,
    index: number,
    slots: Slots
  ): Writer.Place<T, Insertion.Site> {
    this.#junction.targets().forEach(member => member[insertion](index));

    return {
      modify: update =>
        place.modify(holder => this.#inserted(holder, index, slots, update)),
    };
  }

  #inserted(
    node: Node,
    index: number,
    slots: Slots,
    update: (site: Insertion.Site) => Insertion.Site
  ): Node {
    return this.#junction
      .along(node, taken =>
        taken
          .path()
          .optic(slots)
          .andThen(Steps.repetition())
          .modify(
            Morphism.of(
              list =>
                update({
                  list,
                  insertion: taken.target()[insertion](index),
                }).list
            )
          )
          .apply(node)
      )
      .orElse(() =>
        this.#junction.opening(node).map(([entrance, rest]) =>
          entrance
            .optic(slots)
            .modify(
              Morphism.of(inner =>
                new Union(rest, this.#witness).#inserted(
                  inner,
                  index,
                  slots,
                  update
                )
              )
            )
            .apply(node)
        )
      )
      .orElse(() =>
        this.#junction.switching(
          node,
          slots,
          (taken, switched) =>
            new Success(
              taken
                .path()
                .optic(switched)
                .andThen(Steps.repetition())
                .modify(
                  Morphism.of(
                    list =>
                      update({
                        list,
                        insertion: taken.target()[insertion](index),
                      }).list
                  )
                )
                .apply(node)
            )
        )
      )
      .getOr(node);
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
          this.#junction.opening(node).map(([entrance, rest]) =>
            new Union(rest, this.#witness)[write](
              {
                modify: rewrite =>
                  entrance
                    .optic(slots)
                    .modify(Morphism.of(rewrite))
                    .apply(node),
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

  #entering<Part extends Node>(way: Entries.Way): Union<Part> {
    const junction = this.#junction.andThen(member => {
      const [move, part] = member[entry](way);

      return new Junction<Union.Member>([
        Route.to(new Found(member, part)).after(move),
      ]);
    });

    return new Union(
      junction,
      Prism.fromPredicate(
        (node: Node): node is Part =>
          junction.targets().some(target => target.is(node)),
        String
      )
    );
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
