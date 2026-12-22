import { assert, describe, expect, expectTypeOf, it, vi } from 'vitest';

import { Failure, Present, type Result, Success } from '@fundamentry/coproduct';
import { Range } from '@fundamentry/range';
import { NonNegativeInteger } from '@fundamentry/scalar';

import { type Mismatch } from '#project/mismatch';
import { Rule } from '#project/rule';
import { Choice } from '#project/tree';

import { type Divergence } from './Divergence.js';
import { Document } from './Document.js';
import { Edit } from './Edit.js';
import { Refusal } from './Refusal.js';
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

const replace = (index: number, text: string): Edit =>
  new Edit(Range.singleton(NonNegativeInteger.of(index)), text);

describe('Sentence', () => {
  describe('read', () => {
    it('must read a sentence from text its grammar parses', () => {
      expect(Sentence.read(NUMBER, '42').ok()).toBe(true);
    });

    it('must report why its grammar does not parse the text', () => {
      expect(Sentence.read(NUMBER, '4x')).toEqual(NUMBER.parse('4x'));
    });
  });

  describe('of', () => {
    it('must make a sentence of a document with no diagnostics', () => {
      const document = Document.read(NUMBER, '42');

      assert(document.ok());
      expect(Sentence.of(document.value())).toEqual(new Success(read('42')));
    });

    it('must fail with the first diagnostic of a document', () => {
      const document = Document.read(NUMBER, '42');

      assert(document.ok());
      expect(
        Sentence.of(
          document
            .value()
            .apply(replace(1, 'x'))
            .update(current => current)
        ).mapError(String)
      ).toEqual(new Failure("Expected DIGIT or end of input, got 'x'"));
    });
  });

  describe('tree', () => {
    it('must return the reading of its text', () => {
      expect(read('42').tree()).toEqual(tree('42'));
    });
  });

  describe('apply', () => {
    it('must return the sentence its edited text reads as', () => {
      expect(read('42').apply(replace(1, '3'))).toEqual(
        new Success(read('43'))
      );
    });

    it('must fail with the reason its grammar does not parse the edited text', () => {
      expect(read('42').apply(replace(1, 'x')).mapError(String)).toEqual(
        new Failure("Expected DIGIT or end of input, got 'x'")
      );
    });
  });

  describe('update', () => {
    it('must return the sentence its updates write', () => {
      expect(read('42').update(current => DIGIT.in(current).set('7'))).toEqual(
        new Success(read('77'))
      );
    });

    it('must fail with the refusal of an update', () => {
      expect(
        read('42')
          .update(current => DIGIT.in(current).set('x'))
          .mapError(String)
      ).toEqual(
        new Failure("Refused the update at index 0: Expected DIGIT, got 'x'")
      );
    });

    describe('with errors of its own', () => {
      class Missing {
        readonly #part = 'port';

        toString(): string {
          return `Missing ${this.#part}`;
        }
      }

      const own = (text: string) => {
        const sentence = Sentence.read<Number, Missing>(NUMBER, text);

        assert(sentence.ok());

        return sentence.value();
      };

      it('must fail with the error of an update and its index', () => {
        const missing = new Missing();
        const updated = own('42').update(
          current => current,
          () => new Failure(missing)
        );

        assert(!updated.ok());

        const refusal = updated.error();

        assert(refusal instanceof Refusal);
        expect(refusal.index()).toEqual(new Present(1));
        expect(refusal.reason()).toEqual(new Present(missing));
        expect(String(refusal)).toBe(
          'Refused the update at index 1: Missing port'
        );
      });

      it('must not run the updates after one that fails', () => {
        const later = vi.fn((current: Number) => current);

        own('42').update(() => new Failure(new Missing()), later);

        expect(later).not.toHaveBeenCalled();
      });

      it('must write the updates that all succeed', () => {
        const seven = DIGIT.parse('7');

        assert(seven.ok());
        expect(
          own('42').update(current =>
            DIGIT.in(current).modify(() => seven.value())
          )
        ).toEqual(new Success(own('77')));
      });

      it('must type its failures by the error of its updates', () => {
        expectTypeOf(own('42').update(current => current)).toEqualTypeOf<
          Result<
            Sentence<Number, Missing>,
            Divergence | Mismatch | Refusal<Missing>
          >
        >();
      });
    });

    it('must fail when its updates read back differently', () => {
      const LETTER = new Rule('LETTER', codec => codec.character(['a', 'z']));
      const NAME = new Rule('name', codec =>
        codec.choice(DIGIT, LETTER).oneOrMore()
      );
      const HOST = new Rule('host', codec => codec.choice(NUMBER, NAME));
      const sentence = Sentence.read(HOST, '12');
      const name = NAME.parse('34');

      assert(sentence.ok());
      assert(name.ok());

      expect(
        sentence
          .value()
          .update(current =>
            HOST.in(current).elements().set(new Choice(1, name.value()))
          )
          .mapError(String)
      ).toEqual(new Failure('Reads back as number instead of name at [0..2)'));
    });
  });

  describe('replace', () => {
    it('must return the sentence its replaced text reads as', () => {
      expect(
        read('42').replace(DIGIT, text => String(Number(text) + 1))
      ).toEqual(new Success(read('53')));
    });

    it('must fail with the reason its grammar does not parse the replaced text', () => {
      expect(
        read('42')
          .replace(DIGIT, () => 'x')
          .mapError(String)
      ).toEqual(new Failure("Expected number, got 'x'"));
    });

    it('must fail when its replaced text reads back differently', () => {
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
      const sentence = Sentence.read(AUTHORITY, '//h/a');

      assert(sentence.ok());

      expect(
        sentence
          .value()
          .replace(PATH, () => 'b')
          .mapError(String)
      ).toEqual(new Failure('Reads back as host instead of path at [3..4)'));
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
