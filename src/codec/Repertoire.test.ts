import { describe, expect, it } from 'vitest';

import { PartialIso } from '@fundamentry/category';
import { Success } from '@fundamentry/coproduct';
import { Range, RangeSet } from '@fundamentry/range';
import { NonNegativeInteger, UnicodeScalarValue } from '@fundamentry/scalar';

import { Characters, Named } from '#project/expectation';
import {
  Alternation,
  Concatenation,
  type Expression,
  Label,
  Optional,
  Reference,
  Repetition,
  Rule,
  Separated,
  Terminal,
} from '#project/expression';
import { Character } from '#project/tree';

import { Repertoire } from './Repertoire.js';

const conversion = PartialIso.of<UnicodeScalarValue, Character, string, string>(
  codePoint => new Success(new Character(codePoint)),
  character => new Success(character.codePoint())
);

const between = (from: string, to: string) =>
  RangeSet.of(
    Range.closed(UnicodeScalarValue.of(from), UnicodeScalarValue.of(to))
  );

const characters = (from: string, to: string) =>
  new Terminal(conversion, new Characters(between(from, to)));

const letters = characters('a', 'z');

const digits = characters('0', '9');

const many = Range.atLeast(NonNegativeInteger.of(0));

const LETTER = { name: () => 'LETTER' };

const of = (expression: Expression<UnicodeScalarValue>) =>
  new Repertoire().of(expression);

describe('Repertoire', () => {
  describe('of', () => {
    it('must hold the characters of a terminal', () => {
      expect(of(letters)).toEqual(between('a', 'z'));
    });

    it('must hold nothing for a terminal that expects no characters', () => {
      expect(of(new Terminal(conversion, new Named('a letter')))).toEqual(
        RangeSet.empty()
      );
    });

    it('must join the characters of every element of a concatenation', () => {
      expect(of(new Concatenation([letters, digits]))).toEqual(
        between('a', 'z').union(between('0', '9'))
      );
      expect(of(new Concatenation([]))).toEqual(RangeSet.empty());
    });

    it('must join the characters of the alternatives of an alternation', () => {
      expect(of(new Alternation([letters, digits]))).toEqual(
        between('a', 'z').union(between('0', '9'))
      );
    });

    it('must hold the characters of an option and a repetition', () => {
      expect(of(new Optional(letters))).toEqual(between('a', 'z'));
      expect(of(new Repetition(letters, many))).toEqual(between('a', 'z'));
    });

    it('must join the characters of the elements and separators of a list', () => {
      expect(of(new Separated(letters, digits, many))).toEqual(
        between('a', 'z').union(between('0', '9'))
      );
    });

    it('must hold the characters behind a label, a rule and a reference', () => {
      expect(
        of(
          new Label(
            new Rule(new Reference(() => letters), () => LETTER),
            new Named('a letter')
          )
        )
      ).toEqual(between('a', 'z'));
    });

    it('must hold the characters of a rule that refers to itself', () => {
      const loop: Expression<UnicodeScalarValue> = new Rule(
        new Alternation([
          letters,
          new Concatenation([digits, new Reference(() => loop)]),
        ]),
        () => LETTER
      );

      expect(of(loop)).toEqual(between('a', 'z').union(between('0', '9')));
    });
  });
});
