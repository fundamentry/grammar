import { describe, expect, it } from 'vitest';

import { UnicodeScalarValue } from '@fundamentry/scalar';

import { Character } from './Character.js';
import { Option } from './Option.js';

const A = UnicodeScalarValue.of('a');
const B = UnicodeScalarValue.of('b');

describe('Character', () => {
  describe('codePoint', () => {
    it('must return the code point passed to the constructor', () => {
      expect(new Character(A).codePoint()).toBe(A);
    });
  });

  describe('map', () => {
    it('must return itself, having no children to transform', () => {
      const character = new Character(A);

      expect(character.map()).toBe(character);
    });
  });

  describe('children', () => {
    it('must have no children', () => {
      expect(new Character(A).children()).toEqual([]);
    });
  });

  describe('equals', () => {
    it('must equal a character of an equal code point', () => {
      expect(
        new Character(A).equals(new Character(UnicodeScalarValue.of('a')))
      ).toBe(true);
    });

    it('must not equal a character of a different code point', () => {
      expect(new Character(A).equals(new Character(B))).toBe(false);
    });

    it.each([
      ['its code point', A],
      ['a different kind of node', new Option(new Character(A))],
      ['undefined', undefined],
    ])('must not equal %s', (_, other) => {
      expect(new Character(A).equals(other)).toBe(false);
    });
  });

  describe('toString', () => {
    it('must print its code point', () => {
      expect(new Character(A).toString()).toBe('a');
    });
  });
});
