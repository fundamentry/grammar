import { type Codec } from '#project/codec';
import { Data } from '#project/data';
import { type Node } from '#project/tree';

export class Document<T extends Node> extends Data {
  readonly #grammar: Codec<T>;

  readonly #text: string;

  readonly #tree: T;

  private constructor(grammar: Codec<T>, text: string, tree: T) {
    super();

    this.#grammar = grammar;
    this.#text = text;
    this.#tree = tree;
  }

  static read<T extends Node>(
    grammar: Codec<T>,
    text: string
  ): Codec.Parsed<Document<T>> {
    return grammar.parse(text).map(tree => new Document(grammar, text, tree));
  }

  tree(): T {
    return this.#tree;
  }

  print(): string {
    return this.#text;
  }

  override equals(other: unknown): boolean {
    return (
      other instanceof Document &&
      this.#grammar === other.#grammar &&
      this.#text === other.#text
    );
  }

  override toString(): string {
    return this.#text;
  }
}
