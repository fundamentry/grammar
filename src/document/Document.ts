import { type Result, Success } from '@fundamentry/coproduct';
import { Range } from '@fundamentry/range';

import { type Codec } from '#project/codec';
import { Data } from '#project/data';
import { type Mismatch } from '#project/mismatch';
import { type Rule } from '#project/rule';
import { Node } from '#project/tree';

import { Divergence } from './Divergence.js';
import { Edit } from './Edit.js';
import { Patch } from './Patch.js';
import { Reading } from './Reading.js';
import { Refusal } from './Refusal.js';
import { Replacement } from './Replacement.js';

export namespace Document {
  export type Diagnostic<E = Refusal.Reason> =
    Divergence | Mismatch | Refusal<E>;

  export type Update<T extends Node, E = Refusal.Reason> = (
    tree: T
  ) => T | Result<T, E>;
}

export class Document<T extends Node, E = Refusal.Reason> extends Data {
  readonly #grammar: Codec<T>;

  readonly #text: string;

  readonly #reading: Reading<T, E>;

  private constructor(grammar: Codec<T>, text: string, reading: Reading<T, E>) {
    super();

    this.#grammar = grammar;
    this.#text = text;
    this.#reading = reading;
  }

  static read<T extends Node, E = Refusal.Reason>(
    grammar: Codec<T>,
    text: string
  ): Codec.Parsed<Document<T, E>> {
    return grammar
      .parse(text)
      .map(tree => new Document(grammar, text, Reading.current<T, E>(tree)));
  }

  tree(): T {
    return this.#reading.tree();
  }

  isRead(): boolean {
    return this.#reading.isCurrent();
  }

  diagnostics(): readonly Document.Diagnostic<E>[] {
    return this.#reading.diagnostics();
  }

  apply(...edits: readonly Edit[]): Document<T, E> {
    const text = new Patch(edits).apply(this.#text);

    return new Document(
      this.#grammar,
      text,
      this.#reading.next(this.#grammar.parse(text))
    );
  }

  update(...updates: readonly Document.Update<T, E>[]): Document<T, E> {
    const result = (returned: T | Result<T, E>) =>
      returned instanceof Node ? new Success(returned) : returned;

    return updates
      .reduce<Result<T, Refusal<E>>>(
        (written, update, index) =>
          written.flatMap(tree =>
            result(update(tree)).mapError(reason =>
              Refusal.failed(index, reason)
            )
          ),
        this.#reading.writable()
      )
      .match({
        onSuccess: tree => {
          const applied = this.apply(new Edit(Range.all(), String(tree)));

          return new Document(
            applied.#grammar,
            applied.#text,
            applied.#reading.checked(read => Divergence.between(tree, read))
          );
        },
        onFailure: refusal => this.#refused(refusal),
      });
  }

  replace(rules: Rule.Any, update: (text: string) => string): Document<T, E> {
    return this.#reading.writable().match({
      onSuccess: tree => {
        const replacement = new Replacement(tree, rules, update);
        const applied = this.apply(...replacement.edits());

        return new Document(
          applied.#grammar,
          applied.#text,
          applied.#reading.checked(read => replacement.divergence(read))
        );
      },
      onFailure: refusal => this.#refused(refusal),
    });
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

  #refused(refusal: Refusal<E>): Document<T, E> {
    return new Document(
      this.#grammar,
      this.#text,
      this.#reading.reported(refusal)
    );
  }
}
