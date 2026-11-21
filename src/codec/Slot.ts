import { FallibleMorphism, Morphism, Optional } from '@fundamentry/category';
import {
  type Option as Maybe,
  Present,
  type Result,
} from '@fundamentry/coproduct';

import { Choice, type Node, Option } from '#project/tree';

import { type Slots } from './Slots.js';
import { type Steps } from './Steps.js';

export class Slot<S extends Node> {
  readonly #is: (node: Node) => node is S;

  readonly #read: (slot: S) => Maybe<Node>;

  readonly #wrap: (value: Node) => Node;

  readonly #fallback: Steps.Fallback;

  private constructor(
    is: (node: Node) => node is S,
    read: (slot: S) => Maybe<Node>,
    wrap: (value: Node) => Node,
    fallback: Steps.Fallback
  ) {
    this.#is = is;
    this.#read = read;
    this.#wrap = wrap;
    this.#fallback = fallback;
  }

  static value(fallback: Steps.Fallback): Slot<Option<Node>> {
    return new Slot(
      (node): node is Option<Node> => node instanceof Option,
      option => option.value(),
      value => new Option(value),
      fallback
    );
  }

  static alternative(
    index: number,
    fallback: Steps.Fallback
  ): Slot<Choice<readonly Node[]>> {
    return new Slot(
      (node): node is Choice<readonly Node[]> => node instanceof Choice,
      choice =>
        new Present(choice)
          .filter(candidate => candidate.index() === index)
          .map(candidate => candidate.value()),
      value => new Choice(index, value),
      fallback
    );
  }

  preview(node: Node): Result<Node, undefined> {
    return new Present(node)
      .filter(this.#is)
      .flatMap(this.#read)
      .orFail(undefined);
  }

  step(slots: Slots): Steps.Step {
    const created =
      (slot: S, update: Morphism<Node, Node>) => (initial: Node) => {
        const updated = update.apply(initial);

        return slots.keeps(updated, initial) ? slot : this.#wrap(updated);
      };

    const modify = (slot: S, update: Morphism<Node, Node>) =>
      this.#read(slot).match({
        onPresent: value => this.#wrap(update.apply(value)),
        onAbsent: () =>
          slots.default(this.#fallback).match({
            onSuccess: created(slot, update),
            onFailure: reason => slots.unbuilt(slot, reason),
          }),
      });

    return Optional.of(
      FallibleMorphism.of(node => this.preview(node)),
      Morphism.of(update =>
        Morphism.of(node => (this.#is(node) ? modify(node, update) : node))
      )
    );
  }
}
