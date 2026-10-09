import { assert, describe, expect, it } from 'vitest';

import { Rule } from '#project/rule';

import { Document } from './Document.js';

const DIGIT = new Rule('DIGIT', codec => codec.character(['0', '9']));

const NUMBER = new Rule('number', () => DIGIT.oneOrMore());

const read = (text: string): Document<Rule.Value<typeof NUMBER>> => {
  const document = Document.read(NUMBER, text);

  assert(document.ok());

  return document.value();
};

describe('Document', () => {
  describe('read', () => {
    it('must read a document from text its grammar parses', () => {
      expect(Document.read(NUMBER, '42').ok()).toBe(true);
    });

    it('must report why its grammar does not parse the text', () => {
      expect(Document.read(NUMBER, '4x')).toEqual(NUMBER.parse('4x'));
    });
  });

  describe('tree', () => {
    it('must return the reading of its text', () => {
      const tree = NUMBER.parse('42');

      assert(tree.ok());
      expect(read('42').tree()).toEqual(tree.value());
    });
  });

  describe('print', () => {
    it('must return the text it was read from', () => {
      expect(read('42').print()).toBe('42');
    });
  });

  describe('equals', () => {
    it('must equal a document read from the same text by the same grammar', () => {
      expect(read('42').equals(read('42'))).toBe(true);
    });

    it('must not equal a document read from other text', () => {
      expect(read('42').equals(read('43'))).toBe(false);
    });

    it('must not equal a document read by another grammar', () => {
      const other = Document.read(DIGIT.oneOrMore(), '42');

      assert(other.ok());
      expect(read('42').equals(other.value())).toBe(false);
    });

    it('must not equal a value that is not a document', () => {
      expect(read('42').equals('42')).toBe(false);
    });
  });

  describe('toString', () => {
    it('must render a document as its text', () => {
      expect(String(read('42'))).toBe('42');
    });
  });
});
