import { assert, describe, expect, it } from 'vitest';

import { UnicodeScalarValue } from '@fundamentry/scalar';

import { Character, type Node, Repetition } from '#project/tree';

import { Codec } from './Codec.js';
import { preset } from './Defaults.js';
import { Insertion, insertion } from './Insertion.js';

class Exposed extends Codec<never> {
  static readonly build = Codec.builder;
}

const { build } = Exposed;

const letter = build.character(['a', 'z']);
const digit = build.character(['0', '9']);

const list = <H extends Node, E extends Node>(
  head: Codec<H>,
  element: Codec<E>,
  input: string
) => {
  const codec = build.list(head, build.literal(','), element).many();
  const parsed = codec.parse(input);

  assert(parsed.ok());

  return { codec, list: parsed.value() };
};

const character = (text: string) => new Character(UnicodeScalarValue.of(text));

describe('Insertion', () => {
  describe('missing', () => {
    it('must expect the list by its name, finding nothing', () => {
      expect(String(Insertion.missing('list'))).toBe(
        'Expected list, got nothing'
      );
    });
  });

  describe('text', () => {
    it('must insert an element parsed by the element grammar, separated', () => {
      const { codec, list: letters } = list(letter, letter, 'a,b');
      const inserted = codec[insertion](1).text(letters, 'c');

      assert(inserted.ok());
      expect(String(inserted.value())).toBe('a,c,b');
    });

    it('must refuse an element the element grammar refuses', () => {
      const { codec, list: letters } = list(digit, letter, '1,b');

      expect(codec[insertion](1).text(letters, '2').ok()).toBe(false);
    });

    it('must parse a new head by the head grammar, demoting the former head', () => {
      const { codec, list: items } = list(letter, letter.or(digit), 'a,1');
      const inserted = codec[insertion](0).text(items, 'b');

      assert(inserted.ok());
      expect(String(inserted.value())).toBe('b,a,1');
    });

    it('must insert a head into an empty list', () => {
      const codec = build.list(letter, build.literal(','), digit).many();
      const inserted = codec[insertion](0).text(new Repetition([]), 'a');

      assert(inserted.ok());
      expect(String(inserted.value())).toBe('a');
    });

    it('must refuse to demote a head the element grammar refuses', () => {
      const { codec, list: items } = list(letter, digit, 'a,1');

      expect(codec[insertion](0).text(items, 'b').ok()).toBe(false);
    });
  });

  describe('default', () => {
    it('must insert the default of the head into an empty list', () => {
      const codec = build.list(letter, build.literal(','), digit).many();
      const inserted = codec[insertion](Infinity).default(
        new Repetition([]),
        letter[preset]('b')
      );

      assert(inserted.ok());
      expect(String(inserted.value())).toBe('b');
    });

    it('must insert the default of an element after the head, separated', () => {
      const { codec, list: items } = list(letter, digit, 'a');
      const inserted = codec[insertion](Infinity).default(
        items,
        digit[preset]('5')
      );

      assert(inserted.ok());
      expect(String(inserted.value())).toBe('a,5');
    });

    it('must refuse where the grammar of the place has no default', () => {
      const { codec, list: items } = list(letter, digit, 'a');

      expect(codec[insertion](Infinity).default(items, new Map()).ok()).toBe(
        false
      );
    });
  });

  describe('node', () => {
    it('must insert a node, separated', () => {
      const { codec, list: letters } = list(letter, letter, 'a');
      const inserted = codec[insertion](Infinity).node(letters, character('b'));

      assert(inserted.ok());
      expect(String(inserted.value())).toBe('a,b');
    });
  });

  describe('constructor', () => {
    it('must refuse a separator without a default', () => {
      const codec = build
        .list(letter, build.character(['0', '9']).label('a digit'), letter)
        .many();

      expect(() => codec[insertion](0)).toThrow(RangeError);
    });
  });
});
