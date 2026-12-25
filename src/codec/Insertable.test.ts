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

import { Insertable } from './Insertable.js';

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

const checked = (expression: Expression<UnicodeScalarValue>) => () =>
  expression.accept(new Insertable(), undefined);

describe('Insertable', () => {
  it.each([
    new Leading(element, element, some),
    new Repeated(element, some),
    new Label(new Repeated(element, some), new Named('a list')),
    new Reference(() => new Repeated(element, some)),
  ])('must accept a list', expression => {
    expect(checked(expression)).not.toThrow();
  });

  it.each([
    element,
    new Concatenation([element]),
    new Alternation([element, element]),
    new Optional(element),
    new Rule(element, () => ({ name: () => 'rule' })),
    new Label(element, new Named('an element')),
  ])('must refuse what is not a list', expression => {
    expect(checked(expression)).toThrow(
      new RangeError('Cannot insert into what is not a list')
    );
  });
});
