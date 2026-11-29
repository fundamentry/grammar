import { type Result } from '@fundamentry/coproduct';

import { Data } from '#project/data';
import { type Mismatch } from '#project/mismatch';

export namespace Displacement {
  export type Parsed<T, D extends Displacement = Displacement> = Result<
    T,
    Mismatch | D
  >;
}

export class Displacement extends Data {
  readonly #part: string;

  readonly #text: string;

  constructor(part: string, text: string) {
    super();

    this.#part = part;
    this.#text = text;
  }

  part(): string {
    return this.#part;
  }

  text(): string {
    return this.#text;
  }

  override equals(other: unknown): boolean {
    return (
      other instanceof Displacement &&
      this.#part === other.#part &&
      this.#text === other.#text
    );
  }

  override toString(): string {
    return `Cannot keep ${this.#part} '${this.#text}'`;
  }
}
