import { Failure, Option, type Result, Success } from '@fundamentry/coproduct';

import { type Mismatch } from '#project/mismatch';
import { type Node, Nonterminal } from '#project/tree';

import { Codec } from './Codec.js';
import { Displacement } from './Displacement.js';
import { type Kept } from './Kept.js';

export namespace Settlement {
  export type Offsets = readonly (readonly [Node, number])[];
}

export class Settlement {
  readonly #parts: readonly Kept.Part[];

  readonly #deferred: (readonly [Kept.Part, Node, Mismatch])[] = [];

  constructor(parts: readonly Kept.Part[] = []) {
    this.#parts = parts;
  }

  settle(node: Node): Displacement.Parsed<Node> {
    const rule = node instanceof Nonterminal ? node.rule() : undefined;

    return rule instanceof Codec && !rule.print(node).ok()
      ? rule.parse(String(node)).match<Displacement.Parsed<Node>>({
          onSuccess: (read: Node) => this.#kept(node, read),
          onFailure: mismatch => this.#defer(node, mismatch),
        })
      : new Success(node);
  }

  #kept(held: Node, read: Node): Displacement.Parsed<Node> {
    const nodes = read.nodes().toArray();
    const before = Settlement.#offsets(held);
    const after = Settlement.#offsets(read);
    const kept = (node: Node) => this.#parts.some(part => part.is(node));
    const readers = (offsets: Settlement.Offsets, at: number) =>
      offsets
        .filter(([node, offset]) => offset === at && String(node) === '')
        .map(([node]) => node)
        .filter(node => node instanceof Nonterminal);
    const vacated = (left: Node) =>
      Option.from(before.find(([node]) => node === left))
        .map(([, at]) =>
          readers(after, at).every(
            reader =>
              kept(reader) ||
              readers(before, at).some(known => known.rule() === reader.rule())
          )
        )
        .getOr(false);
    const keeps = ([, left]: readonly [Kept.Part, Node, Mismatch]) =>
      nodes.some(node => String(node) === String(left) && kept(node)) ||
      (String(left) === '' && vacated(left));

    return Option.from(this.#deferred.splice(0).find(entry => !keeps(entry)))
      .map(([part, left]) => new Displacement(part.name(), String(left)))
      .match<Displacement.Parsed<Node>>({
        onPresent: lost => new Failure(lost),
        onAbsent: () => new Success(read),
      });
  }

  settled<T extends Node>(tree: T): Result<T, Mismatch> {
    return Option.from(this.#deferred.splice(0).at(-1)).match<
      Result<T, Mismatch>
    >({
      onPresent: ([, , mismatch]) => new Failure(mismatch),
      onAbsent: () => new Success(tree),
    });
  }

  static #offsets(root: Node, at = 0): Settlement.Offsets {
    return root.children().reduce<{
      readonly end: number;
      readonly offsets: Settlement.Offsets;
    }>(
      ({ end, offsets }, child) => ({
        end: end + String(child).length,
        offsets: [...offsets, ...Settlement.#offsets(child, end)],
      }),
      { end: at, offsets: [[root, at]] }
    ).offsets;
  }

  #defer(node: Node, mismatch: Mismatch): Displacement.Parsed<Node> {
    return Option.from(this.#parts.find(part => part.is(node))).match<
      Displacement.Parsed<Node>
    >({
      onPresent: part => {
        this.#deferred.push([part, node, mismatch]);

        return new Success(node);
      },
      onAbsent: () => new Failure(mismatch),
    });
  }
}
