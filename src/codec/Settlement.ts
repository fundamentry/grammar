import { Failure, Option, Success } from '@fundamentry/coproduct';

import { type Mismatch } from '#project/mismatch';
import { type Node, Nonterminal } from '#project/tree';

import { Codec } from './Codec.js';
import { Displacement } from './Displacement.js';
import { type Kept } from './Kept.js';

export class Settlement {
  readonly #parts: readonly Kept.Part[];

  readonly #deferred: (readonly [Kept.Part, string])[] = [];

  constructor(parts: readonly Kept.Part[] = []) {
    this.#parts = parts;
  }

  settle(node: Node): Displacement.Parsed<Node> {
    const rule = node instanceof Nonterminal ? node.rule() : undefined;

    return rule instanceof Codec && !rule.print(node).ok()
      ? rule.parse(String(node)).match<Displacement.Parsed<Node>>({
          onSuccess: (read: Node) => this.#kept(read),
          onFailure: mismatch => this.#defer(node, mismatch),
        })
      : new Success(node);
  }

  #kept(read: Node): Displacement.Parsed<Node> {
    const nodes = read.nodes().toArray();
    const keeps = ([, text]: readonly [Kept.Part, string]) =>
      nodes.some(
        node => String(node) === text && this.#parts.some(part => part.is(node))
      );

    return Option.from(this.#deferred.splice(0).find(held => !keeps(held)))
      .map(([part, text]) => new Displacement(part.name(), text))
      .match<Displacement.Parsed<Node>>({
        onPresent: lost => new Failure(lost),
        onAbsent: () => new Success(read),
      });
  }

  #defer(node: Node, mismatch: Mismatch): Displacement.Parsed<Node> {
    return Option.from(this.#parts.find(part => part.is(node))).match<
      Displacement.Parsed<Node>
    >({
      onPresent: part => {
        this.#deferred.push([part, String(node)]);

        return new Success(node);
      },
      onAbsent: () => new Failure(mismatch),
    });
  }
}
