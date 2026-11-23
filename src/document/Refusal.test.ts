import { assert, describe, expect, it } from 'vitest';

import { Absent, Present } from '@fundamentry/coproduct';

import { type Mismatch } from '#project/mismatch';
import { Rule } from '#project/rule';
import { Loss, Omission } from '#project/tree';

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
    it('must refuse writes to a tree that does not read the current text', () => {
      expect(String(Refusal.stale())).toBe(
        'Refused: the tree does not read the current text'
      );
    });
  });

  describe('failed', () => {
    it('must refuse an update whose text its grammar does not parse', () => {
      expect(String(Refusal.failed(1, mismatch('x')))).toBe(
        "Refused the update at index 1: Expected DIGIT, got 'x'"
      );
    });

    it('must refuse an update that would omit a part its grammar requires', () => {
      expect(String(Refusal.failed(0, new Omission([digit('1')])))).toBe(
        "Refused the update at index 0: Cannot omit '1'"
      );
    });

    it('must refuse an update that would lose other parts', () => {
      expect(
        String(Refusal.failed(0, new Loss([digit('1'), digit('2')])))
      ).toBe("Refused the update at index 0: Would also remove '1' and '2'");
    });
  });

  describe('of a reason of the caller', () => {
    it('must keep the reason as it is', () => {
      const reason = { toString: () => 'Missing part' };

      expect(Refusal.failed(3, reason).reason()).toEqual(new Present(reason));
    });

    it('must refuse the update for that reason', () => {
      expect(
        String(Refusal.failed(3, { toString: () => 'Missing part' }))
      ).toBe('Refused the update at index 3: Missing part');
    });
  });

  describe('index', () => {
    it('must have no index when it refuses a stale tree', () => {
      expect(Refusal.stale().index()).toEqual(new Absent());
    });

    it('must give the index of the update it refuses', () => {
      expect(Refusal.failed(2, mismatch('x')).index()).toEqual(new Present(2));
    });
  });

  describe('reason', () => {
    it('must have no reason when it refuses a stale tree', () => {
      expect(Refusal.stale().reason()).toEqual(new Absent());
    });

    it('must give the mismatch of an update whose text does not parse', () => {
      expect(Refusal.failed(1, mismatch('x')).reason()).toEqual(
        new Present(mismatch('x'))
      );
    });

    it('must give the parts an update would lose', () => {
      expect(
        Refusal.failed(0, new Loss([digit('1'), digit('2')])).reason()
      ).toEqual(new Present(new Loss([digit('1'), digit('2')])));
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
