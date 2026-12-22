import { describe, expect, it } from 'vitest';

import { UnicodeScalarValue } from '@fundamentry/scalar';

import { Character, Repetition } from '#project/tree';

import { Elements } from './Elements.js';

const character = (text: string) => new Character(UnicodeScalarValue.of(text));

describe('Elements', () => {
  it('must hold nothing at first', () => {
    expect(new Elements().value()).toEqual(new Repetition([]));
  });

  it('must hold each node it is given as an element, until it is popped', () => {
    const elements = new Elements();

    elements.push(character('a'));
    elements.push(character('b'));

    expect(elements.value()).toEqual(
      new Repetition([character('a'), character('b')])
    );

    elements.pop();

    expect(elements.value()).toEqual(new Repetition([character('a')]));
  });

  it('must keep a value it gave from later changes', () => {
    const elements = new Elements();

    elements.push(character('a'));

    const value = elements.value();

    elements.push(character('b'));

    expect(value).toEqual(new Repetition([character('a')]));
  });
});
