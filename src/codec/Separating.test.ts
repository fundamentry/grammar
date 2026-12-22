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
  Repetition,
  Rule,
  Separated,
  Terminal,
} from '#project/expression';
import { type Character } from '#project/tree';

import { Separating } from './Separating.js';

const terminal = new Terminal<UnicodeScalarValue, Character>(
  PartialIso.of(
    () => {
      throw new Error('Unused');
    },
    () => {
      throw new Error('Unused');
    }
  ),
  new Named('a terminal')
);

const many = Range.atLeast(NonNegativeInteger.of(0));

const separators = (
  expression: Expression<UnicodeScalarValue>,
  count: number
) => expression.accept(new Separating(), count);

describe('Separating', () => {
  it('must count a separator between each two elements of a list', () => {
    expect(separators(new Separated(terminal, terminal, many), 3)).toBe(2);
    expect(separators(new Separated(terminal, terminal, many), 0)).toBe(0);
  });

  it('must count a separator before each element of a led list', () => {
    expect(separators(new Leading(terminal, terminal, many), 3)).toBe(3);
  });

  it('must see through a label and a reference', () => {
    const list = new Leading(terminal, terminal, many);

    expect(
      separators(new Label(new Reference(() => list), new Named('x')), 2)
    ).toBe(2);
  });

  it.each([
    ['a terminal', terminal],
    ['a concatenation', new Concatenation([terminal])],
    ['an alternation', new Alternation([terminal])],
    ['an option', new Optional(terminal)],
    ['a repetition', new Repetition(terminal, many)],
    ['a rule', new Rule(terminal, () => ({ name: () => 'x' }))],
  ])('must count no separators in %s', (_, expression) => {
    expect(separators(expression, 2)).toBe(0);
  });
});
