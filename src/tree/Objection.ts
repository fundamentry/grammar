import { Data } from '#project/data';

import { type Node } from './Node.js';

export abstract class Objection extends Data {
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
      other instanceof Objection &&
      other.constructor === this.constructor &&
      this.#nodes.length === other.#nodes.length &&
      this.#nodes.every((node, index) => node.equals(other.#nodes[index]))
    );
  }

  protected listed(): string {
    return Objection.#list.format(this.#nodes.map(node => `'${String(node)}'`));
  }
}
