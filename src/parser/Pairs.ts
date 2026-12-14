import { type Node, Repetition } from '#project/tree';

import { type Repetitions } from './Repetitions.js';

export class Pairs implements Repetitions.Path {
  readonly #elements: Node[];

  readonly #separators: Node[] = [];

  constructor(opening: readonly Node[]) {
    this.#elements = [...opening];
  }

  push(pair: Node): void {
    const parts = pair.children();

    this.#separators.push(...parts.slice(0, 1));
    this.#elements.push(...parts.slice(1));
  }

  pop(): void {
    this.#separators.pop();
    this.#elements.pop();
  }

  value(): Repetition<Node, Node> {
    return new Repetition([...this.#elements], [...this.#separators]);
  }
}
