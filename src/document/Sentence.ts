import { type Codec } from '#project/codec';
import { Data } from '#project/data';
import { type Node } from '#project/tree';

import { Document } from './Document.js';

export class Sentence<T extends Node> extends Data {
  readonly #document: Document<T>;

  private constructor(document: Document<T>) {
    super();

    this.#document = document;
  }

  static read<T extends Node>(
    grammar: Codec<T>,
    text: string
  ): Codec.Parsed<Sentence<T>> {
    return Document.read(grammar, text).map(document => new Sentence(document));
  }

  tree(): T {
    return this.#document.tree();
  }

  print(): string {
    return this.#document.print();
  }

  override equals(other: unknown): boolean {
    return other instanceof Sentence && this.#document.equals(other.#document);
  }

  override toString(): string {
    return this.#document.print();
  }
}
