import { Data } from '#project/data';

import { type Node } from './Node.js';

export class Omission extends Data {
  static readonly #list = new Intl.ListFormat('en', { type: 'conjunction' });

  readonly #nodes: readonly Node[];

  constructor(nodes: readonly Node[]) {
    super();

    this.#nodes = nodes;
  }

  nodes(): readonly Node[] {
    return this.#nodes;
  }

  override equals(other: unknown): boolean {
    return (
      other instanceof Omission &&
      this.#nodes.length === other.#nodes.length &&
      this.#nodes.every((node, index) => node.equals(other.#nodes[index]))
    );
  }

  override toString(): string {
    return `Cannot omit ${Omission.#list.format(this.#nodes.map(node => `'${String(node)}'`))}`;
  }
}
