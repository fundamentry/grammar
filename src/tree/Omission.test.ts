import { describe, expect, it } from 'vitest';

import { UnicodeScalarValue } from '@fundamentry/scalar';

import { Character } from './Character.js';
import { Omission } from './Omission.js';

const A = new Character(UnicodeScalarValue.of('a'));
const B = new Character(UnicodeScalarValue.of('b'));

describe('Omission', () => {
  describe('nodes', () => {
    it('must return the nodes that cannot be removed', () => {
      expect(new Omission([A, B]).nodes()).toEqual([A, B]);
    });
  });

  describe('equals', () => {
    it('must equal a value with equal nodes', () => {
      expect(new Omission([A, B]).equals(new Omission([A, B]))).toBe(true);
    });

    it('must not equal a value with other nodes', () => {
      expect(new Omission([A, B]).equals(new Omission([A, A]))).toBe(false);
    });

    it('must not equal a value with more nodes', () => {
      expect(new Omission([A]).equals(new Omission([A, B]))).toBe(false);
    });

    it('must not equal something that is not a value of its class', () => {
      expect(new Omission([A]).equals([A])).toBe(false);
    });
  });

  describe('toString', () => {
    it('must name the node that cannot be removed', () => {
      expect(String(new Omission([A]))).toBe("Cannot omit 'a'");
    });

    it('must list the nodes that cannot be removed', () => {
      expect(String(new Omission([A, B]))).toBe("Cannot omit 'a' and 'b'");
    });
  });
});
