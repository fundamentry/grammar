import { assert, describe, expect, it, vi } from 'vitest';

import { Failure } from '@fundamentry/coproduct';
import { Range } from '@fundamentry/range';
import { NonNegativeInteger } from '@fundamentry/scalar';

import { Rule } from '#project/rule';
import { Choice } from '#project/tree';

import { Document } from './Document.js';
import { Edit } from './Edit.js';
import { Refusal } from './Refusal.js';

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
  new Edit(Range.singleton(NonNegativeInteger.of(index)), text);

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

  describe('update', () => {
    it('must report the error of an update of its own, with its index', () => {
      const document = Document.read<Number, string>(NUMBER, '42');

      assert(document.ok());

      const updated = document.value().update(
        current => current,
        () => new Failure('missing')
      );

      expect(updated.print()).toBe('42');
      expect(updated.diagnostics()).toEqual([Refusal.failed(1, 'missing')]);
    });

    const digit = (text: string) => {
      const parsed = DIGIT.parse(text);

      assert(parsed.ok());

      return parsed.value();
    };

    it('must write the tree its updates return and read it again', () => {
      const updated = read('42').update(current =>
        DIGIT.in(current).modify(() => digit('7'))
      );

      expect(updated.print()).toBe('77');
      expect(updated.tree()).toEqual(tree('77'));
      expect(updated.diagnostics()).toEqual([]);
    });

    it('must run each update on the tree the update before it returned', () => {
      const replaced = (from: string, to: string) => (current: Number) =>
        DIGIT.in(current)
          .where(value => String(value) === from)
          .modify(() => digit(to));

      expect(
        read('42').update(replaced('4', '5'), replaced('5', '6')).print()
      ).toBe('62');
    });

    it('must take an update that returns a result', () => {
      expect(
        read('42')
          .update(current => DIGIT.in(current).set('7'))
          .print()
      ).toBe('77');
    });

    it('must refuse every update when one of them fails', () => {
      const updated = read('42').update(
        current => DIGIT.in(current).set('7'),
        current => DIGIT.in(current).set('x')
      );

      expect(updated.print()).toBe('42');
      expect(updated.diagnostics().map(String)).toEqual([
        "Refused the update at index 1: Expected DIGIT, got 'x'",
      ]);
    });

    it('must refuse a removal that would lose other parts', () => {
      const PARAM = new Rule('param', codec =>
        codec.character(['a', 'z']).oneOrMore()
      );
      const LIST = new Rule('list', codec =>
        codec
          .sequence(PARAM, codec.sequence(codec.literal('&'), PARAM).many())
          .optional()
      );
      const document = Document.read(LIST, 'a&b&c');

      assert(document.ok());

      const updated = document
        .value()
        .update(current => LIST.in(current).elements().value().at(0).remove());

      expect(updated.print()).toBe('a&b&c');
      expect(updated.diagnostics().map(String)).toEqual([
        "Refused the update at index 0: Would also remove '&b&c'",
      ]);
    });

    it('must refuse updates to a tree that does not read the current text', () => {
      const updated = read('42')
        .apply(replace(1, 'x'))
        .update(current => DIGIT.in(current).modify(() => digit('7')));

      expect(updated.print()).toBe('4x');
      expect(updated.diagnostics().map(String)).toEqual([
        "Expected DIGIT or end of input, got 'x'",
        'Refused: the tree does not read the current text',
      ]);
    });

    it('must not run updates on a tree that does not read the current text', () => {
      const update = vi.fn((current: Number) => current);

      read('42').apply(replace(1, 'x')).update(update);

      expect(update).not.toHaveBeenCalled();
    });

    it('must report an update that reads back differently', () => {
      const LETTER = new Rule('LETTER', codec => codec.character(['a', 'z']));
      const NAME = new Rule('name', codec =>
        codec.choice(DIGIT, LETTER).oneOrMore()
      );
      const HOST = new Rule('host', codec => codec.choice(NUMBER, NAME));
      const document = Document.read(HOST, '12');
      const name = NAME.parse('34');

      assert(document.ok());
      assert(name.ok());

      const updated = document
        .value()
        .update(current =>
          HOST.in(current).elements().set(new Choice(1, name.value()))
        );

      expect(updated.print()).toBe('34');
      expect(updated.isRead()).toBe(true);
      expect(updated.diagnostics().map(String)).toEqual([
        'Reads back as number instead of name at [0..2)',
      ]);
    });

    it('must report nothing once an update succeeds after a refusal', () => {
      expect(
        read('42')
          .update(current => DIGIT.in(current).set('x'))
          .update(current => DIGIT.in(current).set('7'))
          .diagnostics()
      ).toEqual([]);
    });
  });

  describe('replace', () => {
    it('must replace the text of the nodes of its rules and read the text again', () => {
      const replaced = read('42').replace(DIGIT, text =>
        String(Number(text) + 1)
      );

      expect(replaced.print()).toBe('53');
      expect(replaced.tree()).toEqual(tree('53'));
      expect(replaced.diagnostics()).toEqual([]);
    });

    it('must keep text its grammar does not parse, and report why', () => {
      const replaced = read('42').replace(DIGIT, () => 'x');

      expect(replaced.print()).toBe('xx');
      expect(replaced.isRead()).toBe(false);
      expect(replaced.diagnostics().map(String)).toEqual([
        "Expected number, got 'x'",
      ]);
    });

    it('must leave the text as it is when its rules are not in the tree', () => {
      const LETTER = new Rule('LETTER', codec => codec.character(['a', 'z']));

      expect(
        read('42')
          .replace(LETTER, () => 'x')
          .print()
      ).toBe('42');
    });

    it('must report a replacement that reads back differently', () => {
      const HOST = new Rule('host', codec =>
        codec.character(['a', 'z']).oneOrMore()
      );
      const PATH = new Rule('path', codec =>
        codec
          .sequence(codec.literal('/'), codec.character(['a', 'z']).oneOrMore())
          .many()
      );
      const AUTHORITY = new Rule('authority', codec =>
        codec.sequence(codec.literal('//'), HOST, PATH)
      );
      const document = Document.read(AUTHORITY, '//h/a');

      assert(document.ok());

      const replaced = document.value().replace(PATH, () => 'b');

      expect(replaced.print()).toBe('//hb');
      expect(replaced.isRead()).toBe(true);
      expect(replaced.diagnostics().map(String)).toEqual([
        'Reads back as host instead of path at [3..4)',
      ]);
    });

    it('must refuse to replace on a tree that does not read the current text', () => {
      const replaced = read('42')
        .apply(replace(1, 'x'))
        .replace(DIGIT, () => '7');

      expect(replaced.print()).toBe('4x');
      expect(replaced.diagnostics().map(String)).toEqual([
        "Expected DIGIT or end of input, got 'x'",
        'Refused: the tree does not read the current text',
      ]);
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

    it('must not equal a document whose latest update was refused', () => {
      expect(
        read('42')
          .update(current => DIGIT.in(current).set('x'))
          .equals(read('42'))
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
