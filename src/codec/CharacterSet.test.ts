import { describe, expect, it } from 'vitest';

import { Range, RangeSet } from '@fundamentry/range';
import { CodePoint } from '@fundamentry/scalar';

import { CharacterSet } from './CharacterSet.js';

describe('CharacterSet', () => {
  describe('ranges', () => {
    it('must hold a character given as text', () => {
      const set = new CharacterSet(['a']);

      expect(set.ranges()).toEqual(
        RangeSet.of(Range.singleton(CodePoint.of('a')))
      );
    });

    it('must hold a character given as a number', () => {
      const set = new CharacterSet([0x61]);

      expect(set.ranges()).toEqual(
        RangeSet.of(Range.singleton(CodePoint.of('a')))
      );
    });

    it('must hold a character given as a code point', () => {
      const set = new CharacterSet([CodePoint.of('a')]);

      expect(set.ranges()).toEqual(
        RangeSet.of(Range.singleton(CodePoint.of('a')))
      );
    });

    it('must hold the characters between bounds', () => {
      const set = new CharacterSet([['a', 0x7a]]);

      expect(set.ranges()).toEqual(
        RangeSet.of(Range.closed(CodePoint.of('a'), CodePoint.of('z')))
      );
    });

    it('must hold the characters of a set', () => {
      const ranges = RangeSet.of(
        Range.singleton(CodePoint.of('a')),
        Range.singleton(CodePoint.of('z'))
      );

      const set = new CharacterSet([ranges]);

      expect(set.ranges()).toEqual(ranges);
    });

    it('must join its members', () => {
      const set = new CharacterSet(['a', ['b', 'c'], 'x']);

      expect(set.ranges()).toEqual(
        RangeSet.of(
          Range.closed(CodePoint.of('a'), CodePoint.of('c')),
          Range.singleton(CodePoint.of('x'))
        )
      );
    });

    it('must hold nothing without members', () => {
      const set = new CharacterSet([]);

      expect(set.ranges().isEmpty()).toBe(true);
    });
  });
});
