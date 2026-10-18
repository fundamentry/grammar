import { assert, describe, expect, it } from 'vitest';

import { Range } from '@fundamentry/range';
import { Integer } from '@fundamentry/scalar';

import { Rule } from '#project/rule';

import { Document } from './Document.js';
import { Edit } from './Edit.js';

const DIGIT = new Rule('DIGIT', codec => codec.character(['0', '9']));

const NUMBER = new Rule('number', () => DIGIT.oneOrMore());

type Number = Rule.Value<typeof NUMBER>;

const read = (text: string): Document<Number> => {
  const document = Document.read(NUMBER, text);

  assert(document.ok());

  return document.value();
};

const tree = (text: string): Number => {
  const parsed = NUMBER.parse(text);

  assert(parsed.ok());

  return parsed.value();
};

const replace = (index: number, text: string): Edit =>
  new Edit(Range.singleton(Integer.of(index)), text);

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
      expect(read('42').tree()).toEqual(tree('42'));
    });
  });

  describe('isRead', () => {
    it('must hold for a document that was just read', () => {
      expect(read('42').isRead()).toBe(true);
    });

    it('must not hold once its grammar does not parse an edited text', () => {
      expect(read('42').apply(replace(1, 'x')).isRead()).toBe(false);
    });

    it('must hold again once an edit makes its text parse', () => {
      expect(
        read('42').apply(replace(1, 'x')).apply(replace(1, '3')).isRead()
      ).toBe(true);
    });
  });

  describe('diagnostics', () => {
    it('must report nothing for text its grammar parses', () => {
      expect(read('42').diagnostics()).toEqual([]);
    });
  });

  describe('apply', () => {
    it('must apply the edit to its text', () => {
      expect(read('42').apply(replace(1, 'x')).print()).toBe('4x');
    });

    it('must read the edited text', () => {
      expect(read('42').apply(replace(1, '3')).tree()).toEqual(tree('43'));
    });

    it('must keep its latest reading when its grammar does not parse the edited text', () => {
      expect(read('42').apply(replace(1, 'x')).tree()).toEqual(tree('42'));
    });

    it('must report why its grammar does not parse the edited text', () => {
      const parsed = NUMBER.parse('4x');

      assert(!parsed.ok());
      expect(read('42').apply(replace(1, 'x')).diagnostics()).toEqual([
        parsed.error(),
      ]);
    });

    it('must report nothing once an edit makes its text parse again', () => {
      expect(
        read('42').apply(replace(1, 'x')).apply(replace(1, '3')).diagnostics()
      ).toEqual([]);
    });

    it('must apply every edit to the text before them', () => {
      expect(read('42').apply(replace(0, '77'), replace(1, '8')).print()).toBe(
        '778'
      );
    });

    it('must read the text once every edit is applied', () => {
      expect(
        read('42').apply(replace(0, '77'), replace(1, '8')).tree()
      ).toEqual(tree('778'));
    });

    it('must refuse edits that conflict', () => {
      expect(() => read('42').apply(replace(1, '3'), replace(1, '4'))).toThrow(
        'Edits [1..2) "3" and [1..2) "4" conflict'
      );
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

    it('must not equal a document with the same text but another latest reading', () => {
      expect(
        read('42')
          .apply(replace(1, 'x'))
          .equals(read('43').apply(replace(1, 'x')))
      ).toBe(false);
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
