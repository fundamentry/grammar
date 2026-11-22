import { describe, expect, it } from 'vitest';

import { Failure, Success } from '@fundamentry/coproduct';

import { Displaced } from './Displaced.js';
import { Displacement } from './Displacement.js';

describe('Displaced', () => {
  it('must keep the displacement it reports', () => {
    const displacement = new Displacement('path', 'b');
    const displaced = new Displaced(displacement);

    expect(displaced.displacement()).toBe(displacement);
    expect(displaced.message).toBe("Cannot keep path 'b'");
    expect(displaced).toBeInstanceOf(RangeError);
  });

  describe('caught', () => {
    it('must return what the write returns', () => {
      expect(Displaced.caught(() => new Success(1))).toEqual(new Success(1));
    });

    it('must report the displacement the write is refused for', () => {
      const displacement = new Displacement('path', 'b');

      expect(
        Displaced.caught(() => {
          throw new Displaced(displacement);
        })
      ).toEqual(new Failure(displacement));
    });

    it('must let any other error through', () => {
      const error = new Error('Oops!');

      expect(() =>
        Displaced.caught(() => {
          throw error;
        })
      ).toThrow(error);
    });
  });
});
