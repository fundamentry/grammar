import { assert, describe, expect, expectTypeOf, it } from 'vitest';

import { Success } from '@fundamentry/coproduct';

import { members, preset } from '#project/codec';

import { Rule } from './Rule.js';
import { enclose, type Selection } from './Selection.js';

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

  describe('path', () => {
    it('must select its nodes in any tree it is put in', () => {
      const digits = DIGIT.path();
      const first = PAIR.parse('12');
      const second = PAIR.parse('34');

      assert(first.ok());
      assert(second.ok());
      expect(digits.in(first.value()).values().map(String).toArray()).toEqual([
        '1',
        '2',
      ]);
      expect(digits.in(second.value()).values().map(String).toArray()).toEqual([
        '3',
        '4',
      ]);
    });

    it('must be a path to its nodes', () => {
      expectTypeOf(DIGIT.path()).toEqualTypeOf<
        Selection.Path<Rule.Value<typeof DIGIT>>
      >();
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

  describe('enclose', () => {
    it('must be as the grammar has it where it occurs', () => {
      const enclosed = DIGIT[enclose](PAIR.restricted(['0', '5']));

      expect(enclosed.parse('3').ok()).toBe(true);
      expect(enclosed.parse('7').ok()).toBe(false);
    });

    it('must be itself where it does not occur', () => {
      expect(PAIR[enclose](DIGIT)).toBe(PAIR);
    });
  });

  describe('preset', () => {
    it('must preset its rule wherever a grammar has it', () => {
      expect(DIGIT.restricted(['0', '5'])[preset]('3')).toEqual(
        new Map([[DIGIT, { text: '3' }]])
      );
    });
  });

  describe('members', () => {
    it('must be its own member', () => {
      expect(DIGIT[members]()).toEqual([DIGIT]);
    });
  });
});
