import { type UnicodeScalarValue } from '@fundamentry/scalar';

import { Node } from './Node.js';

export class Character extends Node {
  readonly #codePoint: UnicodeScalarValue;

  constructor(codePoint: UnicodeScalarValue) {
    super();

    this.#codePoint = codePoint;
  }

  codePoint(): UnicodeScalarValue {
    return this.#codePoint;
  }

  override map(): this {
    return this;
  }

  override children(): readonly [] {
    return Object.freeze<[]>([]);
  }

  override equals(other: unknown): boolean {
    return (
      other instanceof Character && this.#codePoint.equals(other.#codePoint)
    );
  }

  override toString(): string {
    return this.#codePoint.toString();
  }
}
