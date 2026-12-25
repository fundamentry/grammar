import { assert, describe, expect, it } from 'vitest';

import { PartialIso } from '@fundamentry/category';
import { type Result, Success } from '@fundamentry/coproduct';
import { Range, RangeSet } from '@fundamentry/range';
import { NonNegativeInteger, UnicodeScalarValue } from '@fundamentry/scalar';

import { Characters, type Expectation, Named } from '#project/expectation';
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
import { type Mismatch } from '#project/mismatch';
import { Character } from '#project/tree';

import { Defaults } from './Defaults.js';

const conversion = PartialIso.of<UnicodeScalarValue, Character, string, string>(
  codePoint => new Success(new Character(codePoint)),
  character => new Success(character.codePoint())
);

const characters = (...ranges: readonly Range<UnicodeScalarValue>[]) =>
  new Terminal(conversion, new Characters(RangeSet.from(ranges)));

const letter = (character: string) =>
  characters(Range.singleton(UnicodeScalarValue.of(character)));

const digit = characters(
  Range.closed(UnicodeScalarValue.of('0'), UnicodeScalarValue.of('9'))
);

const text = (expression: Expression<UnicodeScalarValue>) => {
  const result = new Defaults().text(expression);

  assert(result.ok());

  return result.value();
};

const missing = (result: Result<string, Expectation | Mismatch>) => {
  assert(!result.ok());

  return String(result.error());
};

