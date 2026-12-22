import { describe, expect, it } from 'vitest';

import { PartialIso } from '@fundamentry/category';
import { Range } from '@fundamentry/range';
import { NonNegativeInteger, UnicodeScalarValue } from '@fundamentry/scalar';

import { Named } from '#project/expectation';
import { Character, Option, Repetition, Sequence } from '#project/tree';

import { Concatenation } from './Concatenation.js';
import { type Expression } from './Expression.js';
import { Optional } from './Optional.js';
import { Repetition as Repeated } from './Repetition.js';
import { Separated } from './Separated.js';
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
const COMMA = new Character(UnicodeScalarValue.of(','));

const visitor = new Proxy(
  {} as Expression.Visitor<Character, string, readonly unknown[]>,
  {
    get:
      (_, method) =>
      (...args: unknown[]) => [method, ...args],
  }
);

const many = Range.atLeast(NonNegativeInteger.of(0));
const some = Range.atLeast(NonNegativeInteger.of(1));

const separated = (bounds: Range<NonNegativeInteger>) =>
  new Separated(element, separator, bounds);

const shape = (expression: Expression<Character>): unknown =>
  expression.accept(visitor, '');

describe('Separated', () => {
  describe('constructor', () => {
    it.each([
      Range.open(NonNegativeInteger.of(1), NonNegativeInteger.of(2)),
      Range.lessThan(NonNegativeInteger.of(0)),
      Range.singleton(NonNegativeInteger.of(0)),
    ])("must reject bounds '%s' that allow no element", bounds => {
      expect(() => new Separated(element, separator, bounds)).toThrow(
        new RangeError(`Invalid list bounds: ${String(bounds)}`)
      );
    });
  });

  describe('items', () => {
    it('must count the head before the separated elements', () => {
      expect(Separated.items(many)).toEqual(some);
      expect(
        Separated.items(
          Range.closed(NonNegativeInteger.of(1), NonNegativeInteger.of(2))
        )
      ).toEqual(
        Range.closedOpen(NonNegativeInteger.of(2), NonNegativeInteger.of(4))
      );
    });

    it.each([
      Range.open(NonNegativeInteger.of(1), NonNegativeInteger.of(2)),
      Range.lessThan(NonNegativeInteger.of(0)),
    ])("must reject bounds '%s' that allow no group", groups => {
      expect(() => Separated.items(groups)).toThrow(
        new RangeError(`Invalid list bounds: ${String(groups)}`)
      );
    });
  });

  describe('accept', () => {
    it('must visit as a list with the input', () => {
      const list = new Separated(element, separator, some);

      expect(list.accept(visitor, 'input')).toEqual([
        'separated',
        list,
        'input',
      ]);
    });
  });

  describe('parts', () => {
    it('must have its element, separator, bounds and the element as head', () => {
      const list = new Separated(element, separator, some);

      expect(list.element()).toBe(element);
      expect(list.separator()).toBe(separator);
      expect(list.bounds()).toBe(some);
      expect(list.head()).toBe(element);
    });

    it('must have the head it is given', () => {
      const head = new Terminal(
        PartialIso.id<Character>(),
        new Named('a head')
      );

      expect(new Separated(element, separator, some, head).head()).toBe(head);
    });

    it('must have the same expansion every time', () => {
      const list = new Separated(element, separator, many);

      expect(list.expansion()).toBe(list.expansion());
      expect(shape(list.expansion())).toEqual(
        shape(Separated.expand(element, separator, many))
      );
    });
  });

  describe('separators', () => {
    it('must expect a separator between each two elements', () => {
      expect(new Separated(element, separator, many).separators(3)).toBe(2);
      expect(new Separated(element, separator, many).separators(0)).toBe(0);
    });
  });

  describe('bounded', () => {
    it('must keep its element, separator and head within other bounds', () => {
      const head = new Terminal(
        PartialIso.id<Character>(),
        new Named('a head')
      );
      const bounded = new Separated(element, separator, some, head).bounded(
        many
      );

      expect(bounded.element()).toBe(element);
      expect(bounded.separator()).toBe(separator);
      expect(bounded.head()).toBe(head);
      expect(bounded.bounds()).toBe(many);
    });
  });

  describe('rewrite', () => {
    it('must rewrite its element, separator and head', () => {
      const head = new Terminal(
        PartialIso.id<Character>(),
        new Named('a head')
      );
      const other = new Terminal(
        PartialIso.id<Character>(),
        new Named('other')
      );
      const rewritten = new Separated(element, separator, some, head).rewrite(
        expression => (expression === head ? other : expression)
      );

      expect(rewritten.element()).toBe(element);
      expect(rewritten.separator()).toBe(separator);
      expect(rewritten.head()).toBe(other);
      expect(rewritten.bounds()).toBe(some);
    });
  });

  describe('expand', () => {
    it('must expand a list that may be empty to an optional first element and separated rest', () => {
      expect(
        shape(
          Separated.expand(
            element,
            separator,
            Range.atLeast(NonNegativeInteger.of(0))
          )
        )
      ).toEqual(
        shape(
          new Optional(
            new Concatenation([
              element,
              new Repeated(
                new Concatenation([separator, element]),
                Range.atLeast(NonNegativeInteger.of(0))
              ),
            ])
          )
        )
      );
    });

    it('must expand a list of at least one element without the option', () => {
      expect(
        shape(
          Separated.expand(
            element,
            separator,
            Range.closed(NonNegativeInteger.of(2), NonNegativeInteger.of(3))
          )
        )
      ).toEqual(
        shape(
          new Concatenation([
            element,
            new Repeated(
              new Concatenation([separator, element]),
              Range.closedOpen(
                NonNegativeInteger.of(1),
                NonNegativeInteger.of(3)
              )
            ),
          ])
        )
      );
    });
  });

  describe('expand with a head', () => {
    it('must expand a list to its head and separated rest', () => {
      const head = new Terminal(
        PartialIso.id<Character>(),
        new Named('a head')
      );

      expect(
        shape(
          Separated.expand(
            element,
            separator,
            Range.atLeast(NonNegativeInteger.of(1)),
            head
          )
        )
      ).toEqual(
        shape(
          new Concatenation([
            head,
            new Repeated(
              new Concatenation([separator, element]),
              Range.atLeast(NonNegativeInteger.of(0))
            ),
          ])
        )
      );
    });
  });

  describe('opening', () => {
    it('must open with the head', () => {
      const head = new Terminal(
        PartialIso.id<Character>(),
        new Named('a head')
      );
      const list = new Separated(element, separator, many, head);

      expect(list.opening()).toBe(list.opening());
      expect(shape(list.opening())).toEqual(shape(new Concatenation([head])));
    });
  });

  describe('pairs', () => {
    it('must bound its pairs to one less than its elements', () => {
      expect(separated(some).pairs()).toEqual(many);
      expect(
        separated(
          Range.closed(NonNegativeInteger.of(2), NonNegativeInteger.of(3))
        ).pairs()
      ).toEqual(
        Range.closedOpen(NonNegativeInteger.of(1), NonNegativeInteger.of(3))
      );
    });
  });

  describe('spread', () => {
    it('must spread a list into its expanded shape', () => {
      expect(separated(many).spread(new Repetition([A, B], [COMMA]))).toEqual(
        new Option(
          new Sequence([A, new Repetition([new Sequence([COMMA, B])])])
        )
      );
    });

    it('must spread an empty list into an absent option', () => {
      expect(separated(many).spread(new Repetition([], []))).toEqual(
        new Option()
      );
    });

    it('must spread an empty list into an empty sequence where an element is required', () => {
      expect(separated(some).spread(new Repetition([], []))).toEqual(
        new Sequence([])
      );
    });

    it('must spread a list of at least one element without the option', () => {
      expect(separated(some).spread(new Repetition([A], []))).toEqual(
        new Sequence([A, new Repetition([])])
      );
    });
  });
});
