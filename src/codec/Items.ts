import { Prism } from '@fundamentry/category';
import { type Result, Success } from '@fundamentry/coproduct';

import { type Mismatch } from '#project/mismatch';
import {
  type Focus,
  type Loss,
  type Node,
  type Nonterminal,
  type Omission,
  Repetition,
} from '#project/tree';

import { type Codec } from './Codec.js';
import { type Defaults, preset } from './Defaults.js';
import { type Junction } from './Junction.js';
import { gaps, route, type Routing, union } from './Routing.js';
import { type members, type Union } from './Union.js';
import { write, Writer } from './Writer.js';

export namespace Items {
  export type Removed<T> = Result<T, Omission | Loss | Mismatch>;
}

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

  fitted(
    list: Repetition<Node, Node>
  ): Result<Repetition<Node, Node>, Mismatch> {
    const [first] = list.elements();

    return first && !this.#head.is(first)
      ? this.#head
          .parse(String(first))
          .map(
            head =>
              new Repetition(list.elements().with(0, head), list.separators())
          )
      : new Success(list);
  }

  [preset](text: string): Defaults.Presets {
    return new Map([
      ...this.#head[preset](text),
      ...this.#element[preset](text),
    ]);
  }

  [route](
    target: Nonterminal.Rule<string>
  ): Junction<Nonterminal.Rule<string>> {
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