describe('Defaults', () => {
  describe('text', () => {
    it('must default a terminal of one character to it', () => {
      expect(text(letter('a'))).toBe('a');
    });

    it('must not default a terminal of no characters', () => {
      expect(missing(new Defaults().text(characters()))).toBe('');
    });

    it('must default past an alternative of no characters', () => {
      expect(text(new Alternation([characters(), letter('a')]))).toBe('a');
    });

    it('must default a terminal of one character in a half-open range', () => {
      expect(
        text(
          characters(
            Range.closedOpen(
              UnicodeScalarValue.of('a'),
              UnicodeScalarValue.of('b')
            )
          )
        )
      ).toBe('a');
    });

    it('must not default a terminal of several characters', () => {
      expect(missing(new Defaults().text(digit))).toBe('%x30-39');
    });

    it('must not default a terminal of several ranges', () => {
      expect(
        new Defaults()
          .text(
            characters(
              Range.singleton(UnicodeScalarValue.of('a')),
              Range.singleton(UnicodeScalarValue.of('c'))
            )
          )
          .ok()
      ).toBe(false);
    });

    it('must not default a terminal of unbounded characters', () => {
      expect(
        new Defaults()
          .text(characters(Range.atLeast(UnicodeScalarValue.of('a'))))
          .ok()
      ).toBe(false);
    });

    it('must not default a terminal of anything but characters', () => {
      expect(
        missing(new Defaults().text(new Terminal(conversion, new Named('x'))))
      ).toBe('x');
    });

    it('must default a concatenation to the defaults of its elements', () => {
      expect(text(new Concatenation([letter('a'), letter('b')]))).toBe('ab');
    });

    it('must not default a concatenation with an element without one', () => {
      expect(
        new Defaults().text(new Concatenation([letter('a'), digit])).ok()
      ).toBe(false);
    });

    it('must default an alternation to its only alternative with one', () => {
      expect(text(new Alternation([digit, letter('b')]))).toBe('b');
    });

    it('must default an alternation to its shortest default', () => {
      expect(
        text(
          new Alternation([
            new Concatenation([letter('a'), letter('b')]),
            letter('c'),
          ])
        )
      ).toBe('c');
    });

    it('must default an alternation whose shortest defaults are the same', () => {
      expect(text(new Alternation([letter('-'), letter('-')]))).toBe('-');
    });

    it('must not choose between the shortest defaults of an alternation', () => {
      expect(
        missing(
          new Defaults().text(
            new Alternation([digit, letter('-'), letter('.'), letter('_')])
          )
        )
      ).toBe('Expected "-", ".", or "_", got nothing');
    });

    it('must not settle a choice by a longer default', () => {
      expect(
        new Defaults()
          .text(
            new Alternation([
              letter('-'),
              letter('.'),
              new Concatenation([letter('-'), letter('.')]),
            ])
          )
          .ok()
      ).toBe(false);
    });

    it('must not default a concatenation with an element to choose', () => {
      expect(
        new Defaults()
          .text(
            new Concatenation([
              letter('/'),
              new Alternation([letter('-'), letter('.')]),
            ])
          )
          .ok()
      ).toBe(false);
    });

    it('must not default a repetition of fewest elements to choose', () => {
      expect(
        new Defaults()
          .text(
            new Repetition(
              new Alternation([letter('-'), letter('.')]),
              Range.atLeast(NonNegativeInteger.of(1))
            )
          )
          .ok()
      ).toBe(false);
    });

    it('must default an option with a choice to nothing', () => {
      expect(
        text(new Optional(new Alternation([letter('-'), letter('.')])))
      ).toBe('');
    });

    it('must name the rule that has a choice to make', () => {
      expect(
        missing(
          new Defaults().text(
            new Rule(new Alternation([letter('-'), letter('.')]), () => ({
              name: () => 'mark',
            }))
          )
        )
      ).toBe('Expected mark, got nothing');
    });

    it('must not default an alternation without an alternative with one', () => {
      expect(new Defaults().text(new Alternation([digit, digit])).ok()).toBe(
        false
      );
    });

    it('must default an option to nothing', () => {
      expect(text(new Optional(digit))).toBe('');
    });

    it('must default a repetition to its fewest elements', () => {
      expect(
        text(
          new Repetition(
            letter('a'),
            Range.closed(NonNegativeInteger.of(2), NonNegativeInteger.of(4))
          )
        )
      ).toBe('aa');
    });

    it('must default a repetition that may be empty to nothing', () => {
      expect(
        text(new Repetition(digit, Range.atLeast(NonNegativeInteger.of(0))))
      ).toBe('');
    });

    it('must default a repetition without a fewest count to nothing', () => {
      expect(
        text(new Repetition(digit, Range.atMost(NonNegativeInteger.of(3))))
      ).toBe('');
    });

    it('must see through a label and a reference', () => {
      expect(
        text(new Label(new Reference(() => letter('a')), new Named('a')))
      ).toBe('a');
    });

    it('must default a rule to the default of its body', () => {
      expect(text(new Rule(letter('a'), () => ({ name: () => 'A' })))).toBe(
        'a'
      );
    });

    it('must name the rule that has no default', () => {
      expect(
        missing(
          new Defaults().text(
            new Concatenation([
              letter('a'),
              new Rule(digit, () => ({ name: () => 'number' })),
            ])
          )
        )
      ).toBe('number');
    });

    it('must not default a rule by way of itself', () => {
      const identity = { name: () => 'loop' };
      const loop: Expression<UnicodeScalarValue> = new Rule(
        new Concatenation([letter('a'), new Reference(() => loop)]),
        () => identity
      );

      expect(missing(new Defaults().text(loop))).toBe('loop');
    });

    it('must default a rule by way of another alternative than itself', () => {
      const identity = { name: () => 'list' };
      const list: Expression<UnicodeScalarValue> = new Rule(
        new Alternation([
          new Concatenation([new Reference(() => list), letter(',')]),
          letter('a'),
        ]),
        () => identity
      );

      expect(text(list)).toBe('a');
    });
  });

  describe('shortest', () => {
    it('must default an alternation to its first shortest default', () => {
      const result = new Defaults().shortest(
        new Alternation([digit, letter('b'), letter('c')])
      );

      assert(result.ok());
      expect(result.value()).toBe('b');
    });

    it('must report what has no default', () => {
      expect(missing(new Defaults().shortest(digit))).toBe('%x30-39');
    });
  });

  describe('text around presets', () => {
    const around = (
      expression: Expression<UnicodeScalarValue>,
      presets: readonly (readonly [Expression<UnicodeScalarValue>, string])[]
    ) => {
      const result = new Defaults(
        new Map(presets.map(([key, given]) => [key, { text: given }]))
      ).text(expression);

      assert(result.ok());

      return result.value();
    };

    it('must default a preset expression to its text', () => {
      const rule = new Rule(digit, () => ({ name: () => 'DIGIT' }));

      expect(around(rule, [[rule, '7']])).toBe('7');
    });

    it('must default each expression of a preset rule to its text', () => {
      const DIGIT = { name: () => 'DIGIT' };
      const defaults = new Defaults(new Map([[DIGIT, { text: '7' }]]));

      expect(defaults.text(new Rule(digit, () => DIGIT))).toEqual(
        new Success('7')
      );
      expect(
        defaults.text(
          new Concatenation([letter('a'), new Rule(digit, () => DIGIT)])
        )
      ).toEqual(new Success('a7'));
    });

    it('must default a preset expression within others to its text', () => {
      expect(
        around(new Concatenation([letter('a'), digit]), [[digit, '5']])
      ).toBe('a5');
    });

    it('must make an option present when it holds a preset', () => {
      expect(
        around(new Optional(new Concatenation([letter('-'), digit])), [
          [digit, '5'],
        ])
      ).toBe('-5');
    });

    it('must place a preset once, in the first option that holds it', () => {
      expect(
        around(new Concatenation([new Optional(digit), new Optional(digit)]), [
          [digit, '5'],
        ])
      ).toBe('5');
    });

    it('must not repeat an element for a preset held before it', () => {
      expect(
        around(
          new Concatenation([
            new Optional(digit),
            new Repetition(
              new Concatenation([letter('&'), new Optional(digit)]),
              Range.atLeast(NonNegativeInteger.of(0))
            ),
          ]),
          [[digit, '5']]
        )
      ).toBe('5');
    });

    it('must default what follows a held preset as if nothing were preset', () => {
      expect(
        around(
          new Concatenation([digit, new Optional(letter('-')), letter('a')]),
          [[digit, '5']]
        )
      ).toBe('5a');
    });

    it('must fill a required expression after a held preset with its text when it has no other default', () => {
      expect(
        around(new Concatenation([digit, letter('-'), digit]), [[digit, '5']])
      ).toBe('5-5');
    });

    it('must place a preset under several expressions once', () => {
      const shared = { text: '5' };
      const other = characters(
        Range.closed(UnicodeScalarValue.of('0'), UnicodeScalarValue.of('9'))
      );

      expect(
        new Defaults(
          new Map([
            [digit, shared],
            [other, shared],
          ])
        ).text(new Concatenation([new Optional(digit), new Optional(other)]))
      ).toEqual(new Success('5'));
    });

    it('must leave an option absent when it holds no preset', () => {
      expect(
        around(new Concatenation([letter('a'), new Optional(letter('b'))]), [
          [digit, '5'],
        ])
      ).toBe('a');
    });

    it('must repeat once an element that holds a preset', () => {
      expect(
        around(new Repetition(digit, Range.atLeast(NonNegativeInteger.of(0))), [
          [digit, '5'],
        ])
      ).toBe('5');
    });

    it('must fill the fewest elements around the one that holds a preset', () => {
      const element = new Alternation([letter('a'), digit]);

      expect(
        around(
          new Repetition(
            element,
            Range.closed(NonNegativeInteger.of(3), NonNegativeInteger.of(4))
          ),
          [[digit, '5']]
        )
      ).toBe('5aa');
    });

    it('must refuse to fill the fewest elements without a default', () => {
      expect(
        new Defaults(new Map([[digit, { text: '5' }]]))
          .text(new Repetition(digit, Range.atLeast(NonNegativeInteger.of(2))))
          .ok()
      ).toBe(false);
    });

    it('must prefer the alternative that holds a preset', () => {
      expect(
        around(new Alternation([letter('a'), digit]), [[digit, '5']])
      ).toBe('5');
    });

    it('must prefer the alternative that holds more presets', () => {
      const other = characters(
        Range.closed(UnicodeScalarValue.of('a'), UnicodeScalarValue.of('z'))
      );

      expect(
        around(
          new Alternation([
            digit,
            new Concatenation([digit, letter('-'), other]),
          ]),
          [
            [digit, '5'],
            [other, 'x'],
          ]
        )
      ).toBe('5-x');
    });

    it('must settle a choice by the alternative that holds a preset', () => {
      expect(
        around(new Alternation([letter('-'), letter('.'), digit]), [
          [digit, '5'],
        ])
      ).toBe('5');
    });

    it('must prefer the shortest of the alternatives that hold as many presets', () => {
      expect(
        around(
          new Alternation([new Concatenation([letter('x'), digit]), digit]),
          [[digit, '5']]
        )
      ).toBe('5');
    });
  });
});
