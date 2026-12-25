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
import { insertion } from './Insertion.js';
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

const fallback = (): Entries.Fallback => ({
  default: () => new Success(A),
  [insertion]: () => {
    throw new Error('Unused');
  },
});

const entries = () => new Entries(fallback);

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

        return fallback();
      }).from(new Alternation([a, b]));

      expect(new Set(seen)).toEqual(new Set([a, b]));
    });

    it('must enter the element of an option by its fallback', () => {
      const seen: Expression<UnicodeScalarValue>[] = [];
      const a = letter('a');
      const found = new Entries(expression => {
        seen.push(expression);

        return fallback();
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

  describe('item', () => {
    it('must enter the head of a list as its first item', () => {
      const head = letter('h');
      const [move, part] = entries().item(
        new Separated(
          letter('a'),
          letter(','),
          Range.atLeast(NonNegativeInteger.of(1)),
          head
        ),
        0
      );

      expect(String(move)).toBe('element[0]');
      expect(part).toBe(head);
    });

    it('must enter the element of a list as any other item', () => {
      const a = letter('a');
      const list = new Separated(
        a,
        letter(','),
        Range.atLeast(NonNegativeInteger.of(1)),
        letter('h')
      );

      expect(entries().item(list, 1)[1]).toBe(a);
      expect(entries().item(list, -1)[1]).toBe(a);
    });

    it('must enter an item counted from the end as the head too, which it may be', () => {
      const head = letter('h');
      const list = new Separated(
        letter('a'),
        letter(','),
        Range.atLeast(NonNegativeInteger.of(1)),
        head
      );

      expect(entries().item(list, -1)[2]).toEqual([head]);
      expect(entries().item(list, 1)[2]).toEqual([]);
      expect(entries().item(list, 0)[2]).toBeUndefined();
    });

    it('must enter an item counted from the end of a list without a head as its element only', () => {
      expect(
        entries().item(
          new Repetition(letter('a'), Range.atLeast(NonNegativeInteger.of(0))),
          -1
        )[2]
      ).toEqual([]);
    });

    it('must enter the element of a list without a head as its first item', () => {
      const a = letter('a');

      expect(
        entries().item(
          new Repetition(a, Range.atLeast(NonNegativeInteger.of(0))),
          0
        )[1]
      ).toBe(a);
    });
  });

  describe('listed', () => {
    it('must enter the list an option holds, as one that may be empty', () => {
      const a = letter('a');
      const [move, part] = entries().listed(
        new Optional(
          new Separated(a, letter(','), Range.atLeast(NonNegativeInteger.of(1)))
        )
      );

      expect(String(move)).toBe('list');
      expect(part).toEqual(
        new Separated(a, letter(','), Range.atLeast(NonNegativeInteger.of(0)))
      );
    });
  });

  describe('ways', () => {
    it('must enter a part, an item or a list', () => {
      const a = letter('a');
      const any = Range.atLeast(NonNegativeInteger.of(0));
      const list = new Separated(a, letter(','), any);

      expect(
        String(Entries.part(0)(entries(), new Concatenation([a]))[0])
      ).toBe('sequence[0]');
      expect(String(Entries.item(2)(entries(), list)[0])).toBe('element[2]');
      expect(String(Entries.list()(entries(), new Optional(list))[0])).toBe(
        'list'
      );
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
