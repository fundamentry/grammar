import { Option } from '@fundamentry/coproduct';
import { Range } from '@fundamentry/range';
import { NonNegativeInteger } from '@fundamentry/scalar';

import { type Rule } from '#project/rule';
import { type Node } from '#project/tree';

import { Divergence } from './Divergence.js';
import { Edit } from './Edit.js';
import { Layout } from './Layout.js';

export namespace Replacement {
  export interface Target {
    readonly node: Node;
    readonly edit: Edit;
    readonly range: Range<NonNegativeInteger>;
  }
}

export class Replacement {
  readonly #rules: Rule.Any;

  readonly #targets: readonly Replacement.Target[];

  constructor(tree: Node, rules: Rule.Any, update: (text: string) => string) {
    const layout = new Layout(tree);
    let shift = 0;

    this.#rules = rules;
    this.#targets = Array.from(rules.in(tree), node => {
      const range = layout.range(node);
      const text = update(String(node));
      const start = range.lower().value().value() + shift;
      const { length } = Array.from(text);

      shift += length - Array.from(String(node)).length;

      return {
        node,
        edit: new Edit(range, text),
        range: Range.closedOpen(
          NonNegativeInteger.of(start),
          NonNegativeInteger.of(start + length)
        ),
      };
    });
  }

  edits(): readonly Edit[] {
    return this.#targets.map(({ edit }) => edit);
  }

  divergence(read: Node): Option<Divergence> {
    const layout = new Layout(read);

    const accepted = Array.from(this.#rules.in(read), node =>
      layout.range(node)
    );

    return Option.from(
      this.#targets.find(
        ({ range }) => !accepted.some(other => other.equals(range))
      )
    ).map(({ node, range }) => Divergence.within(node, read, range));
  }
}
