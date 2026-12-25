import { Option as Maybe, type Result, Success } from '@fundamentry/coproduct';

import { type Expectation, Named } from '#project/expectation';
import { Mismatch } from '#project/mismatch';
import { type Node, type Repetition } from '#project/tree';

import { type Codec } from './Codec.js';
import { type Defaults } from './Defaults.js';

export const insert: unique symbol = Symbol('insert');

export const insertion: unique symbol = Symbol('insertion');

export namespace Insertion {
  export interface Site {
    readonly list: Repetition<Node, Node>;

    readonly insertion: Insertion;
  }
}

export class Insertion {
  readonly #index: number;

  readonly #separators: readonly Node[];

  readonly #head: Codec<Node>;

  readonly #item: Codec<Node>;

  readonly #separating: (count: number) => number;

  constructor(
    index: number,
    separators: readonly Codec<Node>[],
    head: Codec<Node>,
    item: Codec<Node>,
    separating: (count: number) => number
  ) {
    this.#index = index;
    this.#separators = separators.map(separator =>
      separator.shortest().match({
        onSuccess: value => value,
        onFailure: error => {
          throw new RangeError(
            `Cannot separate an inserted element: ${String(error)}`
          );
        },
      })
    );
    this.#head = head;
    this.#item = item;
    this.#separating = separating;
  }

  static missing(name: string): Mismatch {
    return new Mismatch(0, [new Named(name)], 'nothing');
  }

  text(
    list: Repetition<Node, Node>,
    text: string
  ): Codec.Parsed<Repetition<Node, Node>> {
    return (list.position(this.#index) === 0 ? this.#head : this.#item)
      .parse(text)
      .flatMap(value => this.node(list, value));
  }

  default(
    list: Repetition<Node, Node>,
    presets: Defaults.Presets
  ): Result<Repetition<Node, Node>, Expectation | Mismatch> {
    return (list.position(this.#index) === 0 ? this.#head : this.#item)
      .default(presets)
      .flatMap(value => this.node(list, value));
  }

  node(
    list: Repetition<Node, Node>,
    value: Node
  ): Codec.Parsed<Repetition<Node, Node>> {
    const count = list.elements().length;
    const gap = this.#separating(count + 1) - this.#separating(count);
    const inserted = list.inserted(
      this.#index,
      value,
      this.#separators.slice(0, gap)
    );

    return list.position(this.#index) === 0
      ? this.#demoted(inserted)
      : new Success(inserted);
  }

  #demoted(list: Repetition<Node, Node>): Codec.Parsed<Repetition<Node, Node>> {
    return Maybe.from(list.elements().at(1)).match({
      onPresent: former =>
        this.#item.parse(String(former)).map(value => list.with(1, value)),
      onAbsent: () => new Success(list),
    });
  }
}
