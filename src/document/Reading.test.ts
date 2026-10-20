import { assert, describe, expect, it, vi } from 'vitest';

import { Absent, Failure, Success } from '@fundamentry/coproduct';

import { type Mismatch } from '#project/mismatch';
import { Rule } from '#project/rule';

import { Reading } from './Reading.js';
import { Refusal } from './Refusal.js';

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
  describe('current', () => {
    it('must read its tree as the current text', () => {
      const reading = Reading.current(tree('42'));

      expect(reading.tree()).toEqual(tree('42'));
      expect(reading.isCurrent()).toBe(true);
      expect(reading.diagnostics()).toEqual([]);
    });
  });

  describe('stale', () => {
    it('must keep its tree and report why the text after it was not read', () => {
      const reading = Reading.stale(tree('42'), mismatch('4x'));

      expect(reading.tree()).toEqual(tree('42'));
      expect(reading.isCurrent()).toBe(false);
      expect(reading.diagnostics()).toEqual([mismatch('4x')]);
    });
  });

  describe('tree', () => {
    it('must return the tree it was read as', () => {
      expect(Reading.current(tree('42')).tree()).toEqual(tree('42'));
    });
  });

  describe('isCurrent', () => {
    it('must hold when its latest read succeeded', () => {
      expect(Reading.current(tree('42')).isCurrent()).toBe(true);
    });

    it('must not hold when its latest read failed', () => {
      expect(Reading.stale(tree('42'), mismatch('4x')).isCurrent()).toBe(false);
    });
  });

  describe('writable', () => {
    it('must hand out its tree when it reads the current text', () => {
      expect(Reading.current(tree('42')).writable()).toEqual(
        new Success(tree('42'))
      );
    });

    it('must refuse writes when its latest read failed', () => {
      expect(Reading.stale(tree('42'), mismatch('4x')).writable()).toEqual(
        new Failure(Refusal.stale())
      );
    });
  });

  describe('diagnostics', () => {
    it('must report nothing when its latest read succeeded', () => {
      expect(Reading.current(tree('42')).diagnostics()).toEqual([]);
    });

    it('must report why its latest read failed', () => {
      expect(Reading.stale(tree('42'), mismatch('4x')).diagnostics()).toEqual([
        mismatch('4x'),
      ]);
    });
  });

  describe('next', () => {
    it('must take the tree of a successful parse', () => {
      expect(
        Reading.current(tree('42'))
          .next(new Success(tree('43')))
          .tree()
      ).toEqual(tree('43'));
    });

    it('must drop the diagnostics of the last parse when the next succeeds', () => {
      expect(
        Reading.stale(tree('42'), mismatch('4x'))
          .next(new Success(tree('43')))
          .diagnostics()
      ).toEqual([]);
    });

    it('must keep its tree when the next parse fails', () => {
      expect(
        Reading.current(tree('42'))
          .next(new Failure(mismatch('4x')))
          .tree()
      ).toEqual(tree('42'));
    });

    it('must report only the mismatch of the next parse when it fails', () => {
      expect(
        Reading.stale(tree('42'), mismatch('4x'))
          .next(new Failure(mismatch('x')))
          .diagnostics()
      ).toEqual([mismatch('x')]);
    });
  });

  describe('checked', () => {
    it('must report nothing when its check finds nothing', () => {
      expect(
        Reading.current(tree('42'))
          .checked(() => new Absent())
          .diagnostics()
      ).toEqual([]);
    });

    it('must leave a reading whose latest read failed as it is', () => {
      const check = vi.fn(() => new Absent());

      expect(Reading.stale(tree('42'), mismatch('4x')).checked(check)).toEqual(
        Reading.stale(tree('42'), mismatch('4x'))
      );
      expect(check).not.toHaveBeenCalled();
    });
  });

  describe('reported', () => {
    it('must keep its tree and whether it is current', () => {
      const reading = Reading.stale(tree('42'), mismatch('4x')).reported(
        Refusal.stale()
      );

      expect(reading.tree()).toEqual(tree('42'));
      expect(reading.isCurrent()).toBe(false);
    });

    it('must report what the latest update reported after why its latest read failed', () => {
      expect(
        Reading.stale(tree('42'), mismatch('4x'))
          .reported(Refusal.stale())
          .diagnostics()
      ).toEqual([mismatch('4x'), Refusal.stale()]);
    });

    it('must drop the report once it reads again', () => {
      expect(
        Reading.current(tree('42'))
          .reported(Refusal.stale())
          .next(new Success(tree('43')))
          .diagnostics()
      ).toEqual([]);
    });
  });

  describe('equals', () => {
    it('must not equal a reading after an update that reported something', () => {
      expect(
        Reading.current(tree('42')).equals(
          Reading.current(tree('42')).reported(Refusal.stale())
        )
      ).toBe(false);
    });

    it('must equal a reading of the same tree with the same diagnostics', () => {
      expect(
        Reading.stale(tree('42'), mismatch('4x')).equals(
          Reading.stale(tree('42'), mismatch('4x'))
        )
      ).toBe(true);
    });

    it('must not equal a reading of another tree', () => {
      expect(
        Reading.current(tree('42')).equals(Reading.current(tree('43')))
      ).toBe(false);
    });

    it('must not equal a reading whose latest read failed', () => {
      expect(
        Reading.current(tree('42')).equals(
          Reading.stale(tree('42'), mismatch('4x'))
        )
      ).toBe(false);
    });

    it('must not equal a reading whose latest read failed otherwise', () => {
      expect(
        Reading.stale(tree('42'), mismatch('4x')).equals(
          Reading.stale(tree('42'), mismatch('x'))
        )
      ).toBe(false);
    });

    it('must not equal a value that is not a reading', () => {
      expect(Reading.current(tree('42')).equals(tree('42'))).toBe(false);
    });
  });

  describe('toString', () => {
    it('must render a reading as its tree followed by its diagnostics', () => {
      expect(String(Reading.stale(tree('42'), mismatch('4x')))).toBe(
        `42\n${String(mismatch('4x'))}`
      );
    });
  });
});
