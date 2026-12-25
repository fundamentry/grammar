import {
  FallibleMorphism,
  Morphism,
  Optional,
  Prism,
} from '@fundamentry/category';
import { type RangeSet } from '@fundamentry/range';
import { type UnicodeScalarValue } from '@fundamentry/scalar';

import { type Focus, type Node } from '#project/tree';

import { type Codec } from './Codec.js';
import { type Defaults, preset } from './Defaults.js';
import { type Entries, entry, narrow } from './Entries.js';
import { type Found } from './Found.js';
import { type Insertion, insert, insertion } from './Insertion.js';
import { type Junction } from './Junction.js';
import { gaps, occurrences, route, type Routing, union } from './Routing.js';
import { Steps } from './Steps.js';
import { type members, type Union } from './Union.js';
import { write, Writer } from './Writer.js';

export class Items<A extends Node> implements Routing {
  readonly #head: Codec<A>;

  readonly #element: Codec<A>;

  constructor(head: Codec<A>, element: Codec<A>) {
    this.#head = head;
    this.#element = element;
  }

  is(node: Node): node is A {
    return this.#head.is(node) || this.#element.is(node);
  }

  optic(): Prism<Node, A, undefined> {
    return Prism.fromPredicate(
      node => this.is(node),
      () => undefined
    );
  }

  characters(): RangeSet<UnicodeScalarValue> {
    return this.#head.characters().union(this.#element.characters());
  }

  [preset](text: string): Defaults.Presets {
    const shared = { text };

    return new Map(
      [this.#head, this.#element].flatMap(codec =>
        [...codec[preset](text).keys()].map(key => [key, shared] as const)
      )
    );
  }

  [narrow](way: Entries.Way): Entries.Narrowed<Items<Node>> {
    const [headMove, head] = this.#head[entry](way);
    const [elementMove, element] = this.#element[entry](way);

    const move = (node: Node) => (this.#head.is(node) ? headMove : elementMove);

    return {
      step: slots =>
        Optional.of(
          FallibleMorphism.of(node => move(node).step(slots).preview(node)),
          Morphism.of(update =>
            Morphism.of(node =>
              move(node).step(slots).modify(update).apply(node)
            )
          )
        ),
      grammar: new Items(head, element),
    };
  }

  [insert]<T extends Node>(
    place: Focus<T, Node>,
    index: number
  ): Writer.Place<T, Insertion.Site> {
    const lists = place.focus(Steps.repetition());
    const head = this.#head[insertion](index);
    const element = this.#element[insertion](index);
    const site = (list: Node) => (this.#head.is(list) ? head : element);

    return {
      modify: update =>
        lists.modify(list => update({ list, insertion: site(list) }).list),
    };
  }

  [route](target: Routing.Target): Junction<Found> {
    return this.#head[route](target).or(this.#element[route](target));
  }

  [gaps](
    targets: Pick<Union.Targets<Node>, typeof members>
  ): readonly string[] {
    return [...this.#head[gaps](targets), ...this.#element[gaps](targets)];
  }

  [union]<B extends Node>(targets: Union.Targets<B>): Union<B> {
    return this.#head[union](targets).or(this.#element[union](targets));
  }

  [occurrences](target: Routing.Target): readonly Found[] {
    return [
      ...this.#head[occurrences](target),
      ...this.#element[occurrences](target),
    ];
  }

  [write]<T extends Node>(
    place: Focus<T, Node>,
    update: (text: string) => string
  ): Codec.Parsed<T> {
    const codec = (node: Node) =>
      this.#head.is(node) ? this.#head : this.#element;

    return new Writer(node => codec(node).parse(update(String(node)))).write(
      place
    );
  }
}
