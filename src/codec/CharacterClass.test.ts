import { describe, expect, it } from 'vitest';

import { PartialIso } from '@fundamentry/category';
import { Absent, Present, Success } from '@fundamentry/coproduct';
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

import { CharacterClass } from './CharacterClass.js';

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
  new CharacterClass().of(expression);

describe('CharacterClass', () => {
  describe('of', () => {
    it('must hold the characters of a terminal', () => {
      expect(of(letters)).toEqual(new Present(between('a', 'z')));
    });

    it('must hold nothing for a terminal that expects no characters', () => {
      expect(of(new Terminal(conversion, new Named('a letter')))).toEqual(
        new Absent()
      );
    });

    it('must hold the characters of the only element of a concatenation', () => {
      expect(of(new Concatenation([letters]))).toEqual(
        new Present(between('a', 'z'))
      );
    });

    it('must hold nothing for a concatenation of other than one element', () => {
      expect(of(new Concatenation([]))).toEqual(new Absent());
      expect(of(new Concatenation([letters, digits]))).toEqual(new Absent());
    });

    it('must join the characters of the alternatives of an alternation', () => {
      expect(of(new Alternation([letters, digits]))).toEqual(
        new Present(between('a', 'z').union(between('0', '9')))
      );
    });

    it('must hold nothing for an alternation with an alternative of other than one character', () => {
      expect(
        of(new Alternation([letters, new Concatenation([letters, digits])]))
      ).toEqual(new Absent());
    });

    it('must hold nothing for an option, a repetition or a list', () => {
      expect(of(new Optional(letters))).toEqual(new Absent());
      expect(of(new Repetition(letters, many))).toEqual(new Absent());
      expect(of(new Separated(letters, digits, many))).toEqual(new Absent());
    });

    it('must hold the characters behind a label, a rule and a reference', () => {
      expect(
        of(
          new Label(
            new Rule(new Reference(() => letters), () => LETTER),
            new Named('a letter')
          )
        )
      ).toEqual(new Present(between('a', 'z')));
    });

    it('must hold nothing for a rule that refers to itself', () => {
      const loop: Expression<UnicodeScalarValue> = new Rule(
        new Alternation([letters, new Reference(() => loop)]),
        () => LETTER
      );

      expect(of(loop)).toEqual(new Absent());
    });
  });
});
