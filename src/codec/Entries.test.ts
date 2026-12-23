import { assert, describe, expect, it } from 'vitest';

import { Morphism, PartialIso } from '@fundamentry/category';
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
import { Character, Choice } from '#project/tree';

import { Entries } from './Entries.js';
import { Slots } from './Slots.js';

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

const A = new Character(UnicodeScalarValue.of('a'));

const entries = () => new Entries(() => ({ default: () => new Success(A) }));

const moves = (found: readonly Entries.Entry[]) =>
  found.map(([move]) => String(move));

const parts = (found: readonly Entries.Entry[]) =>
  found.map(([, part]) => part);

describe('Entries', () => {
  describe('from', () => {
    it('must enter each element of a concatenation by its index', () => {
      const a = letter('a');
      const b = letter('b');
      const found = entries().from(new Concatenation([a, b]));

      expect(moves(found)).toEqual(['sequence[0]', 'sequence[1]']);
      expect(parts(found)).toEqual([a, b]);
    });

    it('must enter each alternative of an alternation by its index', () => {
      const a = letter('a');
      const b = letter('b');
      const found = entries().from(new Alternation([a, b]));

      expect(moves(found)).toEqual(['choice[0]', 'choice[1]']);
      expect(parts(found)).toEqual([a, b]);
    });

    it('must let an alternative be bypassed for the others', () => {
      const [, second] = entries().from(
        new Alternation([letter('a'), letter('b')])
      );

      assert(second);
      expect(
        second[0]
          .bypasses(Slots.fill)
          .map(bypass =>
            bypass.modify(Morphism.of(value => value)).apply(new Choice(1, A))
          )
      ).toEqual([new Choice(0, A)]);
    });

    it('must take the fallback of each alternative from the alternative', () => {
      const seen: Expression<UnicodeScalarValue>[] = [];
      const a = letter('a');
      const b = letter('b');

      new Entries(expression => {
        seen.push(expression);

        return { default: () => new Success(A) };
      }).from(new Alternation([a, b]));

      expect(new Set(seen)).toEqual(new Set([a, b]));
    });

    it('must enter the element of an option by its fallback', () => {
      const seen: Expression<UnicodeScalarValue>[] = [];
      const a = letter('a');
      const found = new Entries(expression => {
        seen.push(expression);

        return { default: () => new Success(A) };
      }).from(new Optional(a));

      expect(moves(found)).toEqual(['option']);
      expect(parts(found)).toEqual([a]);
      expect(seen).toEqual([a]);
    });

    it('must enter the body of a rule by the rule', () => {
      const a = letter('a');
      const found = entries().from(new Rule(a, () => ({ name: () => 'A' })));

      expect(moves(found)).toEqual(['A']);
      expect(parts(found)).toEqual([a]);
    });

    it('must see through a label', () => {
      const a = letter('a');

      expect(
        parts(
          entries().from(new Label(new Concatenation([a]), new Named('one')))
        )
      ).toEqual([a]);
    });

    it('must see through a reference', () => {
      const a = letter('a');

      expect(
        parts(entries().from(new Reference(() => new Concatenation([a]))))
      ).toEqual([a]);
    });

    it('must enter no terminal, repetition or list', () => {
      const a = letter('a');
      const any = Range.atLeast(NonNegativeInteger.of(0));

      expect(entries().from(a)).toEqual([]);
      expect(entries().from(new Repetition(a, any))).toEqual([]);
      expect(entries().from(new Separated(a, letter('b'), any))).toEqual([]);
    });
  });

  describe('at', () => {
    it('must find the entry at the index', () => {
      const b = letter('b');
      const [move, part] = entries().at(new Concatenation([letter('a'), b]), 1);

      expect(String(move)).toBe('sequence[1]');
      expect(part).toBe(b);
    });

    it('must refuse an index it has no entry at', () => {
      expect(() => entries().at(letter('a'), 0)).toThrow(
        new RangeError('No entry at 0')
      );
    });
  });
});
