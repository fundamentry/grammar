import { describe, expect, it } from 'vitest';

import { PartialIso } from '@fundamentry/category';
import { Range } from '@fundamentry/range';
import { NonNegativeInteger } from '@fundamentry/scalar';

import { Named } from '#project/expectation';
import { type Character } from '#project/tree';

import { type Expression } from './Expression.js';
import { Repetition } from './Repetition.js';
import { Terminal } from './Terminal.js';

const element = new Terminal(
  PartialIso.id<Character>(),
  new Named('a literal')
);

describe('Repetition', () => {
  describe('constructor', () => {
    it.each([
      Range.open(NonNegativeInteger.of(1), NonNegativeInteger.of(2)),
      Range.lessThan(NonNegativeInteger.of(0)),
    ])("must reject bounds '%s' that contain no count", bounds => {
      expect(() => new Repetition(element, bounds)).toThrow(
        new RangeError(`Invalid repetition bounds: ${String(bounds)}`)
      );
    });
  });

  describe('accept', () => {
    const visitor = new Proxy(
      {} as Expression.Visitor<Character, string, readonly unknown[]>,
      {
        get:
          (_, method) =>
          (...args: unknown[]) => [method, ...args],
      }
    );

    it('must visit as a repetition with its element, bounds and the input', () => {
      const bounds = Range.atLeast(NonNegativeInteger.of(1));
      const input = 'input';

      expect(new Repetition(element, bounds).accept(visitor, input)).toEqual([
        'repetition',
        element,
        bounds,
        input,
      ]);
    });
  });
});
