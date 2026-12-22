import { describe, expect, it } from 'vitest';

import { PartialIso } from '@fundamentry/category';
import { Success } from '@fundamentry/coproduct';
import { Range, RangeSet } from '@fundamentry/range';
import { NonNegativeInteger, UnicodeScalarValue } from '@fundamentry/scalar';

import { Characters, Named } from '#project/expectation';
import { Character } from '#project/tree';

import { Alternation } from './Alternation.js';
import { Concatenation } from './Concatenation.js';
import { type Expression } from './Expression.js';
import { Label } from './Label.js';
import { Optional } from './Optional.js';
import { Productivity } from './Productivity.js';
import { Reference } from './Reference.js';
import { Repetition } from './Repetition.js';
import { Rule } from './Rule.js';
import { Separated } from './Separated.js';
import { Terminal } from './Terminal.js';

const conversion = PartialIso.of<UnicodeScalarValue, Character, string, string>(
  token => new Success(new Character(token)),
  value => new Success(value.codePoint())
);

const characters = (...ranges: readonly Range<UnicodeScalarValue>[]) =>
  new Terminal(conversion, new Characters(RangeSet.from(ranges)));

const letter = (character: string) =>
  characters(Range.singleton(UnicodeScalarValue.of(character)));

const NOTHING = characters();

const named = (name: string) => {
  const identity = { name: () => name };

  return () => identity;
};

const holds = (expression: Expression<UnicodeScalarValue>) =>
  new Productivity(expression).holds(expression);

describe('Productivity', () => {
  describe('terminal', () => {
    it('must hold for a terminal of some characters', () => {
      expect(holds(letter('a'))).toBe(true);
    });

    it('must not hold for a terminal of no characters', () => {
      expect(holds(NOTHING)).toBe(false);
    });

    it('must hold for a terminal it cannot spell out', () => {
      expect(holds(new Terminal(conversion, new Named('a digit')))).toBe(true);
    });
  });

  describe('concatenation', () => {
    it('must hold only when every element holds', () => {
      expect(holds(new Concatenation([letter('a'), letter('b')]))).toBe(true);
      expect(holds(new Concatenation([letter('a'), NOTHING]))).toBe(false);
    });
  });

  describe('alternation', () => {
    it('must hold when any alternative holds', () => {
      expect(holds(new Alternation([NOTHING, letter('a')]))).toBe(true);
      expect(holds(new Alternation([NOTHING, NOTHING]))).toBe(false);
    });
  });

  describe('optional', () => {
    it('must hold even when its element does not', () => {
      expect(holds(new Optional(NOTHING))).toBe(true);
    });
  });

  describe('repetition', () => {
    it('must hold when its element holds', () => {
      expect(
        holds(
          new Repetition(letter('a'), Range.atLeast(NonNegativeInteger.of(1)))
        )
      ).toBe(true);
    });

    it('must hold for an element that does not only when it may repeat no times', () => {
      expect(
        holds(new Repetition(NOTHING, Range.atLeast(NonNegativeInteger.of(0))))
      ).toBe(true);
      expect(
        holds(new Repetition(NOTHING, Range.atLeast(NonNegativeInteger.of(1))))
      ).toBe(false);
    });
  });

  describe('separated', () => {
    it('must hold as its expansion does', () => {
      const once = Range.singleton(NonNegativeInteger.of(1));

      expect(holds(new Separated(letter('a'), letter(','), once))).toBe(true);
      expect(holds(new Separated(NOTHING, letter(','), once))).toBe(false);
    });
  });

  describe('label', () => {
    it('must hold as its element does', () => {
      expect(holds(new Label(letter('a'), new Named('a')))).toBe(true);
      expect(holds(new Label(NOTHING, new Named('nothing')))).toBe(false);
    });
  });

  describe('rule', () => {
    it('must hold for a rule whose body holds', () => {
      const A = new Rule(letter('a'), named('A'));

      expect(holds(A)).toBe(true);
      expect(holds(new Rule(NOTHING, named('NONE')))).toBe(false);
    });

    it('must hold for a rule that names itself anew each time', () => {
      const A = new Rule(letter('a'), () => ({ name: () => 'A' }));

      expect(holds(new Concatenation([A, A]))).toBe(true);
    });

    it('must find a rule wherever it is used', () => {
      const A = new Rule(letter('a'), named('A'));
      const root = new Optional(A);

      expect(new Productivity(root).holds(A)).toBe(true);
    });

    it('must find a rule used only by a rule that does not hold', () => {
      const A = new Rule(letter('a'), named('A'));
      const B = new Rule(new Concatenation([NOTHING, A]), named('B'));

      expect(new Productivity(new Optional(B)).holds(A)).toBe(true);
    });

    it('must hold for a rule that recurs and can also stop', () => {
      const grammar: { readonly digits: Expression<UnicodeScalarValue> } = {
        digits: new Rule(
          new Alternation([
            new Concatenation([
              letter('0'),
              new Reference(() => grammar.digits),
            ]),
            letter('0'),
          ]),
          named('DIGITS')
        ),
      };

      expect(holds(grammar.digits)).toBe(true);
    });

    it('must not hold for a rule that can only recur', () => {
      const grammar: { readonly endless: Expression<UnicodeScalarValue> } = {
        endless: new Rule(
          new Concatenation([
            letter('0'),
            new Reference(() => grammar.endless),
          ]),
          named('ENDLESS')
        ),
      };

      expect(holds(grammar.endless)).toBe(false);
    });

    it('must hold for a rule that holds only through a rule using it', () => {
      const grammar: {
        readonly first: Expression<UnicodeScalarValue>;
        readonly second: Expression<UnicodeScalarValue>;
      } = {
        first: new Rule(
          new Concatenation([new Reference(() => grammar.second), letter('y')]),
          named('FIRST')
        ),
        second: new Rule(
          new Alternation([new Reference(() => grammar.first), letter('x')]),
          named('SECOND')
        ),
      };

      expect(holds(grammar.first)).toBe(true);
    });
  });

  describe('reference', () => {
    it('must hold as its target does', () => {
      expect(holds(new Reference(() => letter('a')))).toBe(true);
    });

    it('must not hold for a production that refers to itself outside a rule', () => {
      const grammar: { readonly endless: Expression<UnicodeScalarValue> } = {
        endless: new Concatenation([
          letter('0'),
          new Reference(() => grammar.endless),
        ]),
      };

      expect(holds(grammar.endless)).toBe(false);
    });
  });
});
