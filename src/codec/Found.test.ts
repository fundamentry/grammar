import { describe, expect, it } from 'vitest';

import { UnicodeScalarValue } from '@fundamentry/scalar';

import { Character, type Node, Nonterminal } from '#project/tree';

import { Codec } from './Codec.js';
import { preset } from './Defaults.js';
import { Found } from './Found.js';
import { type Routing } from './Routing.js';

class Exposed extends Codec<Node> {
  static found(target: Routing.Target): Found {
    return new Found(
      target,
      new Exposed(
        Codec.named(
          () => target,
          () => Codec.builder.character(['0', '9'])
        )
      )
    );
  }
}

const DIGIT: Routing.Target = {
  name: () => 'DIGIT',
  rule: () => DIGIT,
  restricting: grammar => grammar,
  is: (node: Node) => node instanceof Nonterminal && node.rule() === DIGIT,
};

const digit = (text: string) =>
  new Nonterminal(DIGIT, new Character(UnicodeScalarValue.of(text)));

describe('Found', () => {
  describe('name', () => {
    it('must be the name of its target', () => {
      expect(Exposed.found(DIGIT).name()).toBe('DIGIT');
    });
  });

  describe('rule', () => {
    it('must be the rule its target stands for', () => {
      expect(Exposed.found(DIGIT).rule()).toBe(DIGIT);
    });
  });

  describe('restricting', () => {
    it('must restrict a grammar as its target does', () => {
      const kept = Exposed.found(DIGIT).grammar();
      const RESTRICTED: Routing.Target = { ...DIGIT, restricting: () => kept };

      expect(
        Exposed.found(RESTRICTED).restricting(Exposed.found(DIGIT).grammar())
      ).toBe(kept);
    });
  });

  describe('is', () => {
    it('must hold for a node its grammar prints', () => {
      expect(Exposed.found(DIGIT).is(digit('7'))).toBe(true);
    });

    it('must not hold for a node of its target its grammar cannot print', () => {
      expect(Exposed.found(DIGIT).is(digit('x'))).toBe(false);
    });
  });

  describe('parse', () => {
    it('must parse by its grammar', () => {
      expect(Exposed.found(DIGIT).parse('7')).toEqual(
        Exposed.found(DIGIT).grammar().parse('7')
      );
      expect(Exposed.found(DIGIT).parse('x').ok()).toBe(false);
    });
  });

  describe('preset', () => {
    it('must preset by its grammar', () => {
      const found = Exposed.found(DIGIT);

      expect(found[preset]('7')).toEqual(found.grammar()[preset]('7'));
    });
  });
});
