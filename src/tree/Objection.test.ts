import { describe, expect, it } from 'vitest';

import { CodePoint } from '@fundamentry/scalar';

import { Character } from './Character.js';
import { Loss } from './Loss.js';
import { Omission } from './Omission.js';

const A = new Character(CodePoint.of('a'));

describe('Objection', () => {
  describe('equals', () => {
    it('must not equal an objection of another kind with equal nodes', () => {
      expect(new Omission([A]).equals(new Loss([A]))).toBe(false);
      expect(new Loss([A]).equals(new Omission([A]))).toBe(false);
    });
  });
});
