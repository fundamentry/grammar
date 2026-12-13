import { type Node, type Nonterminal } from '#project/tree';

import { type Codec } from './Codec.js';
import { Forwarding } from './Forwarding.js';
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
