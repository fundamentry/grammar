import { Option } from '@fundamentry/coproduct';
import { type Range } from '@fundamentry/range';
import { type Integer } from '@fundamentry/scalar';

import { Data } from '#project/data';
import { Choice, type Node, Nonterminal } from '#project/tree';

import { Layout } from './Layout.js';

export class Divergence extends Data {
  readonly #range: Range<Integer>;

  readonly #written?: string;

  readonly #read?: string;

  private constructor(range: Range<Integer>, written?: string, read?: string) {
    super();

    this.#range = range;
    this.#written = written;
    this.#read = read;
  }

  static between(written: Node, read: Node): Option<Divergence> {
    const signature = (node: Node): readonly unknown[] => [
      node.constructor,
      node instanceof Nonterminal && node.rule(),
      node instanceof Choice && node.index(),
      node.children().length,
    ];

    const name = (node: Node) =>
      node
        .nodes()
        .find(part => part instanceof Nonterminal)
        ?.rule()
        .name();

    const reads = read.nodes().toArray();

    const parted = written
      .nodes()
      .flatMap((ours, index) =>
        Option.from(reads[index])
          .map(theirs => [[ours, theirs] as const])
          .getOr([])
      )
      .find(([ours, theirs]) =>
        signature(ours).some((part, index) => part !== signature(theirs)[index])
      );

    return Option.from(parted).map(
      ([ours, theirs]) =>
        new Divergence(new Layout(read).range(theirs), name(ours), name(theirs))
    );
  }

  override equals(other: unknown): boolean {
    return other instanceof Divergence && this.toString() === other.toString();
  }

  override toString(): string {
    const how =
      this.#written && this.#read
        ? `as ${this.#read} instead of ${this.#written}`
        : 'differently';

    return `The update reads back ${how} at ${String(this.#range)}`;
  }
}
