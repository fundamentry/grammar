import { assert, describe, expect, it } from 'vitest';

import { Rule } from '#project/rule';

import { Sentence } from './Sentence.js';

const DIGIT = new Rule('DIGIT', codec => codec.character(['0', '9']));

const NUMBER = new Rule('number', () => DIGIT.oneOrMore());

type Number = Rule.Value<typeof NUMBER>;

const read = (text: string): Sentence<Number> => {
  const sentence = Sentence.read(NUMBER, text);

  assert(sentence.ok());

  return sentence.value();
};

const tree = (text: string): Number => {
  const parsed = NUMBER.parse(text);

  assert(parsed.ok());

  return parsed.value();
};

describe('Sentence', () => {
  describe('read', () => {
    it('must read a sentence from text its grammar parses', () => {
      expect(Sentence.read(NUMBER, '42').ok()).toBe(true);
    });

    it('must report why its grammar does not parse the text', () => {
      expect(Sentence.read(NUMBER, '4x')).toEqual(NUMBER.parse('4x'));
    });
  });

  describe('tree', () => {
    it('must return the reading of its text', () => {
      expect(read('42').tree()).toEqual(tree('42'));
    });
  });

  describe('print', () => {
    it('must return its text', () => {
      expect(read('42').print()).toBe('42');
    });
  });

  describe('equals', () => {
    it('must equal a sentence read from the same text', () => {
      expect(read('42').equals(read('42'))).toBe(true);
    });

    it('must not equal a sentence read from other text', () => {
      expect(read('42').equals(read('43'))).toBe(false);
    });

    it('must not equal something that is not a sentence', () => {
      expect(read('42').equals('42')).toBe(false);
    });
  });

  describe('toString', () => {
    it('must return its text', () => {
      expect(String(read('42'))).toBe('42');
    });
  });
});
