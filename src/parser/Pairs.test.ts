import { describe, expect, it } from 'vitest';

import { UnicodeScalarValue } from '@fundamentry/scalar';

import { Character, Repetition, Sequence } from '#project/tree';

import { Pairs } from './Pairs.js';

const character = (text: string) => new Character(UnicodeScalarValue.of(text));

const pair = (separator: string, element: string) =>
  new Sequence([character(separator), character(element)]);

describe('Pairs', () => {
  it('must hold the opening elements at first', () => {
    expect(new Pairs([character('a')]).value()).toEqual(
      new Repetition([character('a')])
    );
  });

  it('must split each pair into a separator and an element, until it is popped', () => {
    const pairs = new Pairs([character('a')]);

    pairs.push(pair(',', 'b'));
    pairs.push(pair(',', 'c'));

    expect(pairs.value()).toEqual(
      new Repetition(
        [character('a'), character('b'), character('c')],
        [character(','), character(',')]
      )
    );

    pairs.pop();

    expect(pairs.value()).toEqual(
      new Repetition([character('a'), character('b')], [character(',')])
    );
  });

  it('must keep a value it gave from later changes', () => {
    const opening = [character('a')];
    const pairs = new Pairs(opening);

    const value = pairs.value();

    pairs.push(pair(',', 'b'));

    expect(value).toEqual(new Repetition([character('a')]));
    expect(opening).toEqual([character('a')]);
  });
});
