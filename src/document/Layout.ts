import { Range } from '@fundamentry/range';
import { Integer } from '@fundamentry/scalar';

import { type Node } from '#project/tree';

export class Layout {
  readonly #starts = new Map<Node, Integer>();

  constructor(tree: Node) {
    let offset = 0;

    for (const node of tree.nodes()) {
      this.#starts.set(node, Integer.of(offset));

      offset +=
        node.children().length === 0 ? Array.from(String(node)).length : 0;
    }
  }

  range(node: Node): Range.ClosedOpen<Integer> {
    const start = this.#starts.get(node);

    if (!start) throw new RangeError('The node is not in the tree');

    return Range.closedOpen(
      start,
      Integer.of(start.value() + Array.from(String(node)).length)
    );
  }
}
