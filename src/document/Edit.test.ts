import { describe, expect, it } from 'vitest';

import { Range } from '@fundamentry/range';
import { Integer } from '@fundamentry/scalar';
import { Comparable } from '@fundamentry/trait';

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

  describe('within', () => {
    it('must keep a range that lies within the text', () => {
      expect(
        new Edit(Range.closedOpen(at(1), at(3)), 'x').within('1234')
      ).toEqual(new Edit(Range.closedOpen(at(1), at(3)), 'x'));
    });

    it('must narrow a range to the code points of the text', () => {
      expect(
        new Edit(Range.closedOpen(at(-1), at(8)), 'x').within('1234')
      ).toEqual(new Edit(Range.closedOpen(at(0), at(4)), 'x'));
    });

    it('must move a range past the end to an insertion at the end', () => {
      expect(
        new Edit(Range.closedOpen(at(6), at(8)), 'x').within('1234')
      ).toEqual(new Edit(Range.closedOpen(at(4), at(4)), 'x'));
    });
  });

  describe('conflicts', () => {
    it.each([
      [
        'ranges that overlap',
        Range.closedOpen(at(1), at(3)),
        Range.closedOpen(at(2), at(4)),
      ],
      [
        'the same range',
        Range.closedOpen(at(1), at(3)),
        Range.closedOpen(at(1), at(3)),
      ],
      [
        'an insertion inside a replaced range',
        Range.closedOpen(at(1), at(3)),
        Range.closedOpen(at(2), at(2)),
      ],
      [
        'a range with no upper bound and a range after its start',
        Range.atLeast(at(2)),
        Range.closedOpen(at(5), at(6)),
      ],
    ])('must conflict for %s', (_, first, second) => {
      expect(new Edit(first, 'x').conflicts(new Edit(second, 'y'))).toBe(true);
      expect(new Edit(second, 'y').conflicts(new Edit(first, 'x'))).toBe(true);
    });

    it.each([
      [
        'ranges that touch',
        Range.closedOpen(at(0), at(2)),
        Range.closedOpen(at(2), at(4)),
      ],
      [
        'insertions at the same place',
        Range.closedOpen(at(2), at(2)),
        Range.closedOpen(at(2), at(2)),
      ],
      [
        'an insertion where a replaced range starts',
        Range.closedOpen(at(1), at(1)),
        Range.closedOpen(at(1), at(3)),
      ],
      [
        'an insertion where a replaced range ends',
        Range.closedOpen(at(3), at(3)),
        Range.closedOpen(at(1), at(3)),
      ],
    ])('must not conflict for %s', (_, first, second) => {
      expect(new Edit(first, 'x').conflicts(new Edit(second, 'y'))).toBe(false);
      expect(new Edit(second, 'y').conflicts(new Edit(first, 'x'))).toBe(false);
    });
  });

  describe('compareTo', () => {
    it('must order edits by where their ranges start', () => {
      expect(
        new Edit(Range.closedOpen(at(1), at(3)), 'x').compareTo(
          new Edit(Range.closedOpen(at(2), at(3)), 'x')
        )
      ).toBeLessThan(0);
    });

    it('must order an insertion before a replacement that starts at the same place', () => {
      expect(
        new Edit(Range.closedOpen(at(2), at(4)), 'x').compareTo(
          new Edit(Range.closedOpen(at(2), at(2)), 'x')
        )
      ).toBeGreaterThan(0);
    });

    it('must order edits of the same range alike whatever their text', () => {
      expect(
        new Edit(Range.closedOpen(at(2), at(2)), 'x').compareTo(
          new Edit(Range.closedOpen(at(2), at(2)), 'y')
        )
      ).toBe(0);
    });
  });

  describe('[Comparable.symbol]', () => {
    it('must order edits by where their ranges start', () => {
      expect(
        new Edit(Range.closedOpen(at(1), at(3)), 'x')[Comparable.symbol](
          new Edit(Range.closedOpen(at(2), at(3)), 'x')
        )
      ).toBeLessThan(0);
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
