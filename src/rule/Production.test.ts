import { assert, describe, expect, it } from 'vitest';

import { Success } from '@fundamentry/coproduct';

import { members } from '#project/codec';

import { Rule } from './Rule.js';

const DIGIT = new Rule('DIGIT', codec => codec.character(['0', '9']));

const PAIR = new Rule('pair', codec => codec.sequence(DIGIT, DIGIT));

describe('Production', () => {
  describe('in', () => {
    it('must select its nodes in a tree', () => {
      const pair = PAIR.parse('12');

      assert(pair.ok());
      expect(DIGIT.in(pair.value()).values().map(String).toArray()).toEqual([
        '1',
        '2',
      ]);
    });
  });

  describe('reach', () => {
    it('must reach its nodes as the grammar finds them', () => {
      const pair = PAIR.parse('12');

      assert(pair.ok());

      const second = PAIR.restricted(['0', '5'])
        .in(pair.value())
        .elements()
        .at(1)
        .to(DIGIT);

      expect(second.set('3').map(String)).toEqual(new Success('13'));
      expect(second.set('7').ok()).toBe(false);
    });
  });

  describe('members', () => {
    it('must be its own member', () => {
      expect(DIGIT[members]()).toEqual([DIGIT]);
    });
  });
});
