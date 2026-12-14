import { type Node, Repetition } from '#project/tree';

import { type Repetitions } from './Repetitions.js';

export class Elements implements Repetitions.Path {
  readonly #nodes: Node[] = [];

  push(node: Node): void {
    this.#nodes.push(node);
  }

  pop(): void {
    this.#nodes.pop();
  }

  value(): Repetition<Node, Node> {
    return new Repetition([...this.#nodes]);
  }
}
