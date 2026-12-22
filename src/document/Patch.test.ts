import { describe, expect, it } from 'vitest';

import { Range } from '@fundamentry/range';
import { NonNegativeInteger } from '@fundamentry/scalar';

import { Edit } from './Edit.js';
import { Patch } from './Patch.js';

const edit = (lower: number, upper: number, text: string): Edit =>
  new Edit(
    Range.closedOpen(
      NonNegativeInteger.of(lower),
      NonNegativeInteger.of(upper)
    ),
    text
  );

describe('Patch', () => {
  describe('constructor', () => {
    it('must refuse edits that conflict', () => {
      expect(() => new Patch([edit(1, 3, 'x'), edit(2, 4, 'y')])).toThrow(
        'Edits [1..3) "x" and [2..4) "y" conflict'
      );
    });

    it('must refuse edits that conflict whatever the order they are given in', () => {
      expect(
        () => new Patch([edit(5, 6, 'z'), edit(2, 4, 'y'), edit(0, 3, 'x')])
      ).toThrow('Edits [0..3) "x" and [2..4) "y" conflict');
    });
  });

  describe('apply', () => {
    it('must leave the text as it is without edits', () => {
      expect(new Patch([]).apply('1234')).toBe('1234');
    });

    it('must read the range of every edit in the text before the patch', () => {
      expect(new Patch([edit(0, 1, 'aa'), edit(1, 2, 'b')]).apply('1234')).toBe(
        'aab34'
      );
    });

    it('must apply edits whatever the order they are given in', () => {
      expect(new Patch([edit(1, 2, 'b'), edit(0, 1, 'aa')]).apply('1234')).toBe(
        'aab34'
      );
    });

    it('must keep insertions at the same place in the order they are given in', () => {
      expect(new Patch([edit(2, 2, 'x'), edit(2, 2, 'y')]).apply('1234')).toBe(
        '12xy34'
      );
    });

    it('must insert before a replacement that starts at the same place', () => {
      expect(new Patch([edit(2, 4, 'r'), edit(2, 2, 'i')]).apply('1234')).toBe(
        '12ir'
      );
    });

    it('must clamp every edit to the text before the patch', () => {
      expect(new Patch([edit(3, 6, 'a'), edit(6, 6, 'zz')]).apply('1234')).toBe(
        '123azz'
      );
    });
  });

  describe('equals', () => {
    it('must equal a patch of the same edits given in another order', () => {
      expect(
        new Patch([edit(0, 1, 'a'), edit(2, 3, 'b')]).equals(
          new Patch([edit(2, 3, 'b'), edit(0, 1, 'a')])
        )
      ).toBe(true);
    });

    it('must not equal a patch of other edits', () => {
      expect(
        new Patch([edit(0, 1, 'a')]).equals(new Patch([edit(0, 1, 'b')]))
      ).toBe(false);
    });

    it('must not equal a patch of more edits', () => {
      expect(
        new Patch([edit(0, 1, 'a')]).equals(
          new Patch([edit(0, 1, 'a'), edit(2, 3, 'b')])
        )
      ).toBe(false);
    });

    it('must not equal a value that is not a patch', () => {
      expect(new Patch([]).equals([])).toBe(false);
    });
  });

  describe('toString', () => {
    it('must render a patch as its edits in the order of the text', () => {
      expect(String(new Patch([edit(2, 3, 'b'), edit(0, 1, 'a')]))).toBe(
        '[0..1) "a", [2..3) "b"'
      );
    });
  });
});
