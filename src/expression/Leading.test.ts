import { describe, expect, it } from 'vitest';

import { PartialIso } from '@fundamentry/category';
import { Range } from '@fundamentry/range';
import { NonNegativeInteger, UnicodeScalarValue } from '@fundamentry/scalar';

import { Named } from '#project/expectation';
import { Character, Repetition, Sequence } from '#project/tree';

import { Concatenation } from './Concatenation.js';
import { type Expression } from './Expression.js';
import { Leading } from './Leading.js';
import { Repetition as Repeated } from './Repetition.js';
import { Terminal } from './Terminal.js';

const element = new Terminal(
  PartialIso.id<Character>(),
  new Named('an element')
);
const separator = new Terminal(
  PartialIso.id<Character>(),
  new Named('a separator')
);

const A = new Character(UnicodeScalarValue.of('a'));
const B = new Character(UnicodeScalarValue.of('b'));
const SLASH = new Character(UnicodeScalarValue.of('/'));

const visitor = new Proxy(
  {} as Expression.Visitor<Character, string, readonly unknown[]>,
  {
    get:
      (_, method) =>
      (...args: unknown[]) => [method, ...args],
  }
);

const many = Range.atLeast(NonNegativeInteger.of(0));

const shape = (expression: Expression<Character>): unknown =>
  expression.accept(visitor, '');

describe('Leading', () => {
  describe('accept', () => {
    it('must visit as a list with the input', () => {
      const list = new Leading(element, separator, many);

      expect(list.accept(visitor, 'input')).toEqual([
        'separated',
        list,
        'input',
      ]);
    });
  });

  describe('parts', () => {
    it('must have its element, separator, bounds and the element as head', () => {
      const list = new Leading(element, separator, many);

      expect(list.element()).toBe(element);
      expect(list.separator()).toBe(separator);
      expect(list.bounds()).toBe(many);
      expect(list.head()).toBe(element);
    });
  });

  describe('expansion', () => {
    it('must expand to a repetition of the separator and the element', () => {
      const list = new Leading(element, separator, many);

      expect(list.expansion()).toBe(list.expansion());
      expect(shape(list.expansion())).toEqual(
        shape(new Repeated(new Concatenation([separator, element]), many))
      );
    });
  });

  describe('separators', () => {
    it('must expect a separator before each element', () => {
      expect(new Leading(element, separator, many).separators(2)).toBe(2);
    });
  });

  describe('opening', () => {
    it('must open with nothing', () => {
      const list = new Leading(element, separator, many);

      expect(list.opening()).toBe(list.opening());
      expect(shape(list.opening())).toEqual(shape(new Concatenation([])));
    });
  });

  describe('pairs', () => {
    it('must bound its pairs as it bounds its elements', () => {
      expect(new Leading(element, separator, many).pairs()).toBe(many);
    });
  });

  describe('spread', () => {
    it('must spread a list into its expanded shape', () => {
      expect(
        new Leading(element, separator, many).spread(
          new Repetition([A, B], [SLASH, SLASH])
        )
      ).toEqual(
        new Repetition([new Sequence([SLASH, A]), new Sequence([SLASH, B])])
      );
    });
  });

  describe('bounded', () => {
    it('must keep its element and separator within other bounds', () => {
      const some = Range.atLeast(NonNegativeInteger.of(1));
      const bounded = new Leading(element, separator, many).bounded(some);

      expect(bounded.element()).toBe(element);
      expect(bounded.separator()).toBe(separator);
      expect(bounded.bounds()).toBe(some);
    });
  });

  describe('rewrite', () => {
    it('must rewrite its element and separator', () => {
      const other = new Terminal(
        PartialIso.id<Character>(),
        new Named('other')
      );
      const rewritten = new Leading(element, separator, many).rewrite(
        expression => (expression === separator ? other : expression)
      );

      expect(rewritten.element()).toBe(element);
      expect(rewritten.separator()).toBe(other);
      expect(rewritten.bounds()).toBe(many);
    });
  });
});
