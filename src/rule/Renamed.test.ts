import { assert, describe, expect, expectTypeOf, it } from 'vitest';

import { type Codec } from '#project/codec';
import { type Node } from '#project/tree';

import { Rule } from './Rule.js';

const DIGIT = new Rule('DIGIT', codec => codec.character(['0', '9']));

const ALPHA = new Rule('ALPHA', codec => codec.character(['a', 'z']));

const PAIR = new Rule('pair', codec => codec.sequence(ALPHA, DIGIT));

const LIST = new Rule('list', codec =>
  codec.list(PAIR, codec.literal(','), PAIR).many()
);

const parsed = <T extends Node>(codec: Codec<T>, input: string): T => {
  const result = codec.parse(input);

  assert(result.ok());

  return result.value();
};

describe('Renamed', () => {
  describe('name', () => {
    it('must be the name it was given', () => {
      expect(PAIR.as('entry').name()).toBe('entry');
      expectTypeOf(PAIR.as('entry').name()).toEqualTypeOf<'entry'>();
    });
  });

  describe('rule', () => {
    it('must stand for the rule it renames', () => {
      expect(PAIR.as('entry').rule()).toBe(PAIR);
      expect(PAIR.as('entry').restricted(['a', 'm']).rule()).toBe(PAIR);
    });
  });

  describe('is', () => {
    it('must hold for the nodes of the rule it renames', () => {
      expect(PAIR.as('entry').is(parsed(PAIR, 'a1'))).toBe(true);
      expect(PAIR.as('entry').is(parsed(DIGIT, '1'))).toBe(false);
    });
  });

  describe('parse', () => {
    it('must parse the nodes of the rule it renames', () => {
      const pair = PAIR.as('entry').parse('a1');

      assert(pair.ok());
      expect(PAIR.is(pair.value())).toBe(true);
    });
  });

  describe('restricted', () => {
    it('must keep its name and restrict the rule it renames', () => {
      const restricted = PAIR.as('entry').restricted(['a', 'm'], ['0', '9']);

      expect(restricted.name()).toBe('entry');
      expect(restricted.parse('a1').ok()).toBe(true);
      expect(restricted.parse('z1').ok()).toBe(false);
    });

    it('must keep the restrictions it had', () => {
      const restricted = PAIR.as('entry')
        .restricted(['a', 'm'], ['0', '9'])
        .restricted(['h', 'z'], ['0', '9']);

      expect(restricted.parse('h1').ok()).toBe(true);
      expect(restricted.parse('a1').ok()).toBe(false);
      expect(restricted.parse('z1').ok()).toBe(false);
    });
  });

  describe('in', () => {
    it('must select the nodes of the rule it renames', () => {
      expect(
        PAIR.as('entry')
          .in(parsed(LIST, 'a1,b2'))
          .map(String)
          .values()
          .toArray()
      ).toEqual(['a1', 'b2']);
    });

    it('must reach into the elements of the rule it renames', () => {
      const set = PAIR.as('entry')
        .in(parsed(PAIR, 'a1'))
        .elements()
        .at(1)
        .set('2');

      assert(set.ok());
      expect(String(set.value())).toBe('a2');
    });

    it('must go by its name where no route leads to it', () => {
      const DIGITS = new Rule('digits', () => DIGIT.many());

      expect(() => DIGITS.in(parsed(DIGITS, '1')).to(PAIR.as('entry'))).toThrow(
        new RangeError('0 routes lead to entry')
      );
    });
  });
});
