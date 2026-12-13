import { type Node } from '#project/tree';

import { type Codec } from './Codec.js';
import { Forwarding } from './Forwarding.js';
import { type Route } from './Route.js';
import { type Union } from './Union.js';

export class Found extends Forwarding implements Union.Member {
  readonly #target: Route.Target;

  readonly #grammar: Codec<Node>;

  constructor(target: Route.Target, grammar: Codec<Node>) {
    super();

    this.#target = target;
    this.#grammar = grammar;
  }

  name(): string {
    return this.#target.name();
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
