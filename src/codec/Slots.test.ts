import { describe, expect, it } from 'vitest';

import { Absent, Failure, Present, Success } from '@fundamentry/coproduct';
import { UnicodeScalarValue } from '@fundamentry/scalar';

import { Named } from '#project/expectation';
import { type Expression, Reference } from '#project/expression';
import { Character } from '#project/tree';

import { type Defaults, preset } from './Defaults.js';
import { Slots } from './Slots.js';
import { Unbuilt } from './Unbuilt.js';

describe('Slots', () => {
  describe('edit', () => {
    it('must keep a slot whose created value equals its initial one', () => {
      const a = new Character(UnicodeScalarValue.of('a'));

      expect(
        Slots.edit.keeps(a, new Character(UnicodeScalarValue.of('a')))
      ).toBe(true);
    });

    it('must not keep a slot whose created value differs', () => {
      expect(
        Slots.edit.keeps(
          new Character(UnicodeScalarValue.of('b')),
          new Character(UnicodeScalarValue.of('a'))
        )
      ).toBe(false);
    });
  });

  describe('fill', () => {
    it('must not keep a slot, even when its created value equals its initial one', () => {
      const a = new Character(UnicodeScalarValue.of('a'));

      expect(Slots.fill.keeps(a, a)).toBe(false);
    });
  });

  describe('default', () => {
    it('must default a fallback without presets', () => {
      const a = new Character(UnicodeScalarValue.of('a'));
      const fallback = {
        default: (presets: Defaults.Presets) =>
          presets.size === 0
            ? new Success(a)
            : new Failure(new Named('default')),
      };

      expect(Slots.fill.default(fallback)).toEqual(new Success(a));
    });
  });

  describe('unbuilt', () => {
    it('must keep a slot that cannot be built when editing', () => {
      const a = new Character(UnicodeScalarValue.of('a'));

      expect(Slots.edit.unbuilt(a, new Named('digit'))).toBe(a);
    });

    it('must refuse a slot that cannot be built when filling', () => {
      expect(() =>
        Slots.fill.unbuilt(
          new Character(UnicodeScalarValue.of('a')),
          new Named('digit')
        )
      ).toThrow(new Unbuilt(new Named('digit')));
    });

    it('must refuse a slot that cannot be built when filling around presets', () => {
      expect(() =>
        Slots.fill
          .presetting(new Map())
          .unbuilt(
            new Character(UnicodeScalarValue.of('a')),
            new Named('digit')
          )
      ).toThrow(new Unbuilt(new Named('digit')));
    });
  });

  describe('keeping', () => {
    it('must keep no parts unless asked', () => {
      expect(Slots.fill.kept()).toEqual(new Absent());
    });

    it('must keep the parts it is given', () => {
      const parts = [
        { name: () => 'part', is: () => false, [preset]: () => new Map() },
      ];

      expect(Slots.fill.keeping(parts).kept()).toEqual(new Present(parts));
      expect(Slots.fill.keeping(parts).presetting(new Map()).kept()).toEqual(
        new Present(parts)
      );
    });
  });

  describe('presetting', () => {
    it('must default a fallback around the presets', () => {
      const a = new Character(UnicodeScalarValue.of('a'));
      const expression: Expression<UnicodeScalarValue> = new Reference(
        () => expression
      );
      const fallback = {
        default: (presets: Defaults.Presets) =>
          presets.get(expression)?.text === 'a'
            ? new Success(a)
            : new Failure(new Named('default')),
      };

      expect(
        Slots.fill
          .presetting(new Map([[expression, { text: 'a' }]]))
          .default(fallback)
      ).toEqual(new Success(a));
    });

    it('must default a fallback without its presets when they do not fit', () => {
      const a = new Character(UnicodeScalarValue.of('a'));
      const expression: Expression<UnicodeScalarValue> = new Reference(
        () => expression
      );
      const fallback = {
        default: (presets: Defaults.Presets) =>
          presets.size === 0
            ? new Success(a)
            : new Failure(new Named('default')),
      };

      expect(
        Slots.fill
          .presetting(new Map([[expression, { text: 'b' }]]))
          .default(fallback)
      ).toEqual(new Success(a));
    });

    it('must report why the presets do not fit when nothing else does', () => {
      const expression: Expression<UnicodeScalarValue> = new Reference(
        () => expression
      );
      const fallback = {
        default: (presets: Defaults.Presets) =>
          new Failure(new Named(presets.size === 0 ? 'plain' : 'preset')),
      };

      expect(
        Slots.fill
          .presetting(new Map([[expression, { text: 'b' }]]))
          .default(fallback)
      ).toEqual(new Failure(new Named('preset')));
    });

    it('must add to the presets it has', () => {
      const first: Expression<UnicodeScalarValue> = new Reference(() => first);
      const second: Expression<UnicodeScalarValue> = new Reference(
        () => second
      );
      const fallback = {
        default: (presets: Defaults.Presets) =>
          presets.get(first)?.text === 'a' && presets.get(second)?.text === 'b'
            ? new Success(new Character(UnicodeScalarValue.of('a')))
            : new Failure(new Named('default')),
      };

      expect(
        Slots.fill
          .presetting(new Map([[first, { text: 'a' }]]))
          .presetting(new Map([[second, { text: 'b' }]]))
          .default(fallback)
          .ok()
      ).toBe(true);
    });

    it('must keep what the slots keep', () => {
      const a = new Character(UnicodeScalarValue.of('a'));

      expect(Slots.edit.presetting(new Map()).keeps(a, a)).toBe(true);
      expect(Slots.fill.presetting(new Map()).keeps(a, a)).toBe(false);
    });
  });
});
