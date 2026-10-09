import { describe, expect, it } from 'vitest';

import { Range } from '@fundamentry/range';
import { Integer } from '@fundamentry/scalar';

import { Edit } from './Edit.js';

const at = (value: number): Integer => Integer.of(value);

describe('Edit', () => {
  describe('apply', () => {
    it('must replace the code points within its range', () => {
      expect(new Edit(Range.closedOpen(at(1), at(3)), 'x').apply('1234')).toBe(
        '1x4'
      );
    });

    it('must replace the code points at both closed bounds', () => {
      expect(new Edit(Range.closed(at(1), at(2)), 'x').apply('1234')).toBe(
        '1x4'
      );
    });

    it('must insert its text where its range is empty', () => {
      expect(new Edit(Range.closedOpen(at(2), at(2)), 'x').apply('1234')).toBe(
        '12x34'
      );
    });

    it('must replace from the start when its range has no lower bound', () => {
      expect(new Edit(Range.lessThan(at(2)), 'x').apply('1234')).toBe('x34');
    });

    it('must replace to the end when its range has no upper bound', () => {
      expect(new Edit(Range.atLeast(at(2)), 'x').apply('1234')).toBe('12x');
    });

    it('must replace only the code points within the text when its range runs past the end', () => {
      expect(new Edit(Range.closedOpen(at(2), at(8)), 'x').apply('1234')).toBe(
        '12x'
      );
    });

    it('must append its text when its range starts past the end', () => {
      expect(new Edit(Range.closedOpen(at(6), at(8)), 'x').apply('1234')).toBe(
        '1234x'
      );
    });

    it('must replace only the code points within the text when its range starts before the start', () => {
      expect(new Edit(Range.closedOpen(at(-1), at(1)), 'x').apply('1234')).toBe(
        'x234'
      );
    });

    it('must prepend its text when its range ends before the start', () => {
      expect(
        new Edit(Range.closedOpen(at(-3), at(-1)), 'x').apply('1234')
      ).toBe('x1234');
    });

    it('must count code points rather than code units', () => {
      expect(new Edit(Range.closedOpen(at(1), at(2)), 'x').apply('😀12')).toBe(
        '😀x2'
      );
    });
  });

  describe('equals', () => {
    it('must equal an edit of the same code points with the same text', () => {
      expect(
        new Edit(Range.closed(at(1), at(2)), 'x').equals(
          new Edit(Range.closedOpen(at(1), at(3)), 'x')
        )
      ).toBe(true);
    });

    it('must not equal an edit of other code points', () => {
      expect(
        new Edit(Range.closed(at(1), at(2)), 'x').equals(
          new Edit(Range.closed(at(1), at(3)), 'x')
        )
      ).toBe(false);
    });

    it('must not equal an edit with other text', () => {
      expect(
        new Edit(Range.closed(at(1), at(2)), 'x').equals(
          new Edit(Range.closed(at(1), at(2)), 'y')
        )
      ).toBe(false);
    });

    it('must not equal a value that is not an edit', () => {
      expect(new Edit(Range.closed(at(1), at(2)), 'x').equals('x')).toBe(false);
    });
  });

  describe('toString', () => {
    it('must render an edit as its range and quoted text', () => {
      expect(String(new Edit(Range.closed(at(1), at(2)), 'x'))).toBe(
        '[1..3) "x"'
      );
    });
  });
});
