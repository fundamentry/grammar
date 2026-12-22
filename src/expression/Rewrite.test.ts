import { describe, expect, it } from 'vitest';

import { PartialIso } from '@fundamentry/category';
import { Success } from '@fundamentry/coproduct';
import { Range } from '@fundamentry/range';
import {
  NonNegativeInteger,
  type UnicodeScalarValue,
} from '@fundamentry/scalar';

import { type Expectation, Named } from '#project/expectation';
import { Character } from '#project/tree';

import { Alternation } from './Alternation.js';
import { Concatenation } from './Concatenation.js';
import { type Expression } from './Expression.js';
import { Label } from './Label.js';
import { Optional } from './Optional.js';
import { Reference } from './Reference.js';
import { Repetition } from './Repetition.js';
import { Rewrite } from './Rewrite.js';
import { Rule } from './Rule.js';
import { Separated } from './Separated.js';
import { Terminal } from './Terminal.js';

const conversion = PartialIso.of<UnicodeScalarValue, Character, string, string>(
  codePoint => new Success(new Character(codePoint)),
  character => new Success(character.codePoint())
);

const named = (name: string) => new Terminal(conversion, new Named(name));

class Shouting extends Rewrite<UnicodeScalarValue> {
  override terminal(
    _: unknown,
    expectation: Expectation
  ): Expression<UnicodeScalarValue> {
    return named(String(expectation).toUpperCase());
  }

  override label(
    element: Expression<UnicodeScalarValue>,
    expectation: Expectation
  ): Expression<UnicodeScalarValue> {
    return new Label(this.rewrite(element), expectation);
  }

  override rule(
    _: Expression<UnicodeScalarValue>,
    __: unknown,
    original: Expression<UnicodeScalarValue>
  ): Expression<UnicodeScalarValue> {
    return original;
  }

  override reference(
    _: () => Expression<UnicodeScalarValue>,
    original: Expression<UnicodeScalarValue>
  ): Expression<UnicodeScalarValue> {
    return original;
  }
}

const visit = (expression: Expression<UnicodeScalarValue>): unknown =>
  expression.accept<undefined, unknown>(
    {
      terminal: (_, expectation) => String(expectation),
      concatenation: elements => ['concatenation', ...elements.map(visit)],
      alternation: alternatives => ['alternation', ...alternatives.map(visit)],
      optional: element => ['optional', visit(element)],
      repetition: (element, bounds) => [
        'repetition',
        String(bounds),
        visit(element),
      ],
      separated: list => [
        'separated',
        String(list.bounds()),
        visit(list.element()),
        visit(list.separator()),
      ],
      label: (element, expectation) => [
        'label',
        String(expectation),
        visit(element),
      ],
      rule: () => 'rule',
      reference: () => 'reference',
    } satisfies Expression.Visitor<UnicodeScalarValue, undefined, unknown>,
    undefined
  );

describe('Rewrite', () => {
  describe('rewrite', () => {
    it('must rewrite a terminal as its subclass does', () => {
      expect(visit(new Shouting().rewrite(named('a')))).toBe('A');
    });

    it('must rebuild sequences, alternations, options, repetitions and lists around what it rewrites', () => {
      expect(
        visit(
          new Shouting().rewrite(
            new Concatenation([
              new Alternation([named('a'), named('b')]),
              new Optional(named('c')),
              new Repetition(
                named('d'),
                Range.atLeast(NonNegativeInteger.of(0))
              ),
              new Separated(
                named('e'),
                named(','),
                Range.singleton(NonNegativeInteger.of(1))
              ),
            ])
          )
        )
      ).toEqual([
        'concatenation',
        ['alternation', 'A', 'B'],
        ['optional', 'C'],
        ['repetition', '[0..+∞)', 'D'],
        ['separated', '[1..1]', 'E', ','],
      ]);
    });

    it('must hand its subclass the expression it rewrites', () => {
      const rule = new Rule(named('a'), () => ({ name: () => 'A' }));
      const reference = new Reference(() => named('a'));

      expect(new Shouting().rewrite(rule)).toBe(rule);
      expect(new Shouting().rewrite(reference)).toBe(reference);
    });
  });
});
