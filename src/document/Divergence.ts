import { Option } from '@fundamentry/coproduct';
import { type Range } from '@fundamentry/range';
import { type NonNegativeInteger } from '@fundamentry/scalar';

import { Data } from '#project/data';
import { Choice, type Node, Nonterminal } from '#project/tree';

import { Layout } from './Layout.js';

export class Divergence extends Data {
  readonly #range: Range<NonNegativeInteger>;

  readonly #written?: string;

  readonly #read?: string;

  private constructor(
    range: Range<NonNegativeInteger>,
    written: Node,
    read?: Node
  ) {
    super();

    const name = (node?: Node) =>
      node
        ?.nodes()
        .find(part => part instanceof Nonterminal)
        ?.rule()
        .name();

    this.#range = range;
    this.#written = name(written);
    this.#read = name(read);
  }

  static between(written: Node, read: Node): Option<Divergence> {
    const signature = (node: Node): readonly unknown[] => [
      node.constructor,
      node instanceof Nonterminal && node.rule(),
      node instanceof Choice && node.index(),
      node.children().length,
    ];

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
        new Divergence(new Layout(read).range(theirs), ours, theirs)
    );
  }

  static within(
    written: Node,
    read: Node,
    range: Range<NonNegativeInteger>
  ): Divergence {
    const layout = new Layout(read);

    const holder = read
      .nodes()
      .filter(node => node instanceof Nonterminal)
      .filter(node => layout.range(node).encloses(range))
      .toArray()
      .at(-1);

    return new Divergence(range, written, holder);
  }

  range(): Range<NonNegativeInteger> {
    return this.#range;
  }

  written(): Option<string> {
    return Option.from(this.#written);
  }

  read(): Option<string> {
    return Option.from(this.#read);
  }

  override equals(other: unknown): boolean {
    return other instanceof Divergence && this.toString() === other.toString();
  }

  override toString(): string {
    const how = this.written()
      .flatMap(written =>
        this.read().map(read => `as ${read} instead of ${written}`)
      )
      .getOr('differently');

    return `Reads back ${how} at ${String(this.#range)}`;
  }
}
