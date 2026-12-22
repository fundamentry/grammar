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

import { Occurrences } from './Occurrences.js';
import { type Routes } from './Routes.js';

const conversion = PartialIso.of<UnicodeScalarValue, Character, string, string>(
  codePoint => new Success(new Character(codePoint)),
  character => new Success(character.codePoint())
);

const letter = new Terminal(
  conversion,
  new Characters(RangeSet.of(Range.singleton(UnicodeScalarValue.of('a'))))
);

const TARGET: Routes.Target = {
  name: () => 'target',
  rule: () => TARGET,
  is: () => true,
};

const OTHER = { name: () => 'other' };

const target = new Rule(letter, () => TARGET);

const occurrences = (expression: Expression<UnicodeScalarValue>) =>
  new Occurrences(TARGET, (_, at) => at).from(expression);

const many = Range.atLeast(NonNegativeInteger.of(0));

describe('Occurrences', () => {
  describe('from', () => {
    it('must find the target itself', () => {
      expect(occurrences(target)).toEqual([target]);
    });

    it('must find none in a terminal', () => {
      expect(occurrences(letter)).toEqual([]);
    });

    it('must find the target among the elements of a concatenation', () => {
      expect(occurrences(new Concatenation([letter, target]))).toEqual([
        target,
      ]);
    });

    it('must find the target among the alternatives of an alternation', () => {
      expect(occurrences(new Alternation([letter, target]))).toEqual([target]);
    });

    it('must find the target in an option', () => {
      expect(occurrences(new Optional(target))).toEqual([target]);
    });

    it('must find the target in a repetition', () => {
      expect(occurrences(new Repetition(target, many))).toEqual([target]);
    });

    it('must find the target in the elements and separators of a list', () => {
      expect(occurrences(new Separated(target, letter, many))).toEqual([
        target,
        target,
      ]);
      expect(occurrences(new Separated(letter, target, many))).toEqual([
        target,
      ]);
    });

    it('must find the target behind a label and a reference', () => {
      expect(
        occurrences(new Label(new Reference(() => target), new Named('label')))
      ).toEqual([target]);
    });

    it('must find the target within the rules it passes', () => {
      expect(occurrences(new Rule(target, () => OTHER))).toEqual([target]);
    });

    it('must find the target where a stand-in rule stands for it', () => {
      const STANDING: Routes.Target = {
        name: () => 'standing',
        rule: () => TARGET,
        is: () => true,
      };

      expect(
        new Occurrences(STANDING, (found, at) => [found, at]).from(target)
      ).toEqual([[STANDING, target]]);
    });

    it('must pass each rule once', () => {
      const loop: Expression<UnicodeScalarValue> = new Rule(
        new Alternation([new Reference(() => loop), target]),
        () => OTHER
      );

      expect(occurrences(loop)).toEqual([target]);
    });
  });
});
