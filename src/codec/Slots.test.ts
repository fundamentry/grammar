import { describe, expect, it } from 'vitest';

import { Failure, Success } from '@fundamentry/coproduct';
import { CodePoint } from '@fundamentry/scalar';

import { type Expression, Reference } from '#project/expression';
import { Character } from '#project/tree';

import { type Defaults } from './Defaults.js';
import { Slots } from './Slots.js';

describe('Slots', () => {
  describe('edit', () => {
    it('must keep a slot whose created value equals its initial one', () => {
      const a = new Character(CodePoint.of('a'));

      expect(Slots.edit.keeps(a, new Character(CodePoint.of('a')))).toBe(true);
    });

    it('must not keep a slot whose created value differs', () => {
      expect(
        Slots.edit.keeps(
          new Character(CodePoint.of('b')),
          new Character(CodePoint.of('a'))
        )
      ).toBe(false);
    });
  });

  describe('fill', () => {
    it('must not keep a slot, even when its created value equals its initial one', () => {
      const a = new Character(CodePoint.of('a'));

      expect(Slots.fill.keeps(a, a)).toBe(false);
    });
  });

  describe('default', () => {
    it('must default a fallback without presets', () => {
      const a = new Character(CodePoint.of('a'));
      const fallback = {
        default: (presets: Defaults.Presets) =>
          presets.size === 0 ? new Success(a) : new Failure(undefined),
      };

      expect(Slots.fill.default(fallback)).toEqual(new Success(a));
    });
  });

  describe('presetting', () => {
    it('must default a fallback around the presets', () => {
      const a = new Character(CodePoint.of('a'));
      const expression: Expression<CodePoint> = new Reference(() => expression);
      const fallback = {
        default: (presets: Defaults.Presets) =>
          presets.get(expression) === 'a'
            ? new Success(a)
            : new Failure(undefined),
      };

      expect(
        Slots.fill.presetting(new Map([[expression, 'a']])).default(fallback)
      ).toEqual(new Success(a));
    });

    it('must default a fallback without its presets when they do not fit', () => {
      const a = new Character(CodePoint.of('a'));
      const expression: Expression<CodePoint> = new Reference(() => expression);
      const fallback = {
        default: (presets: Defaults.Presets) =>
          presets.size === 0 ? new Success(a) : new Failure(undefined),
      };

      expect(
        Slots.fill.presetting(new Map([[expression, 'b']])).default(fallback)
      ).toEqual(new Success(a));
    });

    it('must keep what the slots keep', () => {
      const a = new Character(CodePoint.of('a'));

      expect(Slots.edit.presetting(new Map()).keeps(a, a)).toBe(true);
      expect(Slots.fill.presetting(new Map()).keeps(a, a)).toBe(false);
    });
  });
});
