import { describe, expect, it } from 'vitest';

import { PartialIso } from '@fundamentry/category';
import { Success } from '@fundamentry/coproduct';
import { Range, RangeSet } from '@fundamentry/range';
import { NonNegativeInteger, UnicodeScalarValue } from '@fundamentry/scalar';

import {
  type Expectation,
  Named,
  Quoted,
  Characters,
} from '#project/expectation';
import {
  Alternation,
  Concatenation,
  type Expression,
  Label,
  Optional,
  Reference,
  Repetition,
  Rule,
  Terminal,
} from '#project/expression';
import { Character } from '#project/tree';

import { Definitions } from './Definitions.js';

const terminal = (expectation: Expectation): Expression<UnicodeScalarValue> =>
  new Terminal(
    PartialIso.of<UnicodeScalarValue, Character, string, string>(
      token => new Success(new Character(token)),
      value => new Success(value.codePoint())
    ),
    expectation
  );

const within = (...ranges: readonly Range<UnicodeScalarValue>[]) =>
  terminal(new Characters(RangeSet.from(ranges)));

const named = (name: string) => {
  const identity = { name: () => name };

  return () => identity;
};

const DIGIT = new Rule(
  within(Range.closed(UnicodeScalarValue.of('0'), UnicodeScalarValue.of('9'))),
  named('DIGIT')
);

const NONE = new Rule(within(), named('NONE'));

const rendered = (
  expression: Expression<UnicodeScalarValue>
): readonly string[] => Array.from(new Definitions(expression), String);

describe('Definitions', () => {
  describe('root', () => {
    it('must define a rule at the root by its name', () => {
      expect(String(new Definitions(DIGIT).root())).toBe('DIGIT = %x30-39');
    });

    it('must leave a root that is not a rule unnamed', () => {
      expect(
        String(
          new Definitions(
            new Repetition(DIGIT, Range.atLeast(NonNegativeInteger.of(1)))
          ).root()
        )
      ).toBe('1*DIGIT');
    });
  });

  describe('iterator', () => {
    it('must define the root first, then every rule it uses, once, in the order it uses them', () => {
      const SP = new Rule(
        within(Range.singleton(UnicodeScalarValue.of(' '))),
        named('SP')
      );
      const NUMBERS = new Rule(
        new Concatenation([DIGIT, SP, new Rule(DIGIT, named('LAST')), DIGIT]),
        named('NUMBERS')
      );

      expect(rendered(NUMBERS)).toEqual([
        'NUMBERS = DIGIT SP LAST DIGIT',
        'DIGIT = %x30-39',
        'SP = %x20',
        'LAST = DIGIT',
      ]);
    });

    it('must define the rules an unnamed root uses after it', () => {
      expect(rendered(new Optional(DIGIT))).toEqual([
        '[DIGIT]',
        'DIGIT = %x30-39',
      ]);
    });

    it('must reject two different rules of the same name', () => {
      const OTHER = new Rule(
        within(Range.singleton(UnicodeScalarValue.of('x'))),
        named('DIGIT')
      );

      expect(() => rendered(new Concatenation([DIGIT, OTHER]))).toThrow(
        "Two different rules are named 'DIGIT'"
      );
    });

    it('must define a rule that refers to itself by its name', () => {
      const grammar: { readonly digits: Expression<UnicodeScalarValue> } = {
        digits: new Rule(
          new Concatenation([
            DIGIT,
            new Optional(new Reference(() => grammar.digits)),
          ]),
          named('DIGITS')
        ),
      };

      expect(rendered(grammar.digits)).toEqual([
        'DIGITS = DIGIT [DIGITS]',
        'DIGIT = %x30-39',
      ]);
    });

    it('must reject a production that refers to itself outside a rule', () => {
      const grammar: { readonly digits: Expression<UnicodeScalarValue> } = {
        digits: new Concatenation([
          DIGIT,
          new Optional(new Reference(() => grammar.digits)),
        ]),
      };

      expect(() => rendered(grammar.digits)).toThrow(
        'A recursive production must recur through a rule'
      );
    });
  });

  describe('terminal', () => {
    it('must render several ranges of code points as alternatives', () => {
      expect(
        rendered(
          within(
            Range.closed(
              UnicodeScalarValue.of('A'),
              UnicodeScalarValue.of('Z')
            ),
            Range.closed(UnicodeScalarValue.of('a'), UnicodeScalarValue.of('z'))
          )
        )
      ).toEqual(['%x41-5A / %x61-7A']);
    });

    it('must render what it expects as prose when it cannot spell it out', () => {
      expect(rendered(terminal(new Named('a digit')))).toEqual(['<a digit>']);
    });

    it('must bound an unbounded range by the last code point', () => {
      expect(
        rendered(within(Range.atLeast(UnicodeScalarValue.of('a'))))
      ).toEqual(['%x61-10FFFF']);
    });
  });

  describe('alternation', () => {
    it('must render both sides as alternatives', () => {
      expect(
        rendered(
          new Concatenation([
            new Alternation([DIGIT, new Alternation([DIGIT, DIGIT])]),
            DIGIT,
          ])
        )[0]
      ).toBe('(DIGIT / DIGIT / DIGIT) DIGIT');
    });

    it('must leave out the alternatives that match nothing, and their rules', () => {
      expect(
        rendered(new Rule(new Alternation([NONE, DIGIT]), named('ROOT')))
      ).toEqual(['ROOT = DIGIT', 'DIGIT = %x30-39']);
    });

    it('must render every alternative when none matches anything', () => {
      expect(rendered(new Alternation([NONE, within()]))).toEqual([
        'NONE / <>',
        'NONE = <>',
      ]);
    });
  });

  describe('optional', () => {
    it('must leave out an option of nothing', () => {
      expect(
        rendered(
          new Rule(
            new Concatenation([DIGIT, new Optional(NONE)]),
            named('ROOT')
          )
        )
      ).toEqual(['ROOT = DIGIT', 'DIGIT = %x30-39']);
    });
  });

  describe('repetition', () => {
    it('must render its element repeated within its bounds', () => {
      expect(
        rendered(
          new Repetition(
            DIGIT,
            Range.closed(NonNegativeInteger.of(2), NonNegativeInteger.of(4))
          )
        )[0]
      ).toBe('2*4DIGIT');
    });

    it('must render a repetition of nothing as the empty string', () => {
      expect(
        rendered(new Repetition(NONE, Range.atLeast(NonNegativeInteger.of(0))))
      ).toEqual(['""']);
    });
  });

  describe('label', () => {
    it('must render its element', () => {
      expect(
        rendered(new Label(new Optional(DIGIT), new Named('digits')))[0]
      ).toBe('[DIGIT]');
    });

    it('must render a label of text as that text', () => {
      const http = new Concatenation(
        Array.from('http', character =>
          within(Range.singleton(UnicodeScalarValue.of(character)))
        )
      );

      expect(rendered(new Label(http, Quoted.of('http')))).toEqual([
        '%s"http"',
      ]);
    });

    it('must render its element when the text cannot be quoted', () => {
      const quote = within(Range.singleton(UnicodeScalarValue.of('"')));

      expect(rendered(new Label(quote, Quoted.of('"')))).toEqual(['%x22']);
    });
  });
});
