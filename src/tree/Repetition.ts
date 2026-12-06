import {
  FallibleMorphism,
  Lens,
  Morphism,
  Optional,
} from '@fundamentry/category';
import { Option } from '@fundamentry/coproduct';

import { Node } from './Node.js';
import { Sequence } from './Sequence.js';

export class Repetition<
  out A extends Node,
  out S extends Node = never,
> extends Node {
  readonly #sequence: Sequence<readonly A[]>;

  readonly #separators: Sequence<readonly S[]>;

  constructor(elements: readonly A[], separators: readonly S[] = []) {
    super();

    this.#sequence = new Sequence(elements);
    this.#separators = new Sequence(separators);
  }

  static [Symbol.hasInstance]<S extends Repetition<Node, Node>>(
    this: abstract new (...args: never) => S,
    value: unknown
  ): value is S {
    return (
      value instanceof Object &&
      #sequence in value &&
      Function.prototype[Symbol.hasInstance].call(this, value)
    );
  }

  static elements<A extends Node, S extends Node = never>(): Lens<
    Repetition<A, S>,
    readonly A[]
  > {
    return Lens.of(
      Morphism.of((repetition: Repetition<A, S>) =>
        repetition.#sequence.elements()
      ),
      Morphism.of(
        ([repetition, elements]: readonly [Repetition<A, S>, readonly A[]]) =>
          new Repetition(
            elements,
            repetition
              .separators()
              .slice(0, Math.max(elements.length - repetition.#bare(), 0))
          )
      )
    );
  }

  static at<A extends Node, S extends Node = never>(
    index: number
  ): Optional<Repetition<A, S>, A, undefined> {
    const element = (repetition: Repetition<A, S>) =>
      Option.from(repetition.elements().at(index));

    return Optional.of(
      FallibleMorphism.of(repetition => element(repetition).orFail(undefined)),
      Morphism.of(update =>
        Morphism.of(repetition =>
          element(repetition)
            .map(value => repetition.with(index, update.apply(value)))
            .getOr(repetition)
        )
      )
    );
  }

  override map(transform: Node.Transform): Repetition<A, S> {
    return new Repetition(
      this.elements().map(transform),
      this.separators().map(transform)
    );
  }

  filter(keep: (element: A) => boolean): Repetition<A, S> {
    const separators = this.separators();
    const bare = this.#bare();
    const kept = this.elements().flatMap((element, index) =>
      keep(element) ? [{ element, index }] : []
    );

    return new Repetition(
      kept.map(({ element }) => element),
      kept
        .slice(bare)
        .flatMap(({ index }) =>
          separators.slice(index - bare, index - bare + 1)
        )
    );
  }

  inserted(
    index: number,
    element: A,
    separators: readonly S[]
  ): Repetition<A, S> {
    const at = this.position(index);
    return new Repetition(
      this.elements().toSpliced(at, 0, element),
      this.separators().toSpliced(
        Math.max(at - this.#bare(), 0),
        0,
        ...separators
      )
    );
  }

  with(index: number, element: A): Repetition<A, S> {
    return new Repetition(
      this.elements().with(index, element),
      this.separators()
    );
  }

  position(index: number): number {
    const count = this.elements().length;

    return Math.min(Math.max(index < 0 ? count + index : index, 0), count);
  }

  elements(): readonly A[] {
    return this.#sequence.elements();
  }

  separators(): readonly S[] {
    return this.#separators.elements();
  }

  override children(): readonly (A | S)[] {
    const separators = this.separators();
    const bare = this.#bare();

    return this.elements().flatMap((element, index) => [
      ...separators.slice(index - bare, index - bare + 1),
      element,
    ]);
  }

  override equals(other: unknown): boolean {
    return (
      other instanceof Repetition &&
      this.#sequence.equals(other.#sequence) &&
      this.#separators.equals(other.#separators)
    );
  }

  override toString(): string {
    return this.children().join('');
  }

  #bare(): number {
    return Math.max(this.elements().length - this.separators().length, 0);
  }
}
