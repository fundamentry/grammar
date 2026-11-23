import { Failure, type Result, Success } from '@fundamentry/coproduct';

import { type Codec } from '#project/codec';
import { Data } from '#project/data';
import { type Rule } from '#project/rule';
import { type Node } from '#project/tree';

import { Document } from './Document.js';
import { type Edit } from './Edit.js';
import { type Refusal } from './Refusal.js';

export class Sentence<T extends Node, E = Refusal.Reason> extends Data {
  readonly #document: Document<T, E>;

  private constructor(document: Document<T, E>) {
    super();

    this.#document = document;
  }

  static read<T extends Node, E = Refusal.Reason>(
    grammar: Codec<T>,
    text: string
  ): Codec.Parsed<Sentence<T, E>> {
    return Document.read<T, E>(grammar, text).map(
      document => new Sentence(document)
    );
  }

  static of<T extends Node, E = Refusal.Reason>(
    document: Document<T, E>
  ): Result<Sentence<T, E>, Document.Diagnostic<E>> {
    const [diagnostic] = document.diagnostics();

    return diagnostic
      ? new Failure(diagnostic)
      : new Success(new Sentence(document));
  }

  tree(): T {
    return this.#document.tree();
  }

  apply(
    ...edits: readonly Edit[]
  ): Result<Sentence<T, E>, Document.Diagnostic<E>> {
    return Sentence.of(this.#document.apply(...edits));
  }

  update(
    ...updates: readonly Document.Update<T, E>[]
  ): Result<Sentence<T, E>, Document.Diagnostic<E>> {
    return Sentence.of(this.#document.update(...updates));
  }

  replace(
    rules: Rule.Any,
    update: (text: string) => string
  ): Result<Sentence<T, E>, Document.Diagnostic<E>> {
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
