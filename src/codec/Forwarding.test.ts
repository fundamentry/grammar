import { describe, expect, it, vi } from 'vitest';

import { Prism } from '@fundamentry/category';

import { type Node, Nonterminal } from '#project/tree';

import { Codec } from './Codec.js';
import { preset } from './Defaults.js';
import { Forwarding } from './Forwarding.js';
import { gaps, occurrences, route, type Routing, union } from './Routing.js';
import { members } from './Union.js';

class Exposed extends Codec<Node> {
  static rule(target: Routing.Target): Exposed {
    return new Exposed(
      Codec.named(
        () => target,
        () => Codec.builder.character(['0', '9'])
      )
    );
  }
}

class Forwarded extends Forwarding {
  readonly #grammar: Codec<Node>;

  constructor(grammar: Codec<Node>) {
    super();

    this.#grammar = grammar;
  }

  protected forwarded(): Codec<Node> {
    return this.#grammar;
  }
}

const DIGIT: Routing.Target = {
  name: () => 'DIGIT',
  rule: () => DIGIT,
  restricting: grammar => grammar,
  is: (node: Node) => node instanceof Nonterminal && node.rule() === DIGIT,
};

describe('Forwarding', () => {
  it('must preset as the grammar it forwards to', () => {
    const grammar = Exposed.rule(DIGIT);

    expect(new Forwarded(grammar)[preset]('7')).toEqual(grammar[preset]('7'));
  });

  it('must route as the grammar it forwards to', () => {
    const grammar = Exposed.rule(DIGIT);

    expect(new Forwarded(grammar)[route](DIGIT)).toBe(grammar[route](DIGIT));
  });

  it('must find gaps as the grammar it forwards to', () => {
    const grammar = Exposed.rule(DIGIT);
    const targets = { [members]: () => [] };

    expect(new Forwarded(grammar)[gaps](targets)).toBe(grammar[gaps](targets));
  });

  it('must find occurrences as the grammar it forwards to', () => {
    const grammar = Exposed.rule(DIGIT);

    expect(new Forwarded(grammar)[occurrences](DIGIT)).toBe(
      grammar[occurrences](DIGIT)
    );
  });

  it('must unite as the grammar it forwards to', () => {
    const grammar = Exposed.rule(DIGIT);
    const targets = {
      [members]: () => [],
      optic: () =>
        Prism.fromPredicate(
          (node: Node) => DIGIT.is(node),
          () => undefined
        ),
    };
    const uniting = vi.spyOn(grammar, union);

    const united = new Forwarded(grammar)[union](targets);

    expect(uniting).toHaveBeenCalledWith(targets);
    expect(united).toBe(uniting.mock.results[0]?.value);
  });
});
