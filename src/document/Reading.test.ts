import { assert, describe, expect, it } from 'vitest';

import { Failure, Success } from '@fundamentry/coproduct';

import { type Mismatch } from '#project/mismatch';
import { Rule } from '#project/rule';

import { Reading } from './Reading.js';

const DIGIT = new Rule('DIGIT', codec => codec.character(['0', '9']));

const NUMBER = new Rule('number', () => DIGIT.oneOrMore());

type Number = Rule.Value<typeof NUMBER>;

const tree = (text: string): Number => {
  const parsed = NUMBER.parse(text);

  assert(parsed.ok());

  return parsed.value();
};

const mismatch = (text: string): Mismatch => {
  const parsed = NUMBER.parse(text);

  assert(!parsed.ok());

  return parsed.error();
};

describe('Reading', () => {
  describe('tree', () => {
    it('must return the tree it was read as', () => {
      expect(new Reading(tree('42')).tree()).toEqual(tree('42'));
    });
  });

  describe('diagnostics', () => {
    it('must report nothing by default', () => {
      expect(new Reading(tree('42')).diagnostics()).toEqual([]);
    });

    it('must return the diagnostics it was read with', () => {
      expect(new Reading(tree('42'), [mismatch('4x')]).diagnostics()).toEqual([
        mismatch('4x'),
      ]);
    });
  });

  describe('next', () => {
    it('must take the tree of a successful parse', () => {
      expect(
        new Reading(tree('42')).next(new Success(tree('43'))).tree()
      ).toEqual(tree('43'));
    });

    it('must drop the diagnostics of the last parse when the next succeeds', () => {
      expect(
        new Reading(tree('42'), [mismatch('4x')])
          .next(new Success(tree('43')))
          .diagnostics()
      ).toEqual([]);
    });

    it('must keep its tree when the next parse fails', () => {
      expect(
        new Reading(tree('42')).next(new Failure(mismatch('4x'))).tree()
      ).toEqual(tree('42'));
    });

    it('must report only the mismatch of the next parse when it fails', () => {
      expect(
        new Reading(tree('42'), [mismatch('4x')])
          .next(new Failure(mismatch('x')))
          .diagnostics()
      ).toEqual([mismatch('x')]);
    });
  });

  describe('equals', () => {
    it('must equal a reading of the same tree with the same diagnostics', () => {
      expect(
        new Reading(tree('42'), [mismatch('4x')]).equals(
          new Reading(tree('42'), [mismatch('4x')])
        )
      ).toBe(true);
    });

    it('must not equal a reading of another tree', () => {
      expect(new Reading(tree('42')).equals(new Reading(tree('43')))).toBe(
        false
      );
    });

    it('must not equal a reading with more diagnostics', () => {
      expect(
        new Reading(tree('42')).equals(
          new Reading(tree('42'), [mismatch('4x')])
        )
      ).toBe(false);
    });

    it('must not equal a reading with other diagnostics', () => {
      expect(
        new Reading(tree('42'), [mismatch('4x')]).equals(
          new Reading(tree('42'), [mismatch('x')])
        )
      ).toBe(false);
    });

    it('must not equal a value that is not a reading', () => {
      expect(new Reading(tree('42')).equals(tree('42'))).toBe(false);
    });
  });

  describe('toString', () => {
    it('must render a reading as its tree followed by its diagnostics', () => {
      expect(String(new Reading(tree('42'), [mismatch('4x')]))).toBe(
        `42\n${String(mismatch('4x'))}`
      );
    });
  });
});
