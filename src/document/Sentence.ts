import { Failure, type Result, Success } from '@fundamentry/coproduct';

import { type Codec } from '#project/codec';
import { Data } from '#project/data';
import { type Rule } from '#project/rule';
import { type Node } from '#project/tree';

import { Document } from './Document.js';
import { type Edit } from './Edit.js';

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

  static of<T extends Node>(
    document: Document<T>
  ): Result<Sentence<T>, Document.Diagnostic> {
    const [diagnostic] = document.diagnostics();

    return diagnostic
      ? new Failure(diagnostic)
      : new Success(new Sentence(document));
  }

  tree(): T {
    return this.#document.tree();
  }

  apply(...edits: readonly Edit[]): Result<Sentence<T>, Document.Diagnostic> {
    return Sentence.of(this.#document.apply(...edits));
  }

  update(
    ...updates: readonly Document.Update<T>[]
  ): Result<Sentence<T>, Document.Diagnostic> {
    return Sentence.of(this.#document.update(...updates));
  }

  replace(
    rules: Rule.Any,
    update: (text: string) => string
  ): Result<Sentence<T>, Document.Diagnostic> {
    return Sentence.of(this.#document.replace(rules, update));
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
