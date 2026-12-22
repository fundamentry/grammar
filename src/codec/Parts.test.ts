import { describe, expect, it } from 'vitest';

import { PartialIso } from '@fundamentry/category';
import { Success } from '@fundamentry/coproduct';
import { Range, RangeSet } from '@fundamentry/range';
import { NonNegativeInteger, UnicodeScalarValue } from '@fundamentry/scalar';

import { Characters, Named } from '#project/expectation';
import {
  Alternation,
  Concatenation,
  Label,
  Leading,
  Optional,
  Reference,
  Repetition,
  Rule,
  Separated,
  Terminal,
} from '#project/expression';
import { Character } from '#project/tree';

import { Parts } from './Parts.js';

const conversion = PartialIso.of<UnicodeScalarValue, Character, string, string>(
  codePoint => new Success(new Character(codePoint)),
  character => new Success(character.codePoint())
);

const letter = (character: string) =>
  new Terminal(
    conversion,
    new Characters(
      RangeSet.of(Range.singleton(UnicodeScalarValue.of(character)))
    )
  );

describe('Parts', () => {
  describe('from', () => {
    it('must find the parts from the index on', () => {
      const a = letter('a');
      const b = letter('b');

      expect(
        new Parts(
          new Separated(a, b, Range.atLeast(NonNegativeInteger.of(0)))
        ).from(1)
      ).toEqual([b, a]);
    });
  });

  describe('at', () => {
    it('must find the element of a concatenation at the index', () => {
      const b = letter('b');

      expect(new Parts(new Concatenation([letter('a'), b])).at(1)).toBe(b);
    });

    it('must find the alternative of an alternation at the index', () => {
      const b = letter('b');

      expect(new Parts(new Alternation([letter('a'), b])).at(1)).toBe(b);
    });

    it('must find the element of an option', () => {
      const a = letter('a');

      expect(new Parts(new Optional(a)).at(0)).toBe(a);
    });

    it('must find the element of a repetition', () => {
      const a = letter('a');

      expect(
        new Parts(
          new Repetition(a, Range.atLeast(NonNegativeInteger.of(0)))
        ).at(0)
      ).toBe(a);
    });

    it('must find the element and the separator of a list', () => {
      const a = letter('a');
      const b = letter('b');
      const parts = new Parts(
        new Separated(a, b, Range.atLeast(NonNegativeInteger.of(0)))
      );

      expect(parts.at(0)).toBe(a);
      expect(parts.at(1)).toBe(b);
    });

    it('must find the element as the head of a list led by its separator', () => {
      const a = letter('a');

      expect(
        new Parts(
          new Leading(a, letter('b'), Range.atLeast(NonNegativeInteger.of(0)))
        ).at(2)
      ).toBe(a);
    });

    it('must find the head of a list', () => {
      const head = letter('h');

      expect(
        new Parts(
          new Separated(
            letter('a'),
            letter('b'),
            Range.atLeast(NonNegativeInteger.of(1)),
            head
          )
        ).at(2)
      ).toBe(head);
    });

    it('must find the body of a rule', () => {
      const a = letter('a');

      expect(new Parts(new Rule(a, () => ({ name: () => 'A' }))).at(0)).toBe(a);
    });

    it('must see through a label', () => {
      const b = letter('b');

      expect(
        new Parts(
          new Label(new Concatenation([letter('a'), b]), new Named('pair'))
        ).at(1)
      ).toBe(b);
    });

    it('must see through a reference', () => {
      const b = letter('b');

      expect(
        new Parts(new Reference(() => new Concatenation([letter('a'), b]))).at(
          1
        )
      ).toBe(b);
    });

    it('must refuse an index it has no part at', () => {
      expect(() => new Parts(letter('a')).at(0)).toThrow(
        new RangeError('No part at 0')
      );
    });
  });
});
