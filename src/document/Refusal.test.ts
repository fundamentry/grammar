import { assert, describe, expect, it } from 'vitest';

import { type Mismatch } from '#project/mismatch';
import { Rule } from '#project/rule';

import { Refusal } from './Refusal.js';

const DIGIT = new Rule('DIGIT', codec => codec.character(['0', '9']));

const mismatch = (text: string): Mismatch => {
  const parsed = DIGIT.parse(text);

  assert(!parsed.ok());

  return parsed.error();
};

const digit = (text: string) => {
  const parsed = DIGIT.parse(text);

  assert(parsed.ok());

  return parsed.value();
};

describe('Refusal', () => {
  describe('stale', () => {
    it('must refuse updates to a tree that does not read the current text', () => {
      expect(String(Refusal.stale())).toBe(
        'Refused the updates: the tree does not read the current text'
      );
    });
  });

  describe('failed', () => {
    it('must refuse an update whose text its grammar does not parse', () => {
      expect(String(Refusal.failed(1, mismatch('x')))).toBe(
        "Refused the update at index 1: Expected DIGIT, got 'x' at offset 0 of the text it wrote"
      );
    });

    it('must refuse an update that would lose other parts', () => {
      expect(String(Refusal.failed(0, [digit('1'), digit('2')]))).toBe(
        "Refused the update at index 0: it would lose '1', '2'"
      );
    });
  });

  describe('equals', () => {
    it('must equal a refusal for the same reason', () => {
      expect(Refusal.stale().equals(Refusal.stale())).toBe(true);
      expect(
        Refusal.failed(1, mismatch('x')).equals(
          Refusal.failed(1, mismatch('x'))
        )
      ).toBe(true);
    });

    it('must not equal a refusal of another update', () => {
      expect(
        Refusal.failed(1, mismatch('x')).equals(
          Refusal.failed(2, mismatch('x'))
        )
      ).toBe(false);
    });

    it('must not equal a refusal for another reason', () => {
      expect(Refusal.stale().equals(Refusal.failed(0, mismatch('x')))).toBe(
        false
      );
    });

    it('must not equal a value that is not a refusal', () => {
      expect(Refusal.stale().equals(String(Refusal.stale()))).toBe(false);
    });
  });
});
