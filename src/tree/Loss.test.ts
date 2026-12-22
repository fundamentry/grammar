import { describe, expect, it } from 'vitest';

import { UnicodeScalarValue } from '@fundamentry/scalar';

import { Character } from './Character.js';
import { Loss } from './Loss.js';

const A = new Character(UnicodeScalarValue.of('a'));
const B = new Character(UnicodeScalarValue.of('b'));

describe('Loss', () => {
  describe('nodes', () => {
    it('must return the nodes a removal would also remove', () => {
      expect(new Loss([A, B]).nodes()).toEqual([A, B]);
    });
  });

  describe('equals', () => {
    it('must equal a value with equal nodes', () => {
      expect(new Loss([A, B]).equals(new Loss([A, B]))).toBe(true);
    });

    it('must not equal a value with other nodes', () => {
      expect(new Loss([A, B]).equals(new Loss([A, A]))).toBe(false);
    });

    it('must not equal a value with more nodes', () => {
      expect(new Loss([A]).equals(new Loss([A, B]))).toBe(false);
    });

    it('must not equal something that is not a value of its class', () => {
      expect(new Loss([A]).equals([A])).toBe(false);
    });
  });

  describe('toString', () => {
    it('must name the node a removal would also remove', () => {
      expect(String(new Loss([A]))).toBe("Would also remove 'a'");
    });

    it('must list the nodes a removal would also remove', () => {
      expect(String(new Loss([A, B]))).toBe("Would also remove 'a' and 'b'");
    });
  });
});
