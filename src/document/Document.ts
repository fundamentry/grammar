import { type Codec } from '#project/codec';
import { Data } from '#project/data';
import { type Mismatch } from '#project/mismatch';
import { type Node } from '#project/tree';

import { type Edit } from './Edit.js';
import { Patch } from './Patch.js';
import { Reading } from './Reading.js';

export class Document<T extends Node> extends Data {
  readonly #grammar: Codec<T>;

  readonly #text: string;

  readonly #reading: Reading<T>;

  private constructor(grammar: Codec<T>, text: string, reading: Reading<T>) {
    super();

    this.#grammar = grammar;
    this.#text = text;
    this.#reading = reading;
  }

  static read<T extends Node>(
    grammar: Codec<T>,
    text: string
  ): Codec.Parsed<Document<T>> {
    return grammar
      .parse(text)
      .map(tree => new Document(grammar, text, Reading.current(tree)));
  }

  tree(): T {
    return this.#reading.tree();
  }

  isRead(): boolean {
    return this.#reading.isCurrent();
  }

  diagnostics(): readonly Mismatch[] {
    return this.#reading.diagnostics();
  }

  apply(...edits: readonly Edit[]): Document<T> {
    const text = new Patch(edits).apply(this.#text);

    return new Document(
      this.#grammar,
      text,
      this.#reading.next(this.#grammar.parse(text))
    );
  }

  print(): string {
    return this.#text;
  }

  override equals(other: unknown): boolean {
    return (
      other instanceof Document &&
      this.#grammar === other.#grammar &&
      this.#text === other.#text &&
      this.#reading.equals(other.#reading)
    );
  }

  override toString(): string {
    return this.#text;
  }
}
