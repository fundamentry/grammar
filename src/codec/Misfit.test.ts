import { describe, expect, it } from 'vitest';

import { Failure, Success } from '@fundamentry/coproduct';
import { UnicodeScalarValue } from '@fundamentry/scalar';

import { Named } from '#project/expectation';
import { Mismatch } from '#project/mismatch';
import { Character } from '#project/tree';

import { Misfit } from './Misfit.js';

const candidate = (name: string, accepts: RegExp): Misfit.Candidate => ({
  name: () => name,
  parse: text =>
    accepts.test(text)
      ? new Success(new Character(UnicodeScalarValue.of(text)))
      : new Failure(new Mismatch(0, [new Named(name)], `'${text}'`)),
});

const DIGIT = candidate('DIGIT', /^\d$/u);

const ALPHA = candidate('ALPHA', /^[a-z]$/u);

describe('Misfit', () => {
  describe('of', () => {
    it('must refuse text the candidate accepts as a misfit of the candidate', () => {
      expect(Misfit.of(ALPHA, 'a')).toEqual(
        new Failure(new Misfit('ALPHA', 'a'))
      );
    });

    it('must refuse text the candidate does not accept as why it refuses it', () => {
      expect(Misfit.of(ALPHA, '!')).toEqual(
        new Failure(new Mismatch(0, [new Named('ALPHA')], "'!'"))
      );
    });
  });

  describe('among', () => {
    it('must refuse text a candidate accepts as a misfit of that candidate', () => {
      const refused = new Mismatch(0, [new Named('DIGIT')], "'a'");

      expect(Misfit.among([DIGIT, ALPHA], 'a', refused)).toEqual(
        new Failure(new Misfit('ALPHA', 'a'))
      );
    });

    it('must refuse text no candidate accepts as why each refuses it', () => {
      const refused = new Mismatch(0, [new Named('DIGIT')], "'!'");

      expect(Misfit.among([DIGIT, ALPHA], '!', refused)).toEqual(
        new Failure(
          new Mismatch(0, [new Named('DIGIT'), new Named('ALPHA')], "'!'")
        )
      );
    });

    it('must keep the mismatch it is given without candidates', () => {
      const refused = new Mismatch(0, [new Named('DIGIT')], "'!'");

      expect(Misfit.among([], '!', refused)).toEqual(new Failure(refused));
    });
  });

  describe('part', () => {
    it('must return the part that accepts the text', () => {
      expect(new Misfit('path', 'x').part()).toBe('path');
    });
  });

  describe('text', () => {
    it('must return the text that does not fit', () => {
      expect(new Misfit('path', 'x').text()).toBe('x');
    });
  });

  describe('equals', () => {
    it('must equal a misfit of the same part and text', () => {
      expect(new Misfit('path', 'x').equals(new Misfit('path', 'x'))).toBe(
        true
      );
    });

    it('must not equal a misfit of another part or text, or anything else', () => {
      expect(new Misfit('path', 'x').equals(new Misfit('host', 'x'))).toBe(
        false
      );
      expect(new Misfit('path', 'x').equals(new Misfit('path', 'y'))).toBe(
        false
      );
      expect(new Misfit('path', 'x').equals('x')).toBe(false);
    });
  });

  describe('toString', () => {
    it('must tell which part cannot be placed with which text', () => {
      expect(String(new Misfit('path', 'x'))).toBe("Cannot place path 'x'");
    });
  });
});
