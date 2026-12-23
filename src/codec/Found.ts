import { type Node, type Nonterminal } from '#project/tree';

import { type Codec } from './Codec.js';
import { type Entries, entry } from './Entries.js';
import { Forwarding } from './Forwarding.js';
import { type Insertion, insertion } from './Insertion.js';
import { type Move } from './Move.js';
import { type Routing } from './Routing.js';
import { type Union } from './Union.js';

export class Found extends Forwarding implements Union.Member {
  readonly #target: Routing.Target;

  readonly #grammar: Codec<Node>;

  constructor(target: Routing.Target, grammar: Codec<Node>) {
    super();

    this.#target = target;
    this.#grammar = grammar;
  }

  name(): string {
    return this.#target.name();
  }

  rule(): Nonterminal.Rule<string> {
    return this.#target.rule();
  }

  restricting(grammar: Codec<Node>): Codec<Node> {
    return this.#target.restricting(grammar);
  }

  grammar(): Codec<Node> {
    return this.#grammar;
  }

  [entry](way: Entries.Way): readonly [Move, Codec<Node>] {
    return this.#grammar[entry](way);
  }

  [insertion](index: number): Insertion {
    return this.#grammar[insertion](index);
  }

  is(node: Node): boolean {
    return this.#grammar.is(node);
  }

  parse(input: string): Codec.Parsed<Node> {
    return this.#grammar.parse(input);
  }

  protected forwarded(): Codec<Node> {
    return this.#grammar;
  }
}
