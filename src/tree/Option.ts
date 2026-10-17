import { Prism } from '@fundamentry/category';
import { Option as Maybe } from '@fundamentry/coproduct';
import { Equatable } from '@fundamentry/trait';

import { Node } from './Node.js';

export class Option<out T extends Node = never> extends Node {
  readonly #value: Maybe<T>;

  constructor(value?: T) {
    super();

    this.#value = Maybe.from(value);
  }

  static [Symbol.hasInstance]<S extends Option<Node>>(
    this: abstract new (...args: never) => S,
    value: unknown
  ): value is S {
    return (
      value instanceof Object &&
      #value in value &&
      Function.prototype[Symbol.hasInstance].call(this, value)
    );
  }

  static value<T extends Node>(): Prism<Option<T>, T, undefined> {
    return Prism.of(
      (option: Option<T>) => option.#value.orFail(undefined),
      (value: T) => new Option(value)
    );
  }

  override map(transform: Node.Transform): Option<T> {
    return this.#value.match({
      onPresent: value => new Option(transform(value)),
      onAbsent: () => this,
    });
  }

  value(): Maybe<T> {
    return this.#value;
  }

  elements(): readonly T[] {
    return Object.freeze(
      this.#value.match({ onPresent: value => [value], onAbsent: () => [] })
    );
  }

  override children(): readonly T[] {
    return this.elements();
  }

  override equals(other: unknown): boolean {
    return (
      other instanceof Option &&
      Equatable.equals<unknown>(this.#value, other.#value)
    );
  }

  override toString(): string {
    return this.#value.map(String).getOr('');
  }
}
