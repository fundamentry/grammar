import { describe, expect, it } from 'vitest';

import { PartialIso } from '@fundamentry/category';
import { Range } from '@fundamentry/range';
import {
  NonNegativeInteger,
  type UnicodeScalarValue,
} from '@fundamentry/scalar';

import { Named } from '#project/expectation';
import {
  Alternation,
  Concatenation,
  type Expression,
  Label,
  Leading,
  Optional,
  Reference,
  Repetition as Repeated,
  Rule,
  Terminal,
} from '#project/expression';
import { type Character } from '#project/tree';

import { Emptiable } from './Emptiable.js';

const element = new Terminal<UnicodeScalarValue, Character>(
  PartialIso.of(
    () => {
      throw new Error('Unused');
    },
    () => {
      throw new Error('Unused');
    }
  ),
  new Named('an element')
);

const some = Range.atLeast(NonNegativeInteger.of(1));

const many = Range.atLeast(NonNegativeInteger.of(0));

const emptied = (expression: Expression<UnicodeScalarValue>) =>
  expression.accept(new Emptiable(), undefined);

describe('Emptiable', () => {
  it('must let a list hold no elements', () => {
    const list = emptied(new Leading(element, element, some));

    expect(list).toBeInstanceOf(Leading);
    expect(list instanceof Leading && list.bounds()).toEqual(many);
  });

  it('must let a repetition hold no elements', () => {
    expect(emptied(new Repeated(element, some))).toEqual(
      new Repeated(element, many)
    );
  });

  it('must see through a label and a reference', () => {
    const expectation = new Named('a list');
    const repeated = new Repeated(element, some);

    expect(emptied(new Label(repeated, expectation))).toEqual(
      new Label(new Repeated(element, many), expectation)
    );
    expect(emptied(new Reference(() => repeated))).toEqual(
      new Repeated(element, many)
    );
  });

  it.each([
    element,
    new Concatenation([element]),
    new Alternation([element, element]),
    new Optional(element),
    new Rule(element, () => ({ name: () => 'rule' })),
  ])('must refuse what is not a list', expression => {
    expect(() => emptied(expression)).toThrow(
      new RangeError('Cannot empty what is not a list')
    );
  });
});
