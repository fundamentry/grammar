import { assert, describe, expect, expectTypeOf, it, vi } from 'vitest';

import {
  Absent,
  Failure,
  type Option as Maybe,
  Present,
  type Result,
} from '@fundamentry/coproduct';
import { UnicodeScalarValue } from '@fundamentry/scalar';

import { CharacterSet, type Codec, Displacement, Misfit } from '#project/codec';
import {
  Character,
  Focus,
  Loss,
  type Node,
  Omission,
  Option,
  Repetition,
  Sequence,
} from '#project/tree';

import { Rule } from './Rule.js';
import { Selection } from './Selection.js';

const DIGIT = new Rule('DIGIT', codec => codec.character(['0', '9']));

const PORT = new Rule('port', codec =>
  codec.sequence(
    codec.literal('h'),
    codec.sequence(codec.literal(':'), DIGIT.many()).optional()
  )
);

const SIGN = new Rule('sign', codec =>
  codec.choice(
    codec.literal('+'),
    codec.sequence(codec.literal('-'), DIGIT.many())
  )
);

const SIGNED = new Rule('signed', codec =>
  codec.choice(DIGIT, codec.sequence(codec.literal('#'), DIGIT))
);

const parsed = <T extends Node>(codec: Codec<T>, input: string) => {
  const result = codec.parse(input);

  assert(result.ok());

  return result.value();
};

const removed = <T>(result: Result<T, unknown>) => {
  assert(result.ok());

  return result.value();
};

describe('Selection', () => {
  describe('values, find, set and modify', () => {
    it('must act on the outermost nodes of the rule', () => {
      const tree = parsed(PORT, 'h:12');
      const selection = DIGIT.in(tree);

      expect(selection.values().map(String).toArray()).toEqual(['1', '2']);
      expect(selection.find().map(String)).toEqual(new Present('1'));
      expect(String(selection.set(parsed(DIGIT, '7')))).toBe('h:77');
      expect(String(selection.modify(() => parsed(DIGIT, '8')))).toBe('h:88');
    });
  });

  describe('iterator', () => {
    it('must iterate over the values', () => {
      expect([...DIGIT.in(parsed(PORT, 'h:12'))].map(String)).toEqual([
        '1',
        '2',
      ]);
    });
  });

  describe('map', () => {
    it('must project each value that exists', () => {
      expect(
        DIGIT.in(parsed(PORT, 'h:12'))
          .map(String)
          .map(Number)
          .values()
          .toArray()
      ).toEqual([1, 2]);
    });

    it('must project nothing where the part is missing', () => {
      expect(
        PORT.in(parsed(PORT, 'h')).elements().at(1).value().map(String).find()
      ).toEqual(new Absent());
    });

    it('must build a nested value only where its part exists', () => {
      const address = (input: string) =>
        PORT.in(parsed(PORT, input))
          .elements()
          .at(1)
          .value()
          .map(port => ({
            digits: DIGIT.in(port).map(String).values().toArray(),
          }))
          .find();

      expect(address('h:12')).toEqual(new Present({ digits: ['1', '2'] }));
      expect(address('h')).toEqual(new Absent());
    });
  });

  describe('only', () => {
    const NUMBER = new Rule('number', () => DIGIT.many());

    const NAME = new Rule('name', codec => codec.character(['a', 'z']).many());

    const ADDRESS = new Rule('address', codec =>
      codec.choice(
        codec.sequence(codec.literal('h'), codec.literal(':'), NUMBER),
        codec.sequence(codec.literal('/'), NAME)
      )
    );

    const PARTS = Rule.any(NUMBER, NAME);

    it('must return the one node every tree holds on whichever route it takes', () => {
      expect(String(ADDRESS.in(parsed(ADDRESS, 'h:80')).to(PARTS).only())).toBe(
        '80'
      );
      expect(String(ADDRESS.in(parsed(ADDRESS, '/ab')).to(PARTS).only())).toBe(
        'ab'
      );
    });

    it('must return the one node of a rule every tree holds', () => {
      expect(String(PORT.in(parsed(PORT, 'h')).elements().at(0).only())).toBe(
        'h'
      );
    });

    it('must refuse a rule that not every tree holds, even when this one does', () => {
      expect(() =>
        ADDRESS.in(parsed(ADDRESS, 'h:80')).to(NUMBER).only()
      ).toThrow(
        new RangeError(
          'Exactly one node is not guaranteed at /address/choice[1]'
        )
      );
    });

    it('must return the only node of a rule in a tree', () => {
      expect(String(DIGIT.in(parsed(PORT, 'h:1')).only())).toBe('1');
    });

    it('must refuse a tree with several nodes of the rule', () => {
      expect(() => DIGIT.in(parsed(PORT, 'h:12')).only()).toThrow(
        new RangeError('Expected exactly one node, found 2')
      );
    });

    it('must refuse a tree without a node of the rule', () => {
      expect(() => DIGIT.in(parsed(PORT, 'h')).only()).toThrow(
        new RangeError('Expected exactly one node, found 0')
      );
    });

    it('must refuse an alternative that may not be taken', () => {
      expect(() =>
        SIGN.in(parsed(SIGN, '+')).elements().alternative(0).only()
      ).toThrow(
        new RangeError('Exactly one node is not guaranteed at /choice[0]')
      );
    });

    it('must refuse an element that may be missing', () => {
      const DIGITS = new Rule('digits', () => DIGIT.many());

      expect(() =>
        DIGITS.in(parsed(DIGITS, '1')).elements().element(0).only()
      ).toThrow(
        new RangeError('Exactly one node is not guaranteed at /element[0]')
      );
    });

    it('must refuse the nodes within a node', () => {
      expect(() => PORT.in(parsed(PORT, 'h:1')).within(DIGIT).only()).toThrow(
        new RangeError('Exactly one node is not guaranteed at /within')
      );
    });

    it('must refuse a part that may be missing', () => {
      expect(() =>
        PORT.in(parsed(PORT, 'h:1')).elements().at(1).value().only()
      ).toThrow(
        new RangeError('Exactly one node is not guaranteed at /option')
      );
    });
  });

  describe('set', () => {
    it('must parse text with the codec of the focus and set it', () => {
      const set = DIGIT.in(parsed(PORT, 'h:12')).set('7');

      assert(set.ok());
      expect(String(set.value())).toBe('h:77');
    });

    it('must report text the focus does not accept', () => {
      const set = DIGIT.in(parsed(PORT, 'h:12')).set('x');

      assert(!set.ok());
      expect(String(set.error())).toBe("Expected DIGIT, got 'x'");
    });

    it('must create a missing part from text', () => {
      const set = PORT.in(parsed(PORT, 'h'))
        .elements()
        .at(1)
        .value()
        .at(1)
        .set('80');

      assert(set.ok());
      expect(String(set.value())).toBe('h:80');
    });

    it('must report text a missing part does not accept', () => {
      const set = PORT.in(parsed(PORT, 'h'))
        .elements()
        .at(1)
        .value()
        .at(1)
        .set('x');

      assert(!set.ok());
      expect(String(set.error())).toBe(
        "Expected DIGIT or end of input, got 'x'"
      );
    });

    it('must create a missing part even from its default text', () => {
      const set = PORT.in(parsed(PORT, 'h'))
        .elements()
        .at(1)
        .value()
        .at(1)
        .set('');

      assert(set.ok());
      expect(String(set.value())).toBe('h:');
    });

    it('must create a missing part even from its default value', () => {
      expect(
        String(
          PORT.in(parsed(PORT, 'h'))
            .elements()
            .at(1)
            .value()
            .at(1)
            .set(new Repetition([]))
        )
      ).toBe('h:');
    });

    it('must take another alternative even from its default text', () => {
      const set = SIGN.in(parsed(SIGN, '+')).elements().alternative(1).set('-');

      assert(set.ok());
      expect(String(set.value())).toBe('-');
    });

    describe('in a missing place whose parts have no default', () => {
      const RELEASE = new Rule('release', () => DIGIT.oneOrMore());

      const VERSION = new Rule('version', codec =>
        codec.sequence(
          DIGIT,
          codec.sequence(codec.literal('-'), RELEASE).optional()
        )
      );

      it('must create the place around the text', () => {
        const set = VERSION.in(parsed(VERSION, '1')).to(RELEASE).set('23');

        assert(set.ok());
        expect(String(set.value())).toBe('1-23');
      });

      it('must create the place around the value', () => {
        expect(
          String(
            VERSION.in(parsed(VERSION, '1'))
              .to(RELEASE)
              .set(parsed(RELEASE, '23'))
          )
        ).toBe('1-23');
      });

      it('must create the place around the text of a part reached step by step', () => {
        const set = VERSION.in(parsed(VERSION, '1'))
          .elements()
          .at(1)
          .value()
          .at(1)
          .set('23');

        assert(set.ok());
        expect(String(set.value())).toBe('1-23');
      });

      it('must create the place around the text of any of several rules', () => {
        const set = VERSION.in(parsed(VERSION, '1'))
          .to(RELEASE.as('release'))
          .set('23');

        assert(set.ok());
        expect(String(set.value())).toBe('1-23');
      });

      it('must report text the place does not accept', () => {
        const set = VERSION.in(parsed(VERSION, '1')).to(RELEASE).set('x');

        assert(!set.ok());
        expect(String(set.error())).toBe("Expected release, got 'x'");
      });
    });

    describe('in a missing place that only some alternatives can hold', () => {
      const NAME = new Rule('name', () => DIGIT.oneOrMore());

      const VALUE = new Rule('value', () => DIGIT.many());

      const PAIR = new Rule('pair', codec =>
        codec
          .sequence(NAME, codec.sequence(codec.literal('='), VALUE).optional())
          .or(codec.sequence(codec.literal('='), VALUE))
      );

      const ENTRY = new Rule('entry', codec =>
        codec.sequence(codec.literal('&'), PAIR.optional())
      );

      const entry = () => ENTRY.in(parsed(ENTRY, '&'));

      it('must create the place through the first alternative that holds the text', () => {
        const set = entry().to(NAME).set('1');

        assert(set.ok());
        expect(String(set.value())).toBe('&1');
      });

      it('must create the place through an alternative that holds the text alone', () => {
        const set = entry().to(VALUE).set('2');

        assert(set.ok());
        expect(String(set.value())).toBe('&=2');
      });

      it('must create the place through an alternative that holds the text alone, keeping a part it lacks', () => {
        const set = entry().to(VALUE).keeping(NAME).set('2');

        assert(set.ok());
        expect(String(set.value())).toBe('&=2');
      });

      it('must create the place around the text of any of several rules', () => {
        const set = entry().to(VALUE.as('value')).set('2');

        assert(set.ok());
        expect(String(set.value())).toBe('&=2');
      });

      it('must create the place around a value', () => {
        expect(String(entry().to(VALUE).set(parsed(VALUE, '2')))).toBe('&=2');
      });

      it('must create the place when edited', () => {
        const edited = entry()
          .to(VALUE)
          .edit(text => `${text}2`);

        assert(edited.ok());
        expect(String(edited.value())).toBe('&=2');
      });
    });

    describe('in a missing place that cannot be built', () => {
      const RELEASE = new Rule('release', () => DIGIT.oneOrMore());

      const BUILD = new Rule('build', () => DIGIT.oneOrMore());

      const VERSION = new Rule('version', codec =>
        codec.sequence(
          DIGIT,
          codec
            .sequence(codec.literal('-'), RELEASE, codec.literal('+'), BUILD)
            .optional()
        )
      );

      it('must refuse to set text', () => {
        const set = VERSION.in(parsed(VERSION, '1')).to(RELEASE).set('2');

        assert(!set.ok());
        expect(String(set.error())).toBe('Expected build, got nothing');
      });

      it('must refuse to set a value', () => {
        expect(() =>
          VERSION.in(parsed(VERSION, '1')).to(RELEASE).set(parsed(RELEASE, '2'))
        ).toThrow(
          new RangeError(
            'Cannot build a missing place: Expected build, got nothing'
          )
        );
      });

      it('must refuse to edit', () => {
        const edited = VERSION.in(parsed(VERSION, '1'))
          .to(RELEASE)
          .edit(text => `${text}2`);

        assert(!edited.ok());
        expect(String(edited.error())).toBe('Expected release, got nothing');
      });
    });
  });

  describe('to', () => {
    const NUMBER = new Rule('number', () => DIGIT.many());

    const ADDRESS = new Rule('address', codec =>
      codec.sequence(
        codec.literal('h'),
        codec.sequence(codec.literal(':'), NUMBER).optional()
      )
    );

    it('must refuse a node of the rule that the rule cannot print', () => {
      const tree = parsed(SIGNED, '1');
      const letter = DIGIT.node(new Character(UnicodeScalarValue.of('x')));

      expect(() => SIGNED.in(tree).to(DIGIT).set(letter)).toThrow(
        new RangeError("'x' cannot take the place of /signed/choice[0]/DIGIT")
      );
    });

    it('must narrow to the one place of a rule within another', () => {
      expect(
        ADDRESS.in(parsed(ADDRESS, 'h:12')).to(NUMBER).find().map(String)
      ).toEqual(new Present('12'));
    });

    it('must find nothing where the place is missing', () => {
      expect(ADDRESS.in(parsed(ADDRESS, 'h')).to(NUMBER).find()).toEqual(
        new Absent()
      );
    });

    it('must create the parts around a missing place when set', () => {
      const set = ADDRESS.in(parsed(ADDRESS, 'h')).to(NUMBER).set('80');

      assert(set.ok());
      expect(String(set.value())).toBe('h:80');
    });

    it.each<[string, Rule.Any]>([
      ['a rule', NUMBER],
      ['a named union of rules', Rule.any(NUMBER).as('port')],
    ])(
      'must create the parts around a missing place of %s typed as any rule',
      (_, rule) => {
        const set = ADDRESS.in(parsed(ADDRESS, 'h')).to(rule).set('80');

        assert(set.ok());
        expect(String(set.value())).toBe('h:80');
      }
    );

    it('must fit any selection of the same tree', () => {
      expectTypeOf(ADDRESS.in(parsed(ADDRESS, 'h')).to(NUMBER)).toExtend<
        Selection.Any<Rule.Selected<typeof ADDRESS>>
      >();
    });

    it('must create a missing place even from its default text', () => {
      const set = ADDRESS.in(parsed(ADDRESS, 'h')).to(NUMBER).set('');

      assert(set.ok());
      expect(String(set.value())).toBe('h:');
    });

    it('must leave a missing place missing when nothing changes', () => {
      const tree = parsed(ADDRESS, 'h');

      expect(
        ADDRESS.in(tree)
          .to(NUMBER)
          .modify(number => number)
      ).toEqual(tree);
    });

    it('must continue from the steps taken before it', () => {
      const set = ADDRESS.in(parsed(ADDRESS, 'h'))
        .elements()
        .at(1)
        .to(NUMBER)
        .set('80');

      assert(set.ok());
      expect(String(set.value())).toBe('h:80');
    });

    it('must refuse to take another alternative to create a missing place', () => {
      const AMOUNT = new Rule('amount', codec =>
        codec.choice(
          codec.literal('+'),
          codec.sequence(codec.literal('-'), NUMBER)
        )
      );

      const result = AMOUNT.in(parsed(AMOUNT, '+')).to(NUMBER).set('5');

      assert(!result.ok());
      expect(result.error()).toEqual(new Misfit('number', '5'));
    });

    it('must refuse text it does not accept for a missing place it cannot create', () => {
      const AMOUNT = new Rule('amount', codec =>
        codec.choice(
          codec.literal('+'),
          codec.sequence(codec.literal('-'), NUMBER)
        )
      );

      const result = AMOUNT.in(parsed(AMOUNT, '+')).to(NUMBER).set('x');

      assert(!result.ok());
      expect(String(result.error())).toBe(
        "Expected number or end of input, got 'x'"
      );
    });

    it('must refuse to take another alternative to put a node in a missing place', () => {
      const AMOUNT = new Rule('amount', codec =>
        codec.choice(
          codec.literal('+'),
          codec.sequence(codec.literal('-'), NUMBER)
        )
      );

      expect(() =>
        AMOUNT.in(parsed(AMOUNT, '+')).to(NUMBER).set(parsed(NUMBER, '5'))
      ).toThrow(new RangeError("Cannot place number '5'"));
    });

    describe('from a place that is missing', () => {
      const MINUS = new Rule('minus', codec =>
        codec.sequence(codec.literal('-'), NUMBER)
      );

      const AMOUNT = new Rule('amount', codec =>
        codec.choice(codec.literal('+'), MINUS)
      );

      it('must refuse text where another alternative would create the place', () => {
        const result = AMOUNT.in(parsed(AMOUNT, '+'))
          .to(MINUS)
          .to(NUMBER)
          .set('5');

        assert(!result.ok());
        expect(result.error()).toEqual(new Misfit('number', '5'));
      });

      it('must refuse a node where another alternative would create the place', () => {
        expect(() =>
          AMOUNT.in(parsed(AMOUNT, '+'))
            .to(MINUS)
            .to(NUMBER)
            .set(parsed(NUMBER, '5'))
        ).toThrow(new RangeError("Cannot place number '5'"));
      });
    });

    it('must refuse to edit a missing place it cannot create', () => {
      const AMOUNT = new Rule('amount', codec =>
        codec.choice(
          codec.literal('+'),
          codec.sequence(codec.literal('-'), NUMBER)
        )
      );

      const result = AMOUNT.in(parsed(AMOUNT, '+'))
        .to(NUMBER)
        .edit(() => '5');

      assert(!result.ok());
      expect(String(result.error())).toBe('Expected number, got nothing');
    });

    describe('on routes that cannot meet in one tree', () => {
      const PATH = new Rule('path', codec =>
        codec.sequence(codec.literal('/'), NUMBER.optional())
      );

      const LOCATION = new Rule('location', codec =>
        codec.choice(
          codec.sequence(codec.literal('h'), codec.literal(':'), PATH),
          PATH
        )
      );

      const number = (input: string) =>
        LOCATION.in(parsed(LOCATION, input)).to(NUMBER);

      const set = (input: string, text: string) => {
        const result = number(input).set(text);

        assert(result.ok());

        return String(result.value());
      };

      it('must narrow to the place on whichever route the tree takes', () => {
        expect(number('h:/12').find().map(String)).toEqual(new Present('12'));
        expect(number('/34').find().map(String)).toEqual(new Present('34'));
      });

      it('must set the place on whichever route the tree takes', () => {
        expect(set('h:/12', '7')).toBe('h:/7');
        expect(set('/34', '7')).toBe('/7');
      });

      it('must create a missing place on the route the tree takes', () => {
        expect(set('h:/', '7')).toBe('h:/7');
        expect(set('/', '7')).toBe('/7');
      });

      it('must step into the place on whichever route the tree takes', () => {
        const result = number('/34').elements().element(-1).set('5');

        assert(result.ok());
        expect(String(result.value())).toBe('/35');
      });
    });

    it('must refuse a rule found in more than one place', () => {
      const RANGE = new Rule('range', codec =>
        codec.sequence(NUMBER, codec.literal('-'), NUMBER)
      );

      expect(() => RANGE.in(parsed(RANGE, '1-2')).to(NUMBER)).toThrow(
        new RangeError(
          'Routes /range/sequence[0]/number and /range/sequence[2]/number can meet in one tree'
        )
      );
    });

    it('must refuse a rule found only within a repetition, pointing to within', () => {
      expect(() => NUMBER.in(parsed(NUMBER, '12')).to(DIGIT)).toThrow(
        new RangeError(
          '0 routes lead to DIGIT, found only where repeated; select with within instead'
        )
      );
    });

    it('must refuse several rules found only within a repetition, pointing to within', () => {
      expect(() => NUMBER.in(parsed(NUMBER, '12')).to(Rule.any(DIGIT))).toThrow(
        new RangeError(
          '0 routes lead to DIGIT, found only where repeated; select with within instead'
        )
      );
    });
  });

  describe('to several rules', () => {
    const ALPHA = new Rule('ALPHA', codec => codec.character(['a', 'z']));

    const ABEMPTY = new Rule('abempty', codec =>
      codec.sequence(codec.literal('/'), ALPHA).many()
    );

    const ABSOLUTE = new Rule('absolute', codec =>
      codec.sequence(codec.literal('/'), ALPHA.many())
    );

    const ROOTLESS = new Rule('rootless', codec =>
      codec.sequence(ALPHA, ALPHA.many())
    );

    const EMPTY = new Rule('empty', codec => codec.literal(''));

    const IRI = new Rule('iri', codec =>
      codec.sequence(
        ALPHA,
        codec.literal(':'),
        codec.choice(
          codec.sequence(codec.literal('//'), ALPHA.many(), ABEMPTY),
          ABSOLUTE,
          ROOTLESS,
          EMPTY
        )
      )
    );

    const PATH = Rule.any(ABEMPTY, ABSOLUTE, ROOTLESS, EMPTY);

    const path = (input: string) => IRI.in(parsed(IRI, input)).to(PATH);

    const set = (input: string, text: string) => {
      const result = path(input).set(text);

      assert(result.ok());

      return result.value();
    };

    it('must narrow to whichever of the rules the tree has', () => {
      expect(path('s:/a').find().map(String)).toEqual(new Present('/a'));
      expect(path('s://h/a').find().map(String)).toEqual(new Present('/a'));
      expect(path('s:ab').find().map(String)).toEqual(new Present('ab'));
    });

    it('must keep the rule the tree has when it accepts the text', () => {
      const tree = set('s:/a', '/b');

      expect(String(tree)).toBe('s:/b');
      expect(IRI.in(tree).to(ABSOLUTE).find().present()).toBe(true);
    });

    it('must take another alternative whose rule accepts the text', () => {
      const tree = set('s:', 'ab');

      expect(String(tree)).toBe('s:ab');
      expect(IRI.in(tree).to(ROOTLESS).find().present()).toBe(true);
    });

    it('must take another alternative even for the text it has by default', () => {
      const tree = set('s:ab', '');

      expect(String(tree)).toBe('s:');
      expect(IRI.in(tree).to(EMPTY).find().present()).toBe(true);
    });

    it('must take the alternative of a node of another of the rules', () => {
      const tree = path('s:/a').set(parsed(ROOTLESS, 'ab'));

      expect(String(tree)).toBe('s:ab');
      expect(IRI.in(tree).to(ROOTLESS).find().present()).toBe(true);
    });

    it('must refuse a node of a rule that cannot take the place', () => {
      expect(() => path('s:/a').set(parsed(ABEMPTY, '/b'))).toThrow(
        new RangeError(
          "'/b' cannot take the place of /iri/sequence[2]/choice[1]/absolute"
        )
      );
    });

    it('must rewrite the text the tree has', () => {
      const edited = path('s:/a').edit(text => `${text}b`);

      assert(edited.ok());
      expect(String(edited.value())).toBe('s:/ab');
    });

    it('must refuse text the rule cannot take without changing the parts around it', () => {
      expect(path('s://h/a').set('b').ok()).toBe(false);
    });

    it('must report why none of the rules accepts the text', () => {
      const result = path('s:ab').set('1');

      assert(!result.ok());
      expect(String(result.error())).toBe(
        "Expected abempty, end of input, absolute, or rootless, got '1'"
      );
    });

    it('must refuse text another of the rules accepts as a misfit', () => {
      const result = path('s://h/a').set('b');

      assert(!result.ok());
      expect(result.error()).toEqual(new Misfit('rootless', 'b'));
    });

    it('must refuse an edit another of the rules accepts as a misfit', () => {
      const result = path('s://h/a').edit(text => text.slice(1));

      assert(!result.ok());
      expect(result.error()).toEqual(new Misfit('rootless', 'a'));
    });

    it('must prefer the rule the tree has over an earlier alternative', () => {
      const WORD = new Rule('word', () => ALPHA.many());

      const NAME = new Rule('name', codec => codec.choice(ALPHA, DIGIT).many());

      const TAG = new Rule('tag', codec => codec.choice(WORD, NAME));

      const result = TAG.in(parsed(TAG, '1')).to(Rule.any(WORD, NAME)).set('a');

      assert(result.ok());
      expect(TAG.in(result.value()).to(NAME).find().present()).toBe(true);
    });

    it('must create a missing place on the way to it', () => {
      const NUMBER = new Rule('number', () => DIGIT.many());

      const ADDRESS = new Rule('address', codec =>
        codec.sequence(
          codec.literal('h'),
          codec.sequence(codec.literal(':'), NUMBER).optional()
        )
      );

      const result = ADDRESS.in(parsed(ADDRESS, 'h'))
        .to(Rule.any(NUMBER))
        .set('80');

      assert(result.ok());
      expect(String(result.value())).toBe('h:80');
    });

    it('must create a missing place on the way to it even from its default text', () => {
      const NUMBER = new Rule('number', () => DIGIT.many());

      const ADDRESS = new Rule('address', codec =>
        codec.sequence(
          codec.literal('h'),
          codec.sequence(codec.literal(':'), NUMBER).optional()
        )
      );

      const result = ADDRESS.in(parsed(ADDRESS, 'h'))
        .to(Rule.any(NUMBER))
        .set('');

      assert(result.ok());
      expect(String(result.value())).toBe('h:');
    });

    it('must refuse to take another alternative to create a missing place', () => {
      const NUMBER = new Rule('number', () => DIGIT.many());

      const AMOUNT = new Rule('amount', codec =>
        codec.choice(
          codec.literal('+'),
          codec.sequence(codec.literal('-'), NUMBER)
        )
      );

      const result = AMOUNT.in(parsed(AMOUNT, '+'))
        .to(Rule.any(NUMBER))
        .set('5');

      assert(!result.ok());
      expect(result.error()).toEqual(new Misfit('number', '5'));
    });

    it('must refuse to take another alternative to put a node in a missing place', () => {
      const NUMBER = new Rule('number', () => DIGIT.many());

      const AMOUNT = new Rule('amount', codec =>
        codec.choice(
          codec.literal('+'),
          codec.sequence(codec.literal('-'), NUMBER)
        )
      );

      expect(() =>
        AMOUNT.in(parsed(AMOUNT, '+'))
          .to(Rule.any(NUMBER))
          .set(parsed(NUMBER, '5'))
      ).toThrow(new RangeError("Cannot place number '5'"));
    });

    it('must remove whichever of the rules the tree has', () => {
      const NUMBER = new Rule('number', () => DIGIT.many());

      const ADDRESS = new Rule('address', codec =>
        codec.sequence(
          codec.literal('h'),
          codec.sequence(codec.literal(':'), NUMBER).optional()
        )
      );

      expect(
        String(
          removed(
            ADDRESS.in(parsed(ADDRESS, 'h:12')).to(Rule.any(NUMBER)).remove()
          )
        )
      ).toBe('h');
    });

    it('must refuse rules that can meet in one tree', () => {
      const RANGE = new Rule('range', codec =>
        codec.sequence(ALPHA, codec.literal('-'), DIGIT)
      );

      expect(() =>
        RANGE.in(parsed(RANGE, 'a-1')).to(Rule.any(ALPHA, DIGIT))
      ).toThrow(
        new RangeError(
          'Routes /range/sequence[0]/ALPHA and /range/sequence[2]/DIGIT can meet in one tree'
        )
      );
    });

    it('must type the selection as the nodes of any of the rules', () => {
      expectTypeOf(path('s:').find()).toEqualTypeOf<
        Maybe<
          | Rule.Value<typeof ABEMPTY>
          | Rule.Value<typeof ABSOLUTE>
          | Rule.Value<typeof ROOTLESS>
          | Rule.Value<typeof EMPTY>
        >
      >();
    });

    it('must not take the grammar of one rule for several', () => {
      type Tree = Rule.Value<typeof IRI>;

      expectTypeOf(IRI.in(parsed(IRI, 's:')).to(EMPTY)).toExtend<
        Selection<Tree, Rule.Value<typeof EMPTY>>
      >();
      expectTypeOf(path('s:')).not.toExtend<
        Selection<Tree, Rule.Selected<typeof PATH>>
      >();
    });

    it('must not take the grammar of one rule for a rule reached as one of several, keeping parts or not', () => {
      type Tree = Rule.Value<typeof IRI>;

      type Absolute = Rule.Value<typeof ABSOLUTE>;

      const tree = parsed(IRI, 's:/a');
      const one = IRI.in(tree).to(ABSOLUTE);
      const several = IRI.in(tree).to(Rule.any(ABSOLUTE));

      expectTypeOf(one).toExtend<Selection<Tree, Absolute>>();
      expectTypeOf(one.keeping(ALPHA)).toExtend<
        Selection.Keeping<Tree, Absolute>
      >();
      expectTypeOf(several).not.toExtend<Selection<Tree, Absolute>>();
      expectTypeOf(several.keeping(ALPHA)).not.toExtend<
        Selection.Keeping<Tree, Absolute>
      >();
    });

    it('must select the nodes of a rule within whichever of the rules the tree has', () => {
      expect(
        path('s://h/a/b').within(ALPHA).values().map(String).toArray()
      ).toEqual(['a', 'b']);
    });
  });

  describe('to a rule beyond several rules', () => {
    const ALPHA = new Rule('ALPHA', codec => codec.character(['a', 'z']));

    const NUMBER = new Rule('number', () => DIGIT.many());

    const IP = new Rule('ip', codec =>
      codec.sequence(codec.literal('#'), NUMBER)
    );

    const NAME = new Rule('name', codec =>
      codec.sequence(
        ALPHA,
        codec.sequence(codec.literal(':'), NUMBER).optional()
      )
    );

    const HOST = new Rule('host', codec => codec.choice(IP, NAME));

    const number = (input: string) =>
      HOST.in(parsed(HOST, input)).to(Rule.any(IP, NAME)).to(NUMBER);

    const set = (input: string, text: string) => {
      const result = number(input).set(text);

      assert(result.ok());

      return String(result.value());
    };

    it('must narrow within whichever of the rules the tree has', () => {
      expect(number('#12').find().map(String)).toEqual(new Present('12'));
      expect(number('a:3').find().map(String)).toEqual(new Present('3'));
      expect(number('a').find()).toEqual(new Absent());
    });

    it('must set within whichever of the rules the tree has', () => {
      expect(set('#12', '7')).toBe('#7');
      expect(set('a:3', '7')).toBe('a:7');
    });

    it('must create a missing place within the rule the tree has', () => {
      expect(set('a', '7')).toBe('a:7');
    });

    it('must create a missing place within the first of the rules that fits', () => {
      const AT = new Rule('at', codec =>
        codec.sequence(codec.literal('@'), codec.choice(IP, NAME).optional())
      );

      const result = AT.in(parsed(AT, '@'))
        .to(Rule.any(IP, NAME))
        .to(NUMBER)
        .set('7');

      assert(result.ok());
      expect(String(result.value())).toBe('@#7');
    });

    it('must name the rules that do not guarantee the place', () => {
      expect(() => number('#12').only()).toThrow(
        new RangeError('Exactly one node is not guaranteed at /name')
      );
    });

    it('must narrow within a named rule', () => {
      const address = (input: string) =>
        HOST.in(parsed(HOST, input)).to(IP.as('address')).to(NUMBER);

      expect(address('#12').find().map(String)).toEqual(new Present('12'));
      expect(address('a:3').find()).toEqual(new Absent());
    });

    it('must narrow within the rules a selection starts from', () => {
      const tree = parsed(HOST, 'a:3');

      expect(Rule.any(IP, NAME).in(tree).to(NUMBER).find().map(String)).toEqual(
        new Present('3')
      );
      expect(NAME.as('x').in(tree).to(NUMBER).find().map(String)).toEqual(
        new Present('3')
      );
    });

    it('must create a missing place within the rule a selection starts from', () => {
      const result = Rule.any(IP, NAME)
        .in(parsed(HOST, 'a'))
        .to(NUMBER)
        .set('7');

      assert(result.ok());
      expect(String(result.value())).toBe('a:7');
    });

    describe('some of which cannot hold it', () => {
      const LOCAL = new Rule('local', codec => codec.literal('~'));

      const PLACE = new Rule('place', codec => codec.choice(IP, LOCAL));

      it('must narrow within whichever of the rules the tree has', () => {
        const within = (input: string) =>
          PLACE.in(parsed(PLACE, input)).to(Rule.any(IP, LOCAL)).to(NUMBER);

        expect(within('#12').find().map(String)).toEqual(new Present('12'));
        expect(within('~').find()).toEqual(new Absent());
      });

      it('must name the rules that cannot hold the place', () => {
        expect(() =>
          PLACE.in(parsed(PLACE, '#12'))
            .to(Rule.any(IP, LOCAL))
            .to(NUMBER)
            .only()
        ).toThrow(
          new RangeError('Exactly one node is not guaranteed at /local')
        );
      });

      it('must narrow to several rules within whichever of the rules the tree has', () => {
        expect(
          PLACE.in(parsed(PLACE, '#12'))
            .to(Rule.any(IP, LOCAL))
            .to(Rule.any(NUMBER))
            .find()
            .map(String)
        ).toEqual(new Present('12'));
      });

      it('must narrow within the rules a selection starts from', () => {
        expect(
          Rule.any(IP, LOCAL)
            .in(parsed(PLACE, '#12'))
            .to(NUMBER)
            .find()
            .map(String)
        ).toEqual(new Present('12'));
      });

      it('must narrow to several rules within the rules a selection starts from', () => {
        expect(
          Rule.any(IP, LOCAL)
            .in(parsed(PLACE, '#12'))
            .to(Rule.any(NUMBER))
            .find()
            .map(String)
        ).toEqual(new Present('12'));
      });

      it('must refuse a rule that none of the rules can hold', () => {
        expect(() =>
          PLACE.in(parsed(PLACE, '~')).to(Rule.any(LOCAL)).to(NUMBER)
        ).toThrow(new RangeError('0 routes lead to number'));
      });
    });

    it('must type the selection as the nodes of the rule', () => {
      expectTypeOf(number('#12').find()).toEqualTypeOf<
        Maybe<Rule.Value<typeof NUMBER>>
      >();
    });
  });

  describe('keeping', () => {
    const ALPHA = new Rule('ALPHA', codec => codec.character(['a', 'z']));

    const SEGMENT = new Rule('segment', codec =>
      codec.choice(ALPHA, DIGIT, codec.literal(':')).many()
    );

    const ABEMPTY = new Rule('path-abempty', codec =>
      codec.sequence(codec.literal('/'), SEGMENT).many()
    );

    const ABSOLUTE = new Rule('path-absolute', codec =>
      codec.sequence(
        codec.literal('/'),
        codec
          .sequence(
            codec.choice(ALPHA, DIGIT, codec.literal(':')).oneOrMore(),
            codec.sequence(codec.literal('/'), SEGMENT).many()
          )
          .optional()
      )
    );

    const ROOTLESS = new Rule('path-rootless', codec =>
      codec.sequence(
        codec.choice(ALPHA, DIGIT, codec.literal(':')).oneOrMore(),
        codec.sequence(codec.literal('/'), SEGMENT).many()
      )
    );

    const EMPTY = new Rule('path-empty', codec => codec.literal(''));

    const PORT_NUMBER = new Rule('port', () => DIGIT.many());

    const AUTHORITY = new Rule('authority', codec =>
      codec.sequence(
        ALPHA.many(),
        codec.sequence(codec.literal(':'), PORT_NUMBER).optional()
      )
    );

    const HIER = new Rule('hier-part', codec =>
      codec.choice(
        codec.sequence(codec.literal('//'), AUTHORITY, ABEMPTY),
        ABSOLUTE,
        ROOTLESS,
        EMPTY
      )
    );

    const QUERY = new Rule('query', () => ALPHA.many());

    const URI = new Rule('URI', codec =>
      codec.sequence(
        ALPHA,
        codec.literal(':'),
        HIER,
        codec.sequence(codec.literal('?'), QUERY).optional()
      )
    );

    const PATH = Rule.any(ABEMPTY, ABSOLUTE, ROOTLESS, EMPTY).as('path');

    const authority = (input: string, text: string) => {
      const result = URI.in(parsed(URI, input))
        .to(AUTHORITY)
        .keeping(PATH)
        .set(text);

      assert(result.ok());

      return String(result.value());
    };

    it('must step into the parts of the place it keeps parts around', () => {
      const port = URI.in(parsed(URI, 'a://h:80/p'))
        .to(AUTHORITY)
        .keeping(PATH)
        .elements()
        .at(1)
        .value()
        .at(1);

      expect(port.find().map(String)).toEqual(new Present('80'));
    });

    it('must switch to the alternative that holds the place, keeping the parts', () => {
      expect(authority('a:/p', 'h')).toBe('a://h/p');
      expect(authority('a:/', 'h')).toBe('a://h/');
      expect(authority('a:', 'h')).toBe('a://h');
      expect(authority('a:/p?q', 'h')).toBe('a://h/p?q');
    });

    it('must switch from a selection made from any rule', () => {
      const root: Rule.Any = URI;
      const set = root
        .in(parsed(URI, 'a:/p'))
        .to(AUTHORITY)
        .keeping(PATH)
        .set('h');
      const origin = root
        .in(parsed(URI, 'a://h/p'))
        .to(AUTHORITY)
        .keeping(PATH)
        .remove();

      assert(set.ok());
      assert(origin.ok());
      expect(String(set.value())).toBe('a://h/p');
      expect(String(origin.value())).toBe('a:/p');
    });

    it('must switch to set any of several rules from text', () => {
      const set = (input: string, target: Rule.Any) => {
        const result = URI.in(parsed(URI, input))
          .to(HIER)
          .to(target)
          .keeping(PATH)
          .set('h');

        assert(result.ok());

        return String(result.value());
      };

      expect(set('a:/p', AUTHORITY.as('authority'))).toBe('a://h/p');
      expect(set('a:', Rule.any(AUTHORITY))).toBe('a://h');
    });

    it('must refuse to switch to set any of several rules from text they do not accept', () => {
      const result = URI.in(parsed(URI, 'a:/p'))
        .to(HIER)
        .to(AUTHORITY.as('authority'))
        .keeping(PATH)
        .set('!');

      assert(!result.ok());
      expect(String(result.error())).toBe(
        "Expected authority or end of input, got '!'"
      );
    });

    it('must refuse text it does not accept over an alternative that cannot be built', () => {
      const RELATIVE = new Rule('relative-ref', codec =>
        codec.choice(
          codec.sequence(codec.literal('//'), AUTHORITY, ABEMPTY),
          ROOTLESS,
          EMPTY
        )
      );
      const REFERENCE = new Rule('reference', codec =>
        codec.choice(URI, RELATIVE)
      );

      const result = REFERENCE.in(parsed(REFERENCE, ''))
        .to(AUTHORITY.as('authority'))
        .keeping(PATH)
        .set('a!');

      assert(!result.ok());
      expect(String(result.error())).toBe(
        'Expected ALPHA, ":", or end of input, got \'!\''
      );
    });

    it('must refuse to switch to set a rule from text it does not accept', () => {
      const result = URI.in(parsed(URI, 'a:/p'))
        .to(AUTHORITY)
        .keeping(PATH)
        .set('!');

      assert(!result.ok());
      expect(String(result.error())).toBe(
        "Expected authority or end of input, got '!'"
      );
    });

    it('must refuse to switch to set any of several rules from text when a kept part cannot follow', () => {
      const result = URI.in(parsed(URI, 'a:b'))
        .to(HIER)
        .to(AUTHORITY.as('authority'))
        .keeping(PATH)
        .set('h');

      assert(!result.ok());
      expect(result.error()).toEqual(new Displacement('path', 'b'));
    });

    it('must read like any selection while keeping parts', () => {
      const keeping = URI.in(parsed(URI, 'a://h/p'))
        .to(AUTHORITY)
        .keeping(PATH);

      expect(keeping.find().map(String)).toEqual(new Present('h'));
      expect(keeping.values().map(String).toArray()).toEqual(['h']);
    });

    it('must keep no parts in the selections it narrows to', () => {
      const port = URI.in(parsed(URI, 'a://h/p'))
        .to(AUTHORITY)
        .keeping(PATH)
        .to(PORT_NUMBER);

      expectTypeOf(port.set('80')).toEqualTypeOf<
        Misfit.Written<Rule.Selected<typeof URI>>
      >();

      const set = port.set('80');

      assert(set.ok());
      expect(String(set.value())).toBe('a://h:80/p');
    });

    it('must let a plain selection stand for one that keeps parts', () => {
      expectTypeOf<
        Selection<Rule.Selected<typeof URI>, Rule.Selected<typeof AUTHORITY>>
      >().toExtend<
        Selection.Keeping<
          Rule.Selected<typeof URI>,
          Rule.Selected<typeof AUTHORITY>
        >
      >();
    });

    it('must set a place that is there without switching', () => {
      expect(authority('a://g/p', 'h')).toBe('a://h/p');
    });

    describe('among alternatives that each hold the place', () => {
      const AMOUNT = new Rule('amount', () => DIGIT.oneOrMore());

      it('must switch to the alternative that adds the least text', () => {
        const PRICE = new Rule('price', codec =>
          codec.choice(
            codec.literal('-'),
            codec.sequence(codec.literal('['), AMOUNT, codec.literal(']')),
            AMOUNT
          )
        );

        const set = PRICE.in(parsed(PRICE, '-')).to(AMOUNT).keeping().set('5');

        assert(set.ok());
        expect(String(set.value())).toBe('5');
      });

      it('must switch to the first of the alternatives that add as much text', () => {
        const PRICE = new Rule('price', codec =>
          codec.choice(
            codec.literal('-'),
            codec.sequence(codec.literal('['), AMOUNT, codec.literal(']')),
            codec.sequence(codec.literal('('), AMOUNT, codec.literal(')'))
          )
        );

        const set = PRICE.in(parsed(PRICE, '-')).to(AMOUNT).keeping().set('5');

        assert(set.ok());
        expect(String(set.value())).toBe('[5]');
      });

      it('must switch to an alternative it can build over a later one it cannot', () => {
        const CURRENCY = new Rule('currency', codec =>
          codec.character(['a', 'z']).oneOrMore()
        );

        const PRICE = new Rule('price', codec =>
          codec.choice(
            codec.literal('-'),
            codec.sequence(codec.literal('['), AMOUNT, codec.literal(']')),
            codec.sequence(AMOUNT, CURRENCY)
          )
        );

        const set = PRICE.in(parsed(PRICE, '-')).to(AMOUNT).keeping().set('5');

        assert(set.ok());
        expect(String(set.value())).toBe('[5]');
      });
    });

    it('must switch around all of the text set', () => {
      expect(authority('a:/p', 'h:80')).toBe('a://h:80/p');
    });

    it('must switch to reach a place within the alternative', () => {
      const result = URI.in(parsed(URI, 'a:/p'))
        .to(PORT_NUMBER)
        .keeping(PATH)
        .set('80');

      assert(result.ok());
      expect(String(result.value())).toBe('a://:80/p');
    });

    it('must refuse to switch when a kept part cannot follow', () => {
      const result = URI.in(parsed(URI, 'a:b'))
        .to(AUTHORITY)
        .keeping(PATH)
        .set('h');

      assert(!result.ok());
      expect(result.error()).toEqual(new Displacement('path', 'b'));
    });

    it('must drop the parts it does not keep', () => {
      const result = URI.in(parsed(URI, 'a:/p'))
        .to(AUTHORITY)
        .keeping()
        .set('h');

      assert(result.ok());
      expect(String(result.value())).toBe('a://h');
    });

    it('must refuse to switch without keeping', () => {
      const result = URI.in(parsed(URI, 'a:/p')).to(AUTHORITY).set('h');

      assert(!result.ok());
      expect(result.error()).toEqual(new Misfit('authority', 'h'));
    });

    it('must refuse text it does not accept without keeping', () => {
      const result = URI.in(parsed(URI, 'a:/p'))
        .to(AUTHORITY.as('authority'))
        .set('a b');

      assert(!result.ok());
      expect(String(result.error())).toBe(
        'Expected ALPHA, ":", or end of input, got \' \''
      );
    });

    it('must take the first alternative that can be built', () => {
      const AMOUNT = new Rule('amount', () => DIGIT.oneOrMore());

      const MINUTES = new Rule('minutes', codec =>
        codec.sequence(AMOUNT, codec.literal('M'))
      );

      const DAYS = new Rule('days', codec =>
        codec.sequence(AMOUNT, codec.literal('D'))
      );

      const WEEKS = new Rule('weeks', codec =>
        codec.sequence(AMOUNT, codec.literal('W'))
      );

      const TIME = new Rule('time', codec =>
        codec.sequence(codec.literal('T'), MINUTES)
      );

      const DURATION = new Rule('duration', codec =>
        codec.sequence(
          codec.literal('P'),
          codec.choice(codec.sequence(DAYS, TIME.optional()), TIME, WEEKS)
        )
      );

      const result = DURATION.in(parsed(DURATION, 'P1W'))
        .to(MINUTES)
        .keeping()
        .set('5M');

      assert(result.ok());
      expect(String(result.value())).toBe('PT5M');
    });

    it('must keep several parts, each by its own rules', () => {
      const ABSOLUTE_PATH = new Rule('absolute-path', codec =>
        codec.sequence(codec.literal('/'), SEGMENT).oneOrMore()
      );

      const ORIGIN = new Rule('origin-form', codec =>
        codec.sequence(
          ABSOLUTE_PATH,
          codec.sequence(codec.literal('?'), QUERY).optional()
        )
      );

      const SCHEME = new Rule('scheme', () => ALPHA);

      const ABSOLUTE_URI = new Rule('absolute-URI', codec =>
        codec.sequence(
          SCHEME,
          codec.literal(':'),
          HIER,
          codec.sequence(codec.literal('?'), QUERY).optional()
        )
      );

      const TARGET = new Rule('request-target', codec =>
        codec.choice(ORIGIN, ABSOLUTE_URI)
      );

      const PATHS = Rule.any(ABSOLUTE_PATH, ABEMPTY, ABSOLUTE, EMPTY);

      const set = TARGET.in(parsed(TARGET, '/p?q'))
        .to(SCHEME)
        .keeping(PATHS, QUERY)
        .set('h');

      const origin = TARGET.in(parsed(TARGET, 'h://x/p?q'))
        .to(SCHEME)
        .keeping(PATHS, QUERY)
        .remove();

      assert(set.ok());
      assert(origin.ok());
      expect(String(set.value())).toBe('h:/p?q');
      expect(String(origin.value())).toBe('/p?q');
    });

    describe('when removing', () => {
      const unauthorized = (input: string) => {
        const result = URI.in(parsed(URI, input))
          .to(AUTHORITY)
          .keeping(PATH)
          .remove();

        assert(result.ok());

        return String(result.value());
      };

      it('must switch to another alternative without the place, keeping the parts', () => {
        expect(unauthorized('a://h/p')).toBe('a:/p');
        expect(unauthorized('a://h/')).toBe('a:/');
        expect(unauthorized('a://h')).toBe('a:');
        expect(unauthorized('a://h/p?q')).toBe('a:/p?q');
      });

      it('must switch when removing the place would also remove what it keeps', () => {
        const NAME = new Rule('name', codec =>
          codec.character(['a', 'z']).oneOrMore()
        );

        const VALUE = new Rule('value', codec =>
          codec.character(['0', '9']).oneOrMore()
        );

        const PAIR = new Rule('pair', codec =>
          codec.choice(
            codec.sequence(
              NAME,
              codec.sequence(codec.literal('='), VALUE).optional()
            ),
            codec.sequence(codec.literal('='), VALUE)
          )
        );

        const FORM = new Rule('form', codec =>
          codec
            .list(PAIR.optional(), codec.literal('&'), PAIR.optional())
            .many()
        );

        const first = FORM.in(parsed(FORM, 'a=1&b'))
          .elements()
          .first()
          .value()
          .to(NAME)
          .keeping(VALUE)
          .remove();
        const every = FORM.in(parsed(FORM, 'a=1&c=2'))
          .within(PAIR)
          .to(NAME)
          .keeping(VALUE)
          .remove();

        assert(first.ok());
        assert(every.ok());
        expect(String(first.value())).toBe('=1&b');
        expect(String(every.value())).toBe('=1&=2');
      });

      it('must switch only the places whose values pass, keeping parts before or after narrowing', () => {
        const NAME = new Rule('name', codec =>
          codec.character(['a', 'z']).oneOrMore()
        );

        const VALUE = new Rule('value', codec =>
          codec.character(['0', '9']).oneOrMore()
        );

        const PAIR = new Rule('pair', codec =>
          codec.choice(
            codec.sequence(
              NAME,
              codec.sequence(codec.literal('='), VALUE).optional()
            ),
            codec.sequence(codec.literal('='), VALUE)
          )
        );

        const FORM = new Rule('form', codec =>
          codec
            .list(PAIR.optional(), codec.literal('&'), PAIR.optional())
            .many()
        );

        const names = () =>
          FORM.in(parsed(FORM, 'a=1&c=2')).within(PAIR).to(NAME);
        const named = (name: Rule.Value<typeof NAME>) => String(name) === 'a';

        const after = names().where(named).keeping(VALUE).remove();
        const before = names().keeping(VALUE).where(named).remove();

        assert(after.ok());
        assert(before.ok());
        expect(String(after.value())).toBe('=1&c=2');
        expect(String(before.value())).toBe('=1&c=2');
      });

      it('must switch where the place it selects from holds an option that would lose what it keeps', () => {
        const NAME = new Rule('name', codec =>
          codec.character(['a', 'z']).oneOrMore()
        );

        const VALUE = new Rule('value', codec =>
          codec.character(['0', '9']).oneOrMore()
        );

        const PAIR = new Rule('pair', codec =>
          codec.choice(
            codec.sequence(NAME, codec.literal('='), VALUE).optional(),
            codec.sequence(codec.literal('='), VALUE)
          )
        );

        const result = PAIR.in(parsed(PAIR, 'a=1'))
          .to(NAME)
          .keeping(VALUE)
          .remove();

        assert(result.ok());
        expect(String(result.value())).toBe('=1');
      });

      it('must switch only the places whose removal would also remove what it keeps', () => {
        const NAME = new Rule('name', codec =>
          codec.character(['a', 'z']).oneOrMore()
        );

        const VALUE = new Rule('value', codec =>
          codec.character(['0', '9']).oneOrMore()
        );

        const PAIR = new Rule('pair', codec =>
          codec.choice(
            codec.sequence(
              NAME,
              codec.sequence(codec.literal('='), VALUE).optional()
            ),
            codec.sequence(codec.literal('='), VALUE)
          )
        );

        const FORM = new Rule('form', codec =>
          codec
            .list(PAIR.optional(), codec.literal('&'), PAIR.optional())
            .many()
        );

        const unnamed = (input: string) =>
          String(
            removed(
              FORM.in(parsed(FORM, input))
                .elements()
                .items()
                .to(PAIR)
                .to(NAME)
                .keeping(VALUE)
                .remove()
            )
          );

        expect(unnamed('a=1&b')).toBe('=1&');
        expect(unnamed('b&a=1&c')).toBe('&=1&');
      });

      it('must remove a place it can remove without switching', () => {
        const result = URI.in(parsed(URI, 'a://h:80/p'))
          .to(PORT_NUMBER)
          .keeping(PATH)
          .remove();

        assert(result.ok());
        expect(String(result.value())).toBe('a://h/p');
      });

      it('must refuse to remove when no other alternative keeps the parts', () => {
        const result = URI.in(parsed(URI, 'a://h//x'))
          .to(AUTHORITY)
          .keeping(PATH)
          .remove();

        assert(!result.ok());
        expect(result.error()).toEqual(new Displacement('path', '//x'));
      });

      it('must refuse to remove a place no other alternative can do without', () => {
        const FIRST = new Rule('first', () => DIGIT.oneOrMore());

        const SECOND = new Rule('second', () => DIGIT.oneOrMore());

        const MARKED = new Rule('marked', codec =>
          codec.choice(
            codec.sequence(codec.literal('#'), FIRST),
            codec.sequence(codec.literal('!'), SECOND)
          )
        );

        const result = MARKED.in(parsed(MARKED, '#1'))
          .to(FIRST)
          .keeping()
          .remove();

        assert(!result.ok());
        expect(result.error()).toBeInstanceOf(Omission);
      });

      it('must not switch without keeping', () => {
        const result = URI.in(parsed(URI, 'a://h/p')).to(AUTHORITY).remove();

        assert(!result.ok());
        expect(result.error()).toBeInstanceOf(Omission);
      });

      it('must switch away from any of several rules', () => {
        const result = URI.in(parsed(URI, 'a://h/p'))
          .to(Rule.any(AUTHORITY))
          .keeping(PATH)
          .remove();

        assert(result.ok());
        expect(String(result.value())).toBe('a:/p');
      });
    });

    it('must refuse to switch when the kept text would read as another part', () => {
      const HOST = new Rule('host', () => ALPHA.oneOrMore());

      const NUMBER = new Rule('number', () => DIGIT.oneOrMore());

      const TAIL = new Rule('tail', codec =>
        codec.choice(ALPHA, DIGIT, codec.literal(':')).many()
      );

      const THING = new Rule('thing', codec =>
        codec.choice(
          codec.sequence(
            codec.literal('//'),
            HOST,
            codec.sequence(codec.literal(':'), NUMBER).optional(),
            TAIL
          ),
          TAIL
        )
      );

      const result = THING.in(parsed(THING, ':80'))
        .to(HOST)
        .keeping(TAIL)
        .set('h');

      assert(!result.ok());
      expect(result.error()).toEqual(new Displacement('tail', ':80'));
    });
  });

  describe('within', () => {
    const PAIR = new Rule('pair', codec =>
      codec.sequence(PORT, codec.literal(','), PORT)
    );

    const second = (input: string) =>
      PAIR.in(parsed(PAIR, input)).elements().at(2);

    it('must select the outermost nodes of the rule within each value', () => {
      expect(
        second('h:12,h:34').within(DIGIT).values().map(String).toArray()
      ).toEqual(['3', '4']);
    });

    it('must select nothing within a value without the rule', () => {
      expect(second('h:12,h').within(DIGIT).find()).toEqual(new Absent());
    });

    it('must set text only within the values', () => {
      const set = second('h:12,h:34').within(DIGIT).set('7');

      assert(set.ok());
      expect(String(set.value())).toBe('h:12,h:77');
    });

    it('must edit text only within the values', () => {
      const edited = second('h:12,h:34')
        .within(DIGIT)
        .edit(digit => String(Number(digit) + 1));

      assert(edited.ok());
      expect(String(edited.value())).toBe('h:12,h:45');
    });

    it('must remove only within the values', () => {
      expect(String(removed(second('h:12,h:34').within(DIGIT).remove()))).toBe(
        'h:12,h:'
      );
    });

    it('must navigate from the nodes it selects', () => {
      const set = PAIR.in(parsed(PAIR, 'h:1,h:2'))
        .within(PORT)
        .elements()
        .at(1)
        .set(':5');

      assert(set.ok());
      expect(String(set.value())).toBe('h:5,h:5');
    });

    it('must type the selection as the nodes of the rule', () => {
      expectTypeOf(second('h,h').within(DIGIT).find()).toEqualTypeOf<
        Maybe<Rule.Value<typeof DIGIT>>
      >();
    });

    describe('several rules', () => {
      const ALPHA = new Rule('ALPHA', codec => codec.character(['a', 'z']));

      const WORD = new Rule('word', codec => codec.choice(DIGIT, ALPHA).many());

      const LABEL = new Rule('label', codec =>
        codec.sequence(WORD, codec.literal(':'), WORD)
      );

      const CHARACTERS = Rule.any(DIGIT, ALPHA);

      const right = (input: string) =>
        LABEL.in(parsed(LABEL, input)).elements().at(2);

      it('must select the nodes of any of the rules within each value', () => {
        expect(
          right('a1:b2').within(CHARACTERS).values().map(String).toArray()
        ).toEqual(['b', '2']);
      });

      it('must parse the text of each node with its own rule', () => {
        const edited = right('a1:b2')
          .within(CHARACTERS)
          .edit(text => (/\d/u.test(text) ? '9' : 'z'));

        assert(edited.ok());
        expect(String(edited.value())).toBe('a1:z9');
      });

      it('must refuse text none of the rules accepts', () => {
        const set = right('a1:b2').within(CHARACTERS).set('!');

        assert(!set.ok());
        expect(String(set.error())).toBe("Expected DIGIT or ALPHA, got '!'");
      });

      it('must refuse text only another of the rules accepts as a misfit', () => {
        const set = right('a1:b2').within(CHARACTERS).set('c');

        assert(!set.ok());
        expect(set.error()).toEqual(new Misfit('ALPHA', 'c'));
      });

      it('must remove the nodes of any of the rules', () => {
        expect(
          String(removed(right('a1:b2').within(CHARACTERS).remove()))
        ).toBe('a1:');
      });

      it('must type the selection as the nodes of any of the rules', () => {
        expectTypeOf(right('a:b').within(CHARACTERS).find()).toEqualTypeOf<
          Maybe<Rule.Value<typeof DIGIT> | Rule.Value<typeof ALPHA>>
        >();
      });

      it('must not take the grammar of one rule for several', () => {
        type Label = Rule.Value<typeof LABEL>;

        expectTypeOf(right('a:b').within(DIGIT)).toExtend<
          Selection<Label, Rule.Value<typeof DIGIT>>
        >();
        expectTypeOf(right('a:b').within(CHARACTERS)).not.toExtend<
          Selection<Label, Rule.Selected<typeof CHARACTERS>>
        >();
      });
    });
  });

  describe('edit', () => {
    it('must rewrite each selected part from its own text', () => {
      const edited = DIGIT.in(parsed(PORT, 'h:12')).edit(digit =>
        String(Number(digit) + 1)
      );

      assert(edited.ok());
      expect(String(edited.value())).toBe('h:23');
    });

    it('must refuse the whole edit when any text does not parse', () => {
      const edited = DIGIT.in(parsed(PORT, 'h:19')).edit(digit =>
        String(Number(digit) + 1)
      );

      assert(!edited.ok());
      expect(String(edited.error())).toBe("Expected end of input, got '0'");
    });

    it('must read the text of each selected part once', () => {
      const update = vi.fn((digit: string) => digit);

      DIGIT.in(parsed(PORT, 'h:12')).edit(update);

      expect(update.mock.calls).toEqual([['1'], ['2']]);
    });

    it('must create a missing part when its default text changes', () => {
      const edited = PORT.in(parsed(PORT, 'h'))
        .elements()
        .at(1)
        .value()
        .at(1)
        .edit(digits => digits || '80');

      assert(edited.ok());
      expect(String(edited.value())).toBe('h:80');
    });

    it('must refuse text a missing part does not accept', () => {
      const edited = PORT.in(parsed(PORT, 'h'))
        .elements()
        .at(1)
        .value()
        .at(1)
        .edit(() => 'x');

      assert(!edited.ok());
      expect(String(edited.error())).toBe(
        "Expected DIGIT or end of input, got 'x'"
      );
    });

    it('must leave a missing part missing when its default text stays', () => {
      const tree = parsed(PORT, 'h');
      const edited = PORT.in(tree)
        .elements()
        .at(1)
        .value()
        .at(1)
        .edit(digits => digits);

      assert(edited.ok());
      expect(edited.value()).toEqual(tree);
    });
  });

  describe('remove', () => {
    it('must remove the elements of a repetition it selects', () => {
      expect(String(removed(DIGIT.in(parsed(PORT, 'h:12')).remove()))).toBe(
        'h:'
      );
    });

    it('must remove a part reached by its rule, with what surrounds it', () => {
      const NUMBER = new Rule('number', () => DIGIT.many());
      const ADDRESS = new Rule('address', codec =>
        codec.sequence(
          codec.literal('h'),
          codec.sequence(codec.literal(':'), NUMBER).optional()
        )
      );

      expect(
        String(removed(ADDRESS.in(parsed(ADDRESS, 'h:80')).to(NUMBER).remove()))
      ).toBe('h');
    });

    describe('of the last element of a named list in an option', () => {
      const SEGMENT = new Rule('segment', codec =>
        codec.character(['a', 'z']).oneOrMore()
      );

      const SEGMENTS = new Rule('segments', codec =>
        codec.list(SEGMENT, codec.literal('/'), SEGMENT).many()
      );

      const ABSOLUTE = new Rule('absolute', codec =>
        codec.sequence(codec.literal('/'), SEGMENTS.optional())
      );

      const segments = (input: string) =>
        ABSOLUTE.in(parsed(ABSOLUTE, input)).within(SEGMENT);

      it('must make the option absent', () => {
        expect(String(removed(segments('/a').remove()))).toBe('/');
        expect(String(removed(segments('/a/b').remove()))).toBe('/');
      });

      it('must make the option absent when pruning', () => {
        expect(String(removed(segments('/a').prune()))).toBe('/');
      });
    });

    describe('of a list', () => {
      const PARAM = new Rule('param', codec =>
        codec.character(['a', 'z']).oneOrMore()
      );

      const LIST = new Rule('list', codec =>
        codec
          .sequence(PARAM, codec.sequence(codec.literal('&'), PARAM).many())
          .optional()
      );

      const params = (input: string) =>
        LIST.in(parsed(LIST, input)).elements().value();

      it('must refuse to remove the first of several elements', () => {
        const result = params('a&b&c').at(0).remove();

        assert(!result.ok());
        expect(result.error()).toEqual(
          new Loss(params('a&b&c').at(1).values().toArray())
        );
      });

      it('must remove the only element', () => {
        expect(String(removed(params('a').at(0).remove()))).toBe('');
      });

      it('must remove a later element with its separator', () => {
        expect(String(removed(params('a&b&c').at(1).element(0).remove()))).toBe(
          'a&c'
        );
      });
    });

    it('must refuse to remove a part its grammar requires', () => {
      const result = DIGIT.in(parsed(SIGNED, '#7')).remove();

      assert(!result.ok());
      expect(String(result.error())).toBe("Cannot omit '7'");
    });

    it('must leave a missing part missing', () => {
      const tree = parsed(PORT, 'h');

      expect(removed(PORT.in(tree).elements().at(1).value().remove())).toEqual(
        tree
      );
    });
  });

  describe('parts of several rules', () => {
    const EARLY = new Rule('early', codec =>
      codec.sequence(codec.character(['a', 'm']), DIGIT)
    );

    const ANY = new Rule('any', codec =>
      codec.sequence(codec.character(['a', 'z']), DIGIT)
    );

    const PAIRS = Rule.any(EARLY, ANY);

    const HOLDER = new Rule('holder', codec =>
      codec.sequence(codec.literal('&'), codec.choice(EARLY, ANY))
    );

    const letter = (input: string) =>
      HOLDER.in(parsed(HOLDER, input)).to(PAIRS).elements().at(0);

    it('must set a part by the grammar of the rule the tree has', () => {
      const set = letter('&a1').set('b');

      assert(set.ok());
      expect(String(set.value())).toBe('&b1');
    });

    it('must refuse a part the rule the tree has refuses', () => {
      expect(letter('&a1').set('z').ok()).toBe(false);
    });

    it('must set a part where the tree has a rule that accepts it', () => {
      const set = letter('&z1').set('y');

      assert(set.ok());
      expect(String(set.value())).toBe('&y1');
    });

    it('must step into the parts of the rules wherever the tree has them', () => {
      expect(
        PAIRS.in(parsed(HOLDER, '&a1'))
          .elements()
          .at(1)
          .values()
          .map(String)
          .toArray()
      ).toEqual(['1']);
    });

    it('must step into the parts of the rules it selects within', () => {
      const set = HOLDER.in(parsed(HOLDER, '&a1'))
        .within(PAIRS)
        .elements()
        .at(1)
        .set('7');

      assert(set.ok());
      expect(String(set.value())).toBe('&a7');
    });

    it('must step into the parts of each item', () => {
      const ENTRIES = new Rule('entries', codec =>
        codec.list(EARLY, codec.literal(','), ANY).many()
      );

      expect(
        ENTRIES.in(parsed(ENTRIES, 'a1,z2'))
          .elements()
          .items()
          .elements()
          .at(1)
          .values()
          .map(String)
          .toArray()
      ).toEqual(['1', '2']);
    });

    it('must step into what an option of each rule holds', () => {
      const EARLY_KEY = new Rule('early key', codec =>
        codec.character(['a', 'm']).optional()
      );
      const ANY_KEY = new Rule('any key', codec =>
        codec.character(['a', 'z']).optional()
      );
      const KEYS = new Rule('keys', codec =>
        codec.sequence(codec.literal('&'), codec.choice(EARLY_KEY, ANY_KEY))
      );
      const set = KEYS.in(parsed(KEYS, '&'))
        .to(Rule.any(EARLY_KEY, ANY_KEY))
        .elements()
        .value()
        .set('b');

      assert(set.ok());
      expect(String(set.value())).toBe('&b');
    });

    describe('lists', () => {
      const EARLY_LIST = new Rule('early list', codec =>
        codec
          .list(
            codec.character(['a', 'm']),
            codec.literal(','),
            codec.character(['a', 'm'])
          )
          .many()
      );

      const ANY_LIST = new Rule('any list', codec =>
        codec
          .list(
            codec.character(['a', 'z']),
            codec.literal(','),
            codec.character(['a', 'z'])
          )
          .many()
      );

      const HELD = new Rule('held', codec =>
        codec.sequence(codec.literal('&'), codec.choice(EARLY_LIST, ANY_LIST))
      );

      const lists = (input: string) =>
        HELD.in(parsed(HELD, input))
          .to(Rule.any(EARLY_LIST, ANY_LIST))
          .elements();

      it('must set an element by the grammar of the list the tree has', () => {
        const set = lists('&a,b').element(1).set('c');

        assert(set.ok());
        expect(String(set.value())).toBe('&a,c');
      });

      it('must refuse an element the list the tree has refuses', () => {
        const set = lists('&a,b').element(1).set('z');

        assert(!set.ok());
        expect(set.error()).toEqual(new Misfit('any list', 'z'));
      });

      it('must set an element where the tree has a list that accepts it', () => {
        const set = lists('&a,z').element(1).set('y');

        assert(set.ok());
        expect(String(set.value())).toBe('&a,y');
      });

      it('must leave a list without the element as it is', () => {
        const set = lists('&a,b').element(3).set('c');

        assert(set.ok());
        expect(String(set.value())).toBe('&a,b');
      });

      it('must select the first and the last elements', () => {
        expect(lists('&a,b,c').first().values().map(String).toArray()).toEqual([
          'a',
        ]);
        expect(lists('&a,b,c').last().values().map(String).toArray()).toEqual([
          'c',
        ]);
      });

      it('must select the list an option of each rule holds', () => {
        const EARLY_OPTIONAL = new Rule('early optional', codec =>
          codec
            .list(
              codec.character(['a', 'm']),
              codec.literal(','),
              codec.character(['a', 'm'])
            )
            .many()
            .optional()
        );
        const ANY_OPTIONAL = new Rule('any optional', codec =>
          codec
            .list(
              codec.character(['a', 'z']),
              codec.literal(','),
              codec.character(['a', 'z'])
            )
            .many()
            .optional()
        );
        const OPTIONAL = new Rule('optional', codec =>
          codec.sequence(
            codec.literal('&'),
            codec.choice(EARLY_OPTIONAL, ANY_OPTIONAL)
          )
        );

        expect(
          OPTIONAL.in(parsed(OPTIONAL, '&a,b'))
            .to(Rule.any(EARLY_OPTIONAL, ANY_OPTIONAL))
            .elements()
            .list()
            .last()
            .values()
            .map(String)
            .toArray()
        ).toEqual(['b']);
      });

      it('must append to the list the tree has, by its grammar', () => {
        const appended = lists('&a,b').append('c');

        assert(appended.ok());
        expect(String(appended.value())).toBe('&a,b,c');
        expect(lists('&a,b').append('z').ok()).toBe(false);
      });

      it('must append where the tree has a list that accepts it', () => {
        const appended = lists('&a,z').append('y');

        assert(appended.ok());
        expect(String(appended.value())).toBe('&a,z,y');
      });

      it('must insert and prepend into the list the tree has', () => {
        const inserted = lists('&a,b').insert(1, 'c');
        const prepended = lists('&a,b').prepend('c');

        assert(inserted.ok());
        assert(prepended.ok());
        expect(String(inserted.value())).toBe('&a,c,b');
        expect(String(prepended.value())).toBe('&c,a,b');
      });

      it('must insert a node into the list the tree has', () => {
        const [c] = lists('&c').first().values();

        assert(c);
        expect(String(lists('&a,b').append(c))).toBe('&a,b,c');
      });

      it('must type the insertions by the tree', () => {
        expectTypeOf(lists('&a').append('c')).toEqualTypeOf<
          Codec.Parsed<Rule.Value<typeof HELD>>
        >();
      });

      it('must type the elements by the lists', () => {
        expectTypeOf(lists('&a').first().find()).toEqualTypeOf<
          Maybe<Character>
        >();
      });
    });

    it('must type the parts by the rules', () => {
      expectTypeOf(letter('&a1').find()).toEqualTypeOf<Maybe<Character>>();
      expectTypeOf(
        PAIRS.in(parsed(HOLDER, '&a1')).elements().at(1).find()
      ).toEqualTypeOf<Maybe<Rule.Value<typeof DIGIT>>>();
    });
  });

  describe('prune', () => {
    const NAME = new Rule('name', codec =>
      codec.character(['a', 'z']).oneOrMore()
    );

    const VALUE = new Rule('value', codec =>
      codec.character(['0', '9']).oneOrMore()
    );

    const PAIR = new Rule('pair', codec =>
      codec.choice(
        codec.sequence(
          NAME,
          codec.sequence(codec.literal('='), VALUE).optional()
        ),
        codec.sequence(codec.literal('='), VALUE)
      )
    );

    const FORM = new Rule('form', codec =>
      codec.list(PAIR.optional(), codec.literal('&'), PAIR.optional()).many()
    );

    const named =
      (name: string) =>
      (node: Rule.Value<typeof NAME> | Rule.Value<typeof PAIR>) =>
        String(node).startsWith(name);

    it('must drop the list item it empties, with its separator', () => {
      expect(
        String(removed(NAME.in(parsed(FORM, 'a&b')).where(named('a')).prune()))
      ).toBe('b');
    });

    it('must drop the list items whose whole content it removes', () => {
      expect(
        String(
          removed(
            PAIR.in(parsed(FORM, 'a=1&b=2&c=3')).where(named('a')).prune()
          )
        )
      ).toBe('b=2&c=3');
    });

    it('must keep the list items that were empty already', () => {
      expect(
        String(removed(NAME.in(parsed(FORM, 'a&&b')).where(named('a')).prune()))
      ).toBe('&b');
    });

    it('must leave the one empty item a list keeps at least', () => {
      expect(String(removed(PAIR.in(parsed(FORM, 'a')).prune()))).toBe('');
    });

    it('must leave the one empty item when it empties every item', () => {
      expect(String(removed(PAIR.in(parsed(FORM, 'a&b')).prune()))).toBe('');
    });

    describe('of the head of a list with a distinct head', () => {
      const WORD = new Rule('word', codec =>
        codec.character(['a', 'z']).oneOrMore()
      );

      const HEAD = new Rule('head', () => WORD);

      const ITEM = new Rule('item', () => WORD.optional());

      const PATH = new Rule('path', codec =>
        codec.list(HEAD, codec.literal('/'), ITEM).many()
      );

      const pruned = (input: string) =>
        String(
          removed(
            PATH.path().elements().first().in(parsed(PATH, input)).prune()
          )
        );

      it('must keep a trailing empty item', () => {
        expect(pruned('x/y/')).toBe('y/');
      });

      it('must keep every trailing empty item', () => {
        expect(pruned('x/y//')).toBe('y//');
      });
    });

    it('must switch instead of emptying a list item that holds a part it keeps', () => {
      expect(
        String(
          removed(
            FORM.in(parsed(FORM, 'a=1&b'))
              .within(PAIR)
              .to(NAME)
              .keeping(VALUE)
              .where(named('a'))
              .prune()
          )
        )
      ).toBe('=1&b');
    });
  });

  describe('from any rule', () => {
    const PARAM = new Rule('param', codec =>
      codec.character(['a', 'z']).oneOrMore()
    );

    const PARAMS = new Rule('params', codec =>
      codec.list(PARAM, codec.literal('&'), PARAM).many()
    );

    const QUERY = new Rule('query', codec =>
      codec.sequence(codec.literal('?'), PARAMS)
    );

    const params = (root: Rule.Any, input: string) =>
      root.in(parsed(QUERY, input)).to(PARAMS).elements();

    it('must offer the operations of a list', () => {
      const appended = params(QUERY, '?a&b').append('c');
      const set = params(QUERY, '?a&b').element(1).set('x');

      assert(appended.ok());
      assert(set.ok());
      expect(String(appended.value())).toBe('?a&b&c');
      expect(String(set.value())).toBe('?a&x');
      expect(String(removed(params(QUERY, '?a&b').first().remove()))).toBe(
        '?b'
      );
      expect(
        params(QUERY, '?a&b').items().values().map(String).toArray()
      ).toEqual(['a', 'b']);
      expect(
        params(QUERY, '?a&b')
          .items()
          .where(param => String(param) === 'b')
          .values()
          .map(String)
          .toArray()
      ).toEqual(['b']);
    });

    it('must offer the operations of a list from a restricted rule', () => {
      const root: Rule.Any = QUERY.restricted([0x01, 0x7f]);
      const appended = params(root, '?a').append('b');

      assert(appended.ok());
      expect(String(appended.value())).toBe('?a&b');
    });

    it('must type the operations by the nodes they reach', () => {
      expectTypeOf(params(QUERY, '?a').element(0)).toEqualTypeOf<
        Selection<Rule.Value<typeof QUERY>, Rule.Value<typeof PARAM>>
      >();
    });
  });

  describe('where', () => {
    describe('followed by steps', () => {
      const NAME = new Rule('name', codec =>
        codec.character(['a', 'z']).oneOrMore()
      );

      const VALUE = new Rule('value', codec =>
        codec.character(['0', '9']).oneOrMore()
      );

      const PAIR = new Rule('pair', codec =>
        codec.choice(
          codec.sequence(
            NAME,
            codec.sequence(codec.literal('='), VALUE).optional()
          ),
          codec.sequence(codec.literal('='), VALUE)
        )
      );

      const FORM = new Rule('form', codec =>
        codec.list(PAIR.optional(), codec.literal('&'), PAIR.optional()).many()
      );

      const QUERY = new Rule('query', codec =>
        codec.sequence(codec.literal('?'), FORM)
      );

      const LINK = new Rule('link', codec =>
        codec.sequence(NAME, QUERY.optional())
      );

      const linked = (input: string) =>
        LINK.in(parsed(LINK, input))
          .to(QUERY)
          .to(FORM)
          .within(PAIR)
          .where(pair => String(pair).startsWith('a'))
          .to(VALUE)
          .keeping(NAME);

      const pairs = (input: string, name: string) =>
        FORM.in(parsed(FORM, input))
          .within(PAIR)
          .where(pair => String(pair).startsWith(name));

      it('must write nothing where no value passes', () => {
        const set = pairs('a=1', 'b').to(VALUE).set('2');

        assert(set.ok());
        expect(String(set.value())).toBe('a=1');
      });

      it('must write nothing where no value passes, keeping parts', () => {
        const set = pairs('a=1', 'b').to(VALUE).keeping(NAME).set('2');

        assert(set.ok());
        expect(String(set.value())).toBe('a=1');
      });

      it('must write nothing where the list it narrows is missing', () => {
        const set = linked('l').set('2');

        assert(set.ok());
        expect(String(set.value())).toBe('l');
      });

      it('must put nothing where the list it narrows is missing', () => {
        expect(String(linked('l').set(parsed(VALUE, '2')))).toBe('l');
      });

      it('must write the values that pass within a list it creates nothing in', () => {
        const set = linked('l?b=1&a=2').set('3');

        assert(set.ok());
        expect(String(set.value())).toBe('l?b=1&a=3');
      });

      it('must create a missing place within a value that passes', () => {
        const set = pairs('a', 'a').to(VALUE).keeping(NAME).set('2');

        assert(set.ok());
        expect(String(set.value())).toBe('a=2');
      });
    });

    it('must pass each value its index and all the values, in document order', () => {
      const seen: [string, number, string[]][] = [];

      DIGIT.in(parsed(PORT, 'h:123'))
        .where((digit, index, digits) => {
          seen.push([String(digit), index, digits.map(String)]);

          return true;
        })
        .values()
        .toArray();

      expect(seen).toEqual([
        ['1', 0, ['1', '2', '3']],
        ['2', 1, ['1', '2', '3']],
        ['3', 2, ['1', '2', '3']],
      ]);
    });

    it('must decide which values pass once, however often it is read or written', () => {
      let calls = 0;
      const selected = DIGIT.in(parsed(PORT, 'h:123')).where(() => {
        calls += 1;

        return true;
      });

      const counts = [calls];

      selected.values().toArray();
      counts.push(calls);
      selected.set('4');
      counts.push(calls);

      expect(counts).toEqual([0, 3, 3]);
    });

    it('must decide each where in a chain once', () => {
      let calls = 0;

      DIGIT.in(parsed(PORT, 'h:123'))
        .where(() => {
          calls += 1;

          return true;
        })
        .where(() => true)
        .where(() => true)
        .where(() => true)
        .values()
        .toArray();

      expect(calls).toBe(3);
    });

    it('must narrow to the values that pass by their position', () => {
      const set = DIGIT.in(parsed(PORT, 'h:123'))
        .where((_, index, digits) => index === digits.length - 1)
        .set('9');

      assert(set.ok());
      expect(String(set.value())).toBe('h:129');
    });

    it('must step from the values that pass by their position', () => {
      const PAIR = new Rule('pair', codec =>
        codec.sequence(DIGIT, codec.literal('='), DIGIT)
      );

      const PAIRS = new Rule('pairs', codec =>
        codec.list(PAIR, codec.literal('&'), PAIR).many()
      );

      const set = PAIR.in(parsed(PAIRS, '1=2&3=4'))
        .where((_, index) => index === 0)
        .elements()
        .at(2)
        .set('9');

      assert(set.ok());
      expect(String(set.value())).toBe('1=9&3=4');
    });

    it('must narrow to the values that pass', () => {
      expect(
        DIGIT.in(parsed(PORT, 'h:123'))
          .where(digit => String(digit) !== '2')
          .values()
          .map(String)
          .toArray()
      ).toEqual(['1', '3']);
    });

    it('must write only the values that pass', () => {
      const set = DIGIT.in(parsed(PORT, 'h:123'))
        .where(digit => String(digit) !== '2')
        .set('9');

      assert(set.ok());
      expect(String(set.value())).toBe('h:929');
    });

    it('must write every value that passed, even when the write makes it fail', () => {
      expect(
        String(
          DIGIT.in(parsed(PORT, 'h:121'))
            .where(digit => String(digit) === '1')
            .modify(() => parsed(DIGIT, '2'))
        )
      ).toBe('h:222');
    });

    it('must write each value that passed once, even when the write keeps it passing', () => {
      expect(
        String(
          DIGIT.in(parsed(PORT, 'h:123'))
            .where(digit => String(digit) < '9')
            .modify(digit => parsed(DIGIT, String(Number(String(digit)) + 1)))
        )
      ).toBe('h:234');
    });

    it('must decide which values pass on the tree it selects from', () => {
      const written = DIGIT.in(parsed(PORT, 'h:121'))
        .where(digit => String(digit) === '1')
        .modify(() => parsed(DIGIT, '2'));

      expect(
        DIGIT.in(written)
          .where(digit => String(digit) === '1')
          .values()
          .toArray()
      ).toEqual([]);
    });

    it('must remove the elements of a list that pass, with their separators', () => {
      const PARAM = new Rule('param', codec =>
        codec.character(['a', 'z']).oneOrMore()
      );

      const QUERY = new Rule('query', codec =>
        codec.list(PARAM, codec.literal('&'), PARAM).many()
      );

      const without = (input: string, name: string) =>
        String(
          removed(
            PARAM.in(parsed(QUERY, input))
              .where(param => String(param) === name)
              .remove()
          )
        );

      expect(without('a&b&a', 'a')).toBe('b');
      expect(without('a&b&c', 'b')).toBe('a&c');
    });

    it('must narrow the values its routes reach', () => {
      const NUMBER = new Rule('number', () => DIGIT.many());

      const ADDRESS = new Rule('address', codec =>
        codec.sequence(codec.literal('h'), codec.literal(':'), NUMBER)
      );

      const tree = parsed(ADDRESS, 'h:12');

      expect(
        ADDRESS.in(tree)
          .to(Rule.any(NUMBER))
          .where(number => String(number) === '34')
          .find()
      ).toEqual(new Absent());
      expect(
        ADDRESS.in(tree)
          .to(Rule.any(NUMBER))
          .where(number => String(number) === '12')
          .find()
          .map(String)
      ).toEqual(new Present('12'));
    });

    it('must pass over places without a value to test', () => {
      const NUMBER = new Rule('number', () => DIGIT.many());

      const ADDRESS = new Rule('address', codec =>
        codec.sequence(
          codec.literal('h'),
          codec.sequence(codec.literal(':'), NUMBER).optional()
        )
      );

      const predicate = vi.fn(() => true);

      expect(
        ADDRESS.in(parsed(ADDRESS, 'h'))
          .to(Rule.any(NUMBER))
          .where(predicate)
          .find()
      ).toEqual(new Absent());
      expect(predicate).not.toHaveBeenCalled();
    });

    it('must leave the tree as it is when no value of a place it reaches passes', () => {
      const NUMBER = new Rule('number', () => DIGIT.many());

      const ADDRESS = new Rule('address', codec =>
        codec.sequence(codec.literal('h'), codec.literal(':'), NUMBER)
      );

      const set = ADDRESS.in(parsed(ADDRESS, 'h:1'))
        .to(NUMBER)
        .where(() => false)
        .set('2');

      assert(set.ok());
      expect(String(set.value())).toBe('h:1');
    });

    it('must not guarantee exactly one value', () => {
      expect(() =>
        PORT.in(parsed(PORT, 'h'))
          .where(() => true)
          .only()
      ).toThrow(new RangeError('Exactly one node is not guaranteed at /where'));
    });
  });

  describe('in', () => {
    const NAME = new Rule('name', codec =>
      codec.character(['a', 'z']).oneOrMore()
    );

    const VALUE = new Rule('value', codec =>
      codec.character(['0', '9']).oneOrMore()
    );

    const PAIR = new Rule('pair', codec =>
      codec.sequence(NAME, codec.sequence(codec.literal('='), VALUE).optional())
    );

    const FORM = new Rule('form', codec =>
      codec.list(PAIR.optional(), codec.literal('&'), PAIR.optional()).many()
    );

    it('must select in the tree it is given', () => {
      const values = PAIR.in(parsed(FORM, 'a=1')).to(VALUE);

      expect(
        values.in(parsed(FORM, 'b=2&c=3')).values().map(String).toArray()
      ).toEqual(['2', '3']);
    });

    it('must write the tree it is given', () => {
      const values = PAIR.in(parsed(FORM, 'a=1')).to(VALUE);

      const set = values.in(parsed(FORM, 'b=2&c=3')).set('9');

      assert(set.ok());
      expect(String(set.value())).toBe('b=9&c=9');
    });

    it('must keep the parts it keeps', () => {
      const values = PAIR.in(parsed(FORM, 'a=1')).to(VALUE).keeping(NAME);

      const set = values.in(parsed(FORM, 'b')).set('2');

      assert(set.ok());
      expect(String(set.value())).toBe('b=2');
    });

    it('must decide which values pass on the tree it is given', () => {
      const last = DIGIT.in(parsed(PORT, 'h:12')).where(
        (_, index, digits) => index === digits.length - 1
      );

      expect(last.values().map(String).toArray()).toEqual(['2']);
      expect(
        last.in(parsed(PORT, 'h:345')).values().map(String).toArray()
      ).toEqual(['5']);
    });

    describe('from a path', () => {
      const value = (name: string) =>
        FORM.path()
          .within(PAIR)
          .where(pair => String(pair).startsWith(name))
          .to(VALUE)
          .keeping(NAME);

      it('must write a tree as the selection in it does', () => {
        const tree = parsed(FORM, 'a=1&b');
        const unbound = value('b').in(tree).set('2');
        const bound = FORM.in(tree)
          .within(PAIR)
          .where(pair => String(pair).startsWith('b'))
          .to(VALUE)
          .keeping(NAME)
          .set('2');

        assert(unbound.ok());
        assert(bound.ok());
        expect(String(unbound.value())).toBe('a=1&b=2');
        expect(String(bound.value())).toBe('a=1&b=2');
      });

      it('must select in each tree it is put in', () => {
        const path = value('a');

        expect(
          path.in(parsed(FORM, 'a=1')).values().map(String).toArray()
        ).toEqual(['1']);
        expect(
          path.in(parsed(FORM, 'b&a=7')).values().map(String).toArray()
        ).toEqual(['7']);
      });

      it('must step into the parts of what it selects', () => {
        const second = FORM.path().elements().element(1);

        expect(
          second.in(parsed(FORM, 'a=1&b')).values().map(String).toArray()
        ).toEqual(['b']);
      });

      it('must refuse to read before it is in a tree', () => {
        const path = DIGIT.path();

        assert(path instanceof Selection);
        expect(() => {
          path.values();
        }).toThrow(
          new RangeError('A path selects nothing until it is in a tree')
        );
      });

      it('must offer only steps until it is in a tree', () => {
        expectTypeOf(value('a')).toEqualTypeOf<
          Selection.Path<Rule.Value<typeof VALUE>, Displacement>
        >();
        expectTypeOf(value('a')).not.toHaveProperty('values');
        expectTypeOf(value('a')).not.toHaveProperty('set');
        expectTypeOf(value('a')).not.toHaveProperty('remove');
        expectTypeOf(value('a').in(parsed(FORM, 'a'))).toExtend<
          Selection.Any<
            Rule.Value<typeof FORM>,
            Rule.Value<typeof VALUE>,
            Displacement
          >
        >();
      });
    });

    it('must type the selection by the tree it is given', () => {
      const tree = parsed(PORT, 'h:1');

      expectTypeOf(DIGIT.in(parsed(PORT, 'h:2')).in(tree)).toEqualTypeOf<
        Selection<typeof tree, Rule.Value<typeof DIGIT>>
      >();
    });
  });

  describe('name', () => {
    const NAME = new Rule('name', codec =>
      codec.character(['a', 'z']).oneOrMore()
    );

    const VALUE = new Rule('value', codec =>
      codec.character(['0', '9']).oneOrMore()
    );

    const PAIR = new Rule('pair', codec =>
      codec.choice(
        codec.sequence(
          NAME,
          codec.sequence(codec.literal('='), VALUE).optional()
        ),
        codec.sequence(codec.literal('='), VALUE)
      )
    );

    const FORM = new Rule('form', codec =>
      codec.list(PAIR.optional(), codec.literal('&'), PAIR.optional()).many()
    );

    const QUERY = new Rule('query', codec =>
      codec.sequence(
        codec.literal('?'),
        codec.list(NAME, codec.literal('&'), NAME).many().optional()
      )
    );

    it('must be the name of the rule it starts from', () => {
      expect([
        FORM.path().name(),
        FORM.in(parsed(FORM, 'a=1')).name(),
        Rule.any(NAME, VALUE).path().name(),
      ]).toEqual(['form', 'form', 'name / value']);
    });

    it('must be the name of the rule it steps to, as it is named there', () => {
      expect([
        PAIR.path().to(NAME.as('key')).name(),
        FORM.path().within(PAIR).name(),
        FORM.path().within(PAIR.as('parameter')).name(),
        FORM.path().within(PAIR).to(VALUE).name(),
        FORM.path().within(Rule.any(NAME, VALUE)).name(),
      ]).toEqual(['key', 'pair', 'parameter', 'value', 'name / value']);
    });

    it('must stay the name of its rule while it narrows', () => {
      const pairs = FORM.path().within(PAIR);

      expect([
        pairs.keeping(NAME).name(),
        pairs.where(() => true).name(),
        FORM.path().elements().element(0).name(),
        FORM.path().elements().first().name(),
        FORM.path().elements().last().name(),
      ]).toEqual(['pair', 'pair', 'form', 'form', 'form']);
    });

    it('must stay the name of its rule while it steps into its parts', () => {
      expect([
        FORM.path().elements().name(),
        FORM.path().elements().first().value().name(),
        PAIR.path().elements().alternative(1).at(1).name(),
        QUERY.path().elements().at(1).list().name(),
        FORM.in(parsed(FORM, 'a=1')).elements().items().name(),
      ]).toEqual(['form', 'form', 'pair', 'query', 'form']);
    });

    it('must keep its name in another tree', () => {
      expect(FORM.path().within(PAIR).in(parsed(FORM, 'a=1')).name()).toBe(
        'pair'
      );
    });
  });

  describe('characters', () => {
    const KEY = new Rule('key', codec => codec.character(['a', 'z']).many());

    const VALUE = new Rule('value', codec =>
      codec.character(['a', 'z'], [0xe0, 0xff]).many()
    );

    const PAIR = new Rule('pair', codec =>
      codec.sequence(KEY, codec.sequence(codec.literal('='), VALUE).optional())
    );

    it('must hold every character its place can contain', () => {
      expect(PAIR.in(parsed(PAIR, 'a=b')).to(VALUE).characters()).toEqual(
        new CharacterSet([
          ['a', 'z'],
          [0xe0, 0xff],
        ]).ranges()
      );
    });

    it('must hold the characters of a place that is missing', () => {
      expect(PAIR.in(parsed(PAIR, 'a')).to(VALUE).characters()).toEqual(
        new CharacterSet([
          ['a', 'z'],
          [0xe0, 0xff],
        ]).ranges()
      );
    });

    it('must hold only the characters a restricted root keeps', () => {
      const root = PAIR.restricted([0x01, 0x7f]).in(parsed(PAIR, 'a=b'));

      expect(root.to(VALUE).characters()).toEqual(
        new CharacterSet([['a', 'z']]).ranges()
      );
      expect(root.to(Rule.any(VALUE)).characters()).toEqual(
        new CharacterSet([['a', 'z']]).ranges()
      );
      expect(root.characters()).toEqual(
        new CharacterSet(['=', ['a', 'z']]).ranges()
      );
    });

    it('must hold only the characters a restricted root keeps, for rules it does not hold', () => {
      const NOTE = new Rule('note', codec =>
        codec.character([0xe0, 0xff]).many()
      );
      const root = PAIR.restricted([0x01, 0x7f]).path();

      expect(root.within(Rule.any(VALUE, NOTE)).characters()).toEqual(
        new CharacterSet([['a', 'z']]).ranges()
      );
      expect(root.within(NOTE).characters()).toEqual(
        new CharacterSet([]).ranges()
      );
    });

    it('must hold only the characters a restricted root keeps, in the parts of what it selects', () => {
      const NOTES = new Rule('notes', codec =>
        codec.character([0xe0, 0xff]).many()
      );

      expect(
        PAIR.restricted([0x01, 0x7f])
          .path()
          .within(Rule.any(VALUE, NOTES))
          .elements()
          .characters()
      ).toEqual(new CharacterSet([['a', 'z']]).ranges());
    });

    it('must hold only the characters a restricted root keeps, in the items of a list', () => {
      const VALUES = new Rule('values', codec =>
        codec.list(VALUE, codec.literal(','), VALUE).many()
      );

      expect(
        VALUES.restricted([0x01, 0x7f])
          .in(parsed(VALUES, 'a'))
          .elements()
          .items()
          .characters()
      ).toEqual(new CharacterSet([['a', 'z']]).ranges());
    });

    it('must hold every character its place can contain before it is in a tree', () => {
      expect(PAIR.path().to(VALUE).characters()).toEqual(
        new CharacterSet([
          ['a', 'z'],
          [0xe0, 0xff],
        ]).ranges()
      );
    });

    it('must hold only the characters a restricted root keeps before it is in a tree', () => {
      expect(
        PAIR.restricted([0x01, 0x7f]).path().to(VALUE).characters()
      ).toEqual(new CharacterSet([['a', 'z']]).ranges());
    });
  });

  describe('focus', () => {
    it('must narrow to a part with any optic, leaving the grammar behind', () => {
      const focus = PORT.in(parsed(PORT, 'h:1'))
        .elements()
        .focus(Sequence.at(0));

      expect(focus).toBeInstanceOf(Focus);
      expect(focus.find().map(String)).toEqual(new Present('h'));
    });
  });

  describe('elements', () => {
    it('must narrow to the elements of the rule', () => {
      expect(
        PORT.in(parsed(PORT, 'h:1')).elements().find().map(String)
      ).toEqual(new Present('h:1'));
    });
  });

  describe('at', () => {
    it('must narrow to the element at the index', () => {
      expect(
        PORT.in(parsed(PORT, 'h:1')).elements().at(1).find().map(String)
      ).toEqual(new Present(':1'));
    });
  });

  describe('list', () => {
    const NAME = new Rule('name', codec =>
      codec.character(['a', 'z']).oneOrMore()
    );

    const SEGMENT = new Rule('segment', codec =>
      codec.character(['a', 'z']).many()
    );

    const ROOTED = new Rule('rooted', codec =>
      codec.sequence(
        codec.literal('/'),
        codec.list(NAME, codec.literal('/'), SEGMENT).many().optional()
      )
    );

    const QUERY = new Rule('query', codec =>
      codec.list(NAME, codec.literal('&'), NAME).many().optional()
    );

    const segments = (input: string) =>
      ROOTED.in(parsed(ROOTED, input)).elements().at(1).list();

    const written = (result: Result<Node, unknown>) => {
      assert(result.ok());

      return String(result.value());
    };

    it('must select a present list', () => {
      expect(segments('/a/b').items().values().map(String).toArray()).toEqual([
        'a',
        'b',
      ]);
    });

    it('must select a missing list as an empty one', () => {
      expect(segments('/').values().toArray()).toEqual([new Repetition([])]);
    });

    it('must take the text of an empty list as its head', () => {
      expect(written(segments('/').append('x'))).toBe('/x');
      expect(segments('/').append('').ok()).toBe(false);
    });

    it('must append to an empty list without a separator', () => {
      expect(
        written(QUERY.in(parsed(QUERY, '')).elements().list().append('a'))
      ).toBe('a');
    });

    it('must append to a present list with a separator', () => {
      expect(written(segments('/a').append('b'))).toBe('/a/b');
    });

    it('must leave the list missing when it empties it', () => {
      const emptied = segments('/a').modify(() => new Repetition([]));

      expect(String(emptied)).toBe('/');
      expect(ROOTED.in(emptied).elements().at(1).values().toArray()).toEqual([
        new Option(),
      ]);
    });

    it('must leave the list missing when it removes its last item', () => {
      const removal = segments('/a').items().remove();

      assert(removal.ok());
      expect(
        ROOTED.in(removal.value()).elements().at(1).values().toArray()
      ).toEqual([new Option()]);
    });
  });

  describe('value', () => {
    const port = (input: string) =>
      PORT.in(parsed(PORT, input)).elements().at(1).value();

    it('must narrow to the value of an option that is present', () => {
      expect(port('h:1').find().map(String)).toEqual(new Present(':1'));
    });

    it('must find nothing where the option is absent', () => {
      expect(port('h').find()).toEqual(new Absent());
    });

    it('must make an absent option present when set', () => {
      expect(String(port('h').at(1).set(parsed(DIGIT.many(), '80')))).toBe(
        'h:80'
      );
    });

    it('must leave an absent option absent when left as its default', () => {
      const tree = parsed(PORT, 'h');

      expect(
        PORT.in(tree)
          .elements()
          .at(1)
          .value()
          .modify(value => value)
      ).toEqual(tree);
    });

    it('must create an absent option without a default around the value set', () => {
      const OPTIONAL = new Rule('optional', () => DIGIT.optional());
      const tree = parsed(OPTIONAL, '');

      expect(OPTIONAL.in(tree).elements().value().find()).toEqual(new Absent());
      expect(
        String(OPTIONAL.in(tree).elements().value().set(parsed(DIGIT, '1')))
      ).toBe('1');
    });
  });

  describe('element, first and last', () => {
    const digits = (input: string) =>
      PORT.in(parsed(PORT, input)).elements().at(1).value().at(1);

    it('must narrow to the element of a repetition at the index', () => {
      expect(digits('h:123').element(1).find().map(String)).toEqual(
        new Present('2')
      );
      expect(digits('h:123').first().find().map(String)).toEqual(
        new Present('1')
      );
      expect(digits('h:123').last().find().map(String)).toEqual(
        new Present('3')
      );
    });

    it('must set the element from text', () => {
      const set = digits('h:123').last().set('9');

      assert(set.ok());
      expect(String(set.value())).toBe('h:129');
    });

    it('must remove the element', () => {
      expect(String(removed(digits('h:123').first().remove()))).toBe('h:23');
    });

    it('must select nothing past the last element', () => {
      const tree = parsed(PORT, 'h:1');

      expect(
        PORT.in(tree).elements().at(1).value().at(1).element(1).find()
      ).toEqual(new Absent());
      expect(
        removed(
          PORT.in(tree).elements().at(1).value().at(1).element(1).remove()
        )
      ).toEqual(tree);
    });
  });

  describe('in a list that is missing', () => {
    const ITEM = new Rule('item', codec =>
      codec.character(['a', 'z']).oneOrMore()
    );

    const LIST = new Rule('list', codec =>
      codec.list(ITEM.optional(), codec.literal('&'), ITEM.optional()).many()
    );

    const LINK = new Rule('link', codec =>
      codec.sequence(
        codec.literal('a'),
        codec.sequence(codec.literal('?'), LIST).optional()
      )
    );

    const items = LINK.path().to(LIST).elements();

    const written = (set: Misfit.Written<Rule.Value<typeof LINK>>) => {
      assert(set.ok());

      return String(set.value());
    };

    it('must create the list with one item to set a part of an item', () => {
      const tree = parsed(LINK, 'a');

      expect([
        written(items.first().to(ITEM).in(tree).set('q')),
        written(items.element(0).to(ITEM).in(tree).set('q')),
        written(items.last().to(ITEM).in(tree).set('q')),
        written(LINK.path().to(LIST).within(ITEM).in(tree).set('q')),
      ]).toEqual(['a?q', 'a?q', 'a?q', 'a?q']);
    });

    it('must create the list with one item to set its last item', () => {
      expect(written(items.last().in(parsed(LINK, 'a')).set('q'))).toBe('a?q');
    });

    it('must create the items before a later item it sets', () => {
      expect(written(items.element(1).in(parsed(LINK, 'a')).set('q'))).toBe(
        'a?&q'
      );
    });

    it('must create the list with only the item it appends, prepends or inserts', () => {
      const tree = parsed(LINK, 'a');

      expect([
        written(items.in(tree).append('q')),
        written(items.in(tree).prepend('q')),
        written(items.in(tree).insert(0, 'q')),
      ]).toEqual(['a?q', 'a?q', 'a?q']);
    });

    it('must create the list with only the node it appends', () => {
      const [item] = items.first().in(parsed(LINK, 'a?z')).values();

      assert(item);

      expect(String(items.in(parsed(LINK, 'a')).append(item))).toBe('a?z');
    });

    it('must append after the items of a list that is there', () => {
      expect([
        written(items.in(parsed(LINK, 'a?')).append('q')),
        written(items.in(parsed(LINK, 'a?x&')).append('q')),
      ]).toEqual(['a?&q', 'a?x&&q']);
    });

    it('must set the last item of a list that is there', () => {
      expect([
        written(items.last().in(parsed(LINK, 'a?')).set('q')),
        written(items.last().in(parsed(LINK, 'a?x&')).set('q')),
        written(items.last().to(ITEM).in(parsed(LINK, 'a?x&')).set('q')),
      ]).toEqual(['a?q', 'a?x&q', 'a?x&q']);
    });
  });

  describe('in a list that is missing and cannot be empty', () => {
    const SEGMENT = new Rule('segment', codec =>
      codec.character(['a', 'z']).oneOrMore()
    );

    const SEGMENTS = new Rule('segments', codec =>
      codec.list(SEGMENT, codec.literal('/'), SEGMENT).many()
    );

    const ABSOLUTE = new Rule('absolute', codec =>
      codec.sequence(codec.literal('/'), SEGMENTS.optional())
    );

    const segments = ABSOLUTE.path().to(SEGMENTS).elements();

    const written = (inserted: Codec.Parsed<Rule.Value<typeof ABSOLUTE>>) => {
      assert(inserted.ok());

      return String(inserted.value());
    };

    it('must create the list with only the item it appends, prepends or inserts', () => {
      const tree = parsed(ABSOLUTE, '/');

      expect([
        written(segments.in(tree).append('q')),
        written(segments.in(tree).prepend('q')),
        written(segments.in(tree).insert(0, 'q')),
      ]).toEqual(['/q', '/q', '/q']);
    });

    it('must create the list with only the node it appends', () => {
      const [segment] = segments.first().in(parsed(ABSOLUTE, '/z')).values();

      assert(segment);

      expect(String(segments.in(parsed(ABSOLUTE, '/')).append(segment))).toBe(
        '/z'
      );
    });

    it('must refuse an item the list refuses', () => {
      expect(segments.in(parsed(ABSOLUTE, '/')).append('').ok()).toBe(false);
    });
  });

  describe('the last item of a list whose head has a rule of its own', () => {
    const FIRST = new Rule('first', codec =>
      codec.character(['a', 'z']).oneOrMore()
    );

    const NEXT = new Rule('next', codec => codec.character(['a', 'z']).many());

    const SEGMENTS = new Rule('segments', codec =>
      codec.list(FIRST, codec.literal('/'), NEXT).many()
    );

    const AFTER_HOST = new Rule('after host', codec =>
      codec.list(codec.literal('/'), NEXT).many()
    );

    const PATH = new Rule('path', codec =>
      codec.choice(
        codec.sequence(codec.literal('//h'), AFTER_HOST),
        codec.sequence(codec.literal('/'), SEGMENTS.optional())
      )
    );

    const written = (set: Misfit.Written<Rule.Value<typeof PATH>>) => {
      assert(set.ok());

      return String(set.value());
    };

    it('must set the head where it is the only item', () => {
      const last = PATH.path().to(SEGMENTS).elements().last();

      expect([
        written(last.in(parsed(PATH, '/a')).set('z')),
        written(last.in(parsed(PATH, '/')).set('z')),
        written(last.in(parsed(PATH, '/a/b')).set('z')),
      ]).toEqual(['/z', '/z', '/a/z']);
    });

    it('must set the head where it is the only item of a rule among several', () => {
      const last = PATH.path()
        .to(Rule.any(AFTER_HOST, SEGMENTS))
        .elements()
        .last();

      expect([
        written(last.in(parsed(PATH, '/a')).set('z')),
        written(last.in(parsed(PATH, '/')).set('z')),
        written(last.in(parsed(PATH, '//h/a')).set('z')),
      ]).toEqual(['/z', '/z', '//h/z']);
    });

    it('must refuse what the head refuses where it is the only item', () => {
      expect(
        PATH.path()
          .to(SEGMENTS)
          .elements()
          .last()
          .in(parsed(PATH, '/a'))
          .set('')
          .ok()
      ).toBe(false);
    });
  });

  describe('in a list that is empty', () => {
    const NEXT = new Rule('next', codec => codec.character(['a', 'z']).many());

    const FIRST = new Rule('first', codec =>
      codec.character(['a', 'z']).oneOrMore()
    );

    const AFTER_HOST = new Rule('after host', codec =>
      codec.list(codec.literal('/'), NEXT).many()
    );

    const SEGMENTS = new Rule('segments', codec =>
      codec.list(FIRST, codec.literal('/'), NEXT).many()
    );

    const PATH = new Rule('path', codec =>
      codec.choice(
        codec.sequence(codec.literal('//h'), AFTER_HOST),
        codec.sequence(codec.literal('/'), SEGMENTS.optional())
      )
    );

    const written = (set: Misfit.Written<Rule.Value<typeof PATH>>) => {
      assert(set.ok());

      return String(set.value());
    };

    const items = PATH.path().to(AFTER_HOST).elements();

    it('must create the item it sets where it is the next one', () => {
      const tree = parsed(PATH, '//h');

      expect([
        written(items.first().in(tree).set('z')),
        written(items.last().in(tree).set('z')),
        written(items.element(0).in(tree).set('z')),
        written(items.element(1).in(parsed(PATH, '//h/a')).set('z')),
        written(items.first().to(NEXT).in(tree).set('z')),
      ]).toEqual(['//h/z', '//h/z', '//h/z', '//h/a/z', '//h/z']);
    });

    it('must create the item it sets in a rule among several', () => {
      const lists = PATH.path().to(Rule.any(AFTER_HOST, SEGMENTS)).elements();

      expect([
        written(lists.first().in(parsed(PATH, '//h')).set('z')),
        written(lists.last().in(parsed(PATH, '//h')).set('z')),
        written(lists.first().in(parsed(PATH, '/')).set('z')),
      ]).toEqual(['//h/z', '//h/z', '/z']);
    });

    it('must leave the list as it is where the item would not be the next one', () => {
      const tree = parsed(PATH, '//h/a');

      expect([
        written(items.element(1).in(parsed(PATH, '//h')).set('z')),
        written(items.element(-2).in(tree).set('z')),
      ]).toEqual(['//h', '//h/a']);
    });

    it('must refuse an item the list refuses', () => {
      expect(items.first().in(parsed(PATH, '//h')).set('Z').ok()).toBe(false);
    });
  });

  describe('in a list of rules that is missing', () => {
    const SEGMENT = new Rule('segment', codec =>
      codec.character(['a', 'z']).oneOrMore()
    );

    const AFTER_HOST = new Rule('after host', codec =>
      codec.list(codec.literal('/'), SEGMENT).many()
    );

    const SEGMENTS = new Rule('segments', codec =>
      codec.list(SEGMENT, codec.literal('/'), SEGMENT).many()
    );

    const PATH = new Rule('path', codec =>
      codec.choice(
        codec.sequence(codec.literal('//h'), AFTER_HOST),
        codec.sequence(codec.literal('/'), SEGMENTS.optional()),
        codec.literal('-')
      )
    );

    const lists = PATH.path().to(Rule.any(AFTER_HOST, SEGMENTS)).elements();

    const written = (inserted: Codec.Parsed<Rule.Value<typeof PATH>>) => {
      assert(inserted.ok());

      return String(inserted.value());
    };

    it('must create the rule its place lacks with only the item it appends, prepends or inserts', () => {
      const tree = parsed(PATH, '/');

      expect([
        written(lists.in(tree).append('q')),
        written(lists.in(tree).prepend('q')),
        written(lists.in(tree).insert(0, 'q')),
      ]).toEqual(['/q', '/q', '/q']);
    });

    it('must create the rule its place lacks with only the node it appends', () => {
      const [segment] = lists.first().in(parsed(PATH, '/z')).values();

      assert(segment);

      expect(String(lists.in(parsed(PATH, '/')).append(segment))).toBe('/z');
    });

    it('must append to the rule the tree holds', () => {
      expect([
        written(lists.in(parsed(PATH, '//h')).append('q')),
        written(lists.in(parsed(PATH, '/a')).append('q')),
      ]).toEqual(['//h/q', '/a/q']);
    });

    it('must refuse to insert where no rule can be placed', () => {
      const appended = lists.in(parsed(PATH, '-')).append('q');

      assert(!appended.ok());
      expect(String(appended.error())).toBe(
        'Expected after host / segments, got nothing'
      );
    });

    describe('by switching to an alternative that holds a list', () => {
      const ITEMS = new Rule('items', codec =>
        codec.list(SEGMENT, codec.literal(','), SEGMENT).many()
      );

      const NOTHING = new Rule('nothing', codec =>
        codec.character(['a', 'z']).times(0)
      );

      const BRACKETED = new Rule('bracketed', codec =>
        codec.choice(
          codec.sequence(codec.literal('['), ITEMS, codec.literal(']')),
          ITEMS,
          NOTHING
        )
      );

      const items = BRACKETED.path().to(ITEMS).elements().keeping();

      it('must insert text where the item alone fills the place', () => {
        const appended = items.in(parsed(BRACKETED, '')).append('q');

        assert(appended.ok());
        expect(String(appended.value())).toBe('q');
      });

      it('must insert a node where the item alone fills the place', () => {
        const [item] = items.first().in(parsed(BRACKETED, 'z')).values();

        assert(item);

        expect(String(items.in(parsed(BRACKETED, '')).append(item))).toBe('z');
      });

      it('must insert into any of several lists where the item alone fills the place', () => {
        const COLUMNS = new Rule('columns', codec =>
          codec.list(SEGMENT, codec.literal('|'), SEGMENT).many()
        );

        const TABLE = new Rule('table', codec =>
          codec.choice(
            codec.sequence(codec.literal('['), ITEMS, codec.literal(']')),
            COLUMNS,
            NOTHING
          )
        );

        const appended = TABLE.path()
          .to(Rule.any(ITEMS, COLUMNS))
          .elements()
          .keeping()
          .in(parsed(TABLE, ''))
          .append('q');

        assert(appended.ok());
        expect(String(appended.value())).toBe('q');
      });

      it('must refuse an alternative that adds text besides the item', () => {
        const WRAPPED = new Rule('wrapped', codec =>
          codec.choice(
            codec.sequence(codec.literal('['), ITEMS, codec.literal(']')),
            NOTHING
          )
        );

        const appended = WRAPPED.path()
          .to(ITEMS)
          .elements()
          .keeping()
          .in(parsed(WRAPPED, ''))
          .append('q');

        assert(!appended.ok());
        expect(String(appended.error())).toBe('Expected items, got nothing');
      });

      it('must refuse an alternative that drops text', () => {
        const DASHED = new Rule('dashed', codec =>
          codec.choice(codec.literal('-'), ITEMS)
        );

        const appended = DASHED.path()
          .to(ITEMS)
          .elements()
          .keeping()
          .in(parsed(DASHED, '-'))
          .append('q');

        assert(!appended.ok());
        expect(String(appended.error())).toBe('Expected items, got nothing');
      });

      it('must refuse to insert a node where an alternative drops text', () => {
        const DASHED = new Rule('dashed', codec =>
          codec.choice(codec.literal('-'), ITEMS)
        );
        const [item] = items.first().in(parsed(BRACKETED, 'z')).values();

        assert(item);

        expect(() =>
          DASHED.path()
            .to(ITEMS)
            .elements()
            .keeping()
            .in(parsed(DASHED, '-'))
            .append(item)
        ).toThrow(
          new RangeError(
            'Cannot build a missing place: Expected items, got nothing'
          )
        );
      });
    });

    describe('where a switch would lose a part it keeps', () => {
      const LABEL = new Rule('label', codec =>
        codec.character(['a', 'z']).oneOrMore()
      );

      const LABELLED = new Rule('labelled', codec =>
        codec.choice(
          codec.sequence(LABEL, codec.literal(':')),
          codec.sequence(codec.literal('/'), SEGMENTS)
        )
      );

      const kept = LABELLED.path().to(SEGMENTS).elements().keeping(LABEL);

      it('must refuse to insert text', () => {
        const appended = kept.in(parsed(LABELLED, 'n:')).append('q');

        assert(!appended.ok());
        expect(appended.error()).toEqual(new Displacement('label', 'n'));
      });

      it('must report a lost part only where it keeps parts', () => {
        const tree = parsed(LABELLED, 'n:');
        const elements = LABELLED.path().to(SEGMENTS).elements();

        expectTypeOf(kept.in(tree).append('q')).toEqualTypeOf<
          Displacement.Parsed<typeof tree>
        >();
        expectTypeOf(elements.in(tree).append('q')).toEqualTypeOf<
          Codec.Parsed<typeof tree>
        >();
      });

      it('must refuse to insert a node', () => {
        const [segment] = kept.first().in(parsed(LABELLED, '/z')).values();

        assert(segment);

        expect(() => kept.in(parsed(LABELLED, 'n:')).append(segment)).toThrow(
          new RangeError("Cannot keep label 'n'")
        );
      });
    });

    it('must refuse to insert a node where no rule can be placed', () => {
      const [segment] = lists.first().in(parsed(PATH, '/z')).values();

      assert(segment);

      expect(() => lists.in(parsed(PATH, '-')).append(segment)).toThrow(
        new RangeError('Expected after host / segments, got nothing')
      );
    });

    it('must leave the tree as it is where it passes no list', () => {
      const tree = parsed(PATH, '/a');
      const appended = lists
        .where(() => false)
        .in(tree)
        .append('q');

      assert(appended.ok());
      expect(appended.value()).toBe(tree);
    });

    it('must refuse to set an item where no rule can be placed', () => {
      const set = lists.last().in(parsed(PATH, '-')).set('q');

      assert(!set.ok());
      expect(set.error()).toEqual(new Misfit('after host / segments', 'q'));
    });

    it('must refuse to set a node where no rule can be placed', () => {
      const [segment] = lists.first().in(parsed(PATH, '/z')).values();

      assert(segment);

      expect(() => lists.first().in(parsed(PATH, '-')).set(segment)).toThrow(
        new RangeError("Cannot place after host / segments 'z'")
      );
    });

    it('must leave the tree as it is where a rule holds no such item', () => {
      const tree = parsed(PATH, '/a');
      const set = lists.element(3).in(tree).set('q');

      assert(set.ok());
      expect(set.value()).toBe(tree);
    });

    it('must refuse to edit an item where no rule can be placed', () => {
      const edited = lists
        .last()
        .in(parsed(PATH, '-'))
        .edit(text => `${text}q`);

      assert(!edited.ok());
      expect(String(edited.error())).toBe(
        'Expected after host / segments, got nothing'
      );
    });

    it('must leave the tree as it is where a rule holds no item to edit', () => {
      const tree = parsed(PATH, '/a');
      const edited = lists
        .element(3)
        .in(tree)
        .edit(text => `${text}q`);

      assert(edited.ok());
      expect(edited.value()).toBe(tree);
    });
  });

  describe('insert, append and prepend', () => {
    const digits = (input: string) =>
      PORT.in(parsed(PORT, input)).elements().at(1).value().at(1);

    it('must insert an element at the index', () => {
      expect(String(digits('h:13').insert(1, parsed(DIGIT, '2')))).toBe(
        'h:123'
      );
    });

    it('must count a negative index from the end', () => {
      expect(String(digits('h:13').insert(-1, parsed(DIGIT, '2')))).toBe(
        'h:123'
      );
    });

    it('must insert an element from text', () => {
      const inserted = digits('h:13').insert(1, '2');

      assert(inserted.ok());
      expect(String(inserted.value())).toBe('h:123');
    });

    it('must refuse text the element does not accept', () => {
      expect(digits('h:13').insert(1, 'x').ok()).toBe(false);
    });

    it('must append and prepend an element', () => {
      expect(String(digits('h:2').append(parsed(DIGIT, '3')))).toBe('h:23');
      expect(String(digits('h:2').prepend(parsed(DIGIT, '1')))).toBe('h:12');
    });

    it('must append and prepend an element from text', () => {
      const appended = digits('h:2').append('3');
      const prepended = digits('h:2').prepend('1');

      assert(appended.ok() && prepended.ok());
      expect(String(appended.value())).toBe('h:23');
      expect(String(prepended.value())).toBe('h:12');
    });

    it('must create the parts around a missing repetition', () => {
      const appended = digits('h').append('8');

      assert(appended.ok());
      expect(String(appended.value())).toBe('h:8');
    });

    describe('around a missing place that cannot be built', () => {
      const SEGMENT = new Rule('segment', codec => codec.character(['a', 'z']));

      const PATH = new Rule('path', codec =>
        codec.sequence(
          codec.literal('/'),
          codec
            .sequence(
              SEGMENT.oneOrMore(),
              codec.sequence(codec.literal('/'), SEGMENT.many()).many()
            )
            .optional()
        )
      );

      const segments = (input: string) =>
        PATH.in(parsed(PATH, input)).elements().at(1).value().at(1);

      it('must refuse to insert an element from text', () => {
        const appended = segments('/').append('/x');

        assert(!appended.ok());
        expect(String(appended.error())).toBe('Expected segment, got nothing');
      });

      it('must refuse to insert an element', () => {
        const [element] = segments('/b/x').first().values();

        assert(element);
        expect(() => segments('/').prepend(element)).toThrow(
          'Cannot build a missing place: Expected segment, got nothing'
        );
      });

      it('must refuse to choose the text of a missing place', () => {
        const MARK = new Rule('mark', codec =>
          codec.choice(codec.literal('-'), codec.literal('.'))
        );

        const MARKS = new Rule('marks', codec =>
          codec.sequence(
            codec.literal('/'),
            codec
              .sequence(
                MARK.oneOrMore(),
                codec.sequence(codec.literal('/'), MARK.many()).many()
              )
              .optional()
          )
        );

        const appended = MARKS.in(parsed(MARKS, '/'))
          .elements()
          .at(1)
          .value()
          .at(1)
          .append('/-');

        assert(!appended.ok());
        expect(String(appended.error())).toBe('Expected mark, got nothing');
      });

      it('must insert where the place is there', () => {
        const appended = segments('/b').append('/x');

        assert(appended.ok());
        expect(String(appended.value())).toBe('/b/x');
      });
    });

    describe('in a list with a head', () => {
      const NAME = new Rule('name', codec =>
        codec.character(['a', 'z']).oneOrMore()
      );

      const SEGMENT = new Rule('segment', codec =>
        codec.character(['a', 'z']).many()
      );

      const NUMBER = new Rule('number', codec =>
        codec.character(['0', '9']).oneOrMore()
      );

      const PATH = new Rule('path', codec =>
        codec.list(NAME, codec.literal('/'), SEGMENT).many()
      );

      const VERSION = new Rule('version', codec =>
        codec.list(NAME, codec.literal('.'), NUMBER).many()
      );

      const written = (result: Misfit.Written<Node>) => {
        assert(result.ok());

        return String(result.value());
      };

      const segments = (input: string) =>
        PATH.in(parsed(PATH, input)).elements();

      it('must append an element after the head', () => {
        expect(written(segments('a').append('b'))).toBe('a/b');
      });

      it('must prepend a head and demote the former head', () => {
        const prepended = segments('a/b').prepend('x');

        assert(prepended.ok());
        expect(String(prepended.value())).toBe('x/a/b');
        expect(
          PATH.in(prepended.value())
            .elements()
            .element(1)
            .within(SEGMENT)
            .values()
            .toArray()
        ).toHaveLength(1);
      });

      it('must refuse a head the head does not accept', () => {
        expect(segments('a/b').prepend('').ok()).toBe(false);
      });

      it('must refuse to demote a head the element does not accept', () => {
        const prepended = VERSION.in(parsed(VERSION, 'a.1'))
          .elements()
          .prepend('b');

        assert(!prepended.ok());
        expect(String(prepended.error())).toBe("Expected number, got 'a'");
      });

      it('must refuse to demote a head in place of an inserted node', () => {
        const head = parsed(NAME, 'b');
        expect(() =>
          VERSION.in(parsed(VERSION, 'a.1')).elements().prepend(head)
        ).toThrow("Cannot demote the head: Expected number, got 'a'");
      });
    });

    describe('in a list', () => {
      const PARAM = new Rule('param', codec =>
        codec.character(['a', 'z']).oneOrMore()
      );

      const QUERY = new Rule('query', codec =>
        codec.list(PARAM, codec.literal('&'), PARAM).many()
      );

      const params = (input: string) =>
        QUERY.in(parsed(QUERY, input)).elements();

      const written = (result: Misfit.Written<Node>) => {
        assert(result.ok());

        return String(result.value());
      };

      it('must append and prepend with a separator', () => {
        expect(written(params('a').append('b'))).toBe('a&b');
        expect(written(params('a').prepend('b'))).toBe('b&a');
      });

      it('must insert between two elements with a separator', () => {
        expect(written(params('a&c').insert(1, 'b'))).toBe('a&b&c');
      });

      it('must remove the first element and the separator after it', () => {
        expect(String(removed(params('a&b&c').first().remove()))).toBe('b&c');
      });

      it('must set an element and keep the separators', () => {
        expect(written(params('a&b&c').element(1).set('x'))).toBe('a&x&c');
      });

      it('must separate with the first of the shortest separators', () => {
        const LIST = new Rule('list', codec =>
          codec
            .list(
              PARAM,
              codec.choice(codec.literal('&'), codec.literal(';')),
              PARAM
            )
            .many()
        );

        expect(written(LIST.in(parsed(LIST, 'a')).elements().append('b'))).toBe(
          'a&b'
        );
      });

      it('must refuse to insert where the separator has no default', () => {
        const LIST = new Rule('list', codec =>
          codec
            .list(PARAM, codec.character(['0', '9']).label('a digit'), PARAM)
            .many()
        );

        expect(() => LIST.in(parsed(LIST, 'a')).elements().append('b')).toThrow(
          RangeError
        );
      });
    });
  });

  describe('items', () => {
    const NAME = new Rule('name', codec =>
      codec.character(['a', 'z']).oneOrMore()
    );

    const SEGMENT = new Rule('segment', codec =>
      codec.character(['a', 'z']).many()
    );

    const PATH = new Rule('path', codec =>
      codec.list(NAME, codec.literal('/'), SEGMENT).many()
    );

    const PAIR = new Rule('pair', codec =>
      codec.character(['a', 'z']).oneOrMore()
    );

    const FORM = new Rule('form', codec =>
      codec.list(PAIR.optional(), codec.literal('&'), PAIR.optional()).many()
    );

    const items = (input: string) =>
      PATH.in(parsed(PATH, input)).elements().items();

    const pairs = (input: string) =>
      FORM.in(parsed(FORM, input)).elements().items();

    const written = (result: Result<Node, unknown>) => {
      assert(result.ok());

      return String(result.value());
    };

    it('must select every item, the head first', () => {
      expect(items('a/b/c').values().map(String).toArray()).toEqual([
        'a',
        'b',
        'c',
      ]);
    });

    it('must find the head as the first element', () => {
      expect(
        PATH.in(parsed(PATH, 'a/b')).elements().first().find().map(String)
      ).toEqual(new Present('a'));
    });

    it('must remove an item with the separator before it', () => {
      expect(
        written(
          items('a/b/c')
            .where(item => String(item) === 'b')
            .remove()
        )
      ).toBe('a/c');
    });

    it('must promote the next item when it removes the head', () => {
      const promoted = items('a/b')
        .where(item => String(item) === 'a')
        .remove();

      assert(promoted.ok());
      expect(String(promoted.value())).toBe('b');
      expect(NAME.in(promoted.value()).values().map(String).toArray()).toEqual([
        'b',
      ]);
    });

    it('must refuse to promote an item the head does not accept', () => {
      const promoted = items('a//c')
        .where(item => String(item) === 'a')
        .remove();

      assert(!promoted.ok());
      expect(String(promoted.error())).toBe("Expected path, got '/'");
    });

    it('must promote the next item however the removal selects the head', () => {
      const SEGMENTS = Rule.any(NAME, SEGMENT);
      const tree = parsed(PATH, 'a/b');

      expect(
        written(
          SEGMENTS.in(tree)
            .where(item => String(item) === 'a')
            .remove()
        )
      ).toBe('b');
      expect(
        PATH.in(tree)
          .within(SEGMENTS)
          .where(item => String(item) === 'a')
          .remove()
      ).toEqual(
        items('a/b')
          .where(item => String(item) === 'a')
          .remove()
      );
    });

    it('must refuse to promote an item however the removal selects the head', () => {
      const SEGMENTS = Rule.any(NAME, SEGMENT);

      expect(
        SEGMENTS.in(parsed(PATH, 'a//c'))
          .where(item => String(item) === 'a')
          .remove()
          .ok()
      ).toBe(false);
    });

    it('must refuse to empty a list below its fewest items', () => {
      const SOME = new Rule('some', codec =>
        codec.list(NAME, codec.literal('/'), SEGMENT).many()
      );
      const removal = SOME.in(parsed(SOME, 'a')).elements().items().remove();

      assert(!removal.ok());
      expect(String(removal.error())).toBe('Expected some, got end of input');
    });

    it('must remove every match in one rewrite', () => {
      expect(
        written(
          items('q/p/q')
            .where(item => String(item) === 'q')
            .remove()
        )
      ).toBe('p');
    });

    it('must set the head with the head and the others with the element', () => {
      expect(
        items('a/b')
          .where(item => String(item) === 'a')
          .set('')
          .ok()
      ).toBe(false);
      expect(
        written(
          items('a/b')
            .where(item => String(item) === 'b')
            .set('')
        )
      ).toBe('a/');
    });

    it('must remove an optional item with its separator', () => {
      expect(
        written(
          pairs('p&q')
            .where(item => String(item) === 'q')
            .remove()
        )
      ).toBe('p');
      expect(
        written(
          pairs('p&q')
            .where(item => String(item) === 'p')
            .remove()
        )
      ).toBe('q');
    });

    it('must remove every optional item that matches', () => {
      expect(
        written(
          pairs('q&p&q')
            .where(item => String(item) === 'q')
            .remove()
        )
      ).toBe('p');
    });

    it('must keep the separator when it empties an optional item', () => {
      const tree = parsed(FORM, 'p&q');

      expect(
        written(
          FORM.in(tree)
            .within(PAIR)
            .where(pair => String(pair) === 'p')
            .remove()
        )
      ).toBe('&q');
    });

    it('must narrow the items to a rule', () => {
      expect(items('a/b').to(NAME).values().map(String).toArray()).toEqual([
        'a',
      ]);
      expect(items('a/b').to(SEGMENT).values().map(String).toArray()).toEqual([
        'b',
      ]);
    });

    describe('led by a separator', () => {
      const ABEMPTY = new Rule('abempty', codec =>
        codec.list(codec.literal('/'), SEGMENT).many()
      );

      const segments = (input: string) =>
        ABEMPTY.in(parsed(ABEMPTY, input)).elements();

      it('must append, prepend and insert the text of an element', () => {
        expect(written(segments('/a/b').append('x'))).toBe('/a/b/x');
        expect(written(segments('/a/b').prepend('x'))).toBe('/x/a/b');
        expect(written(segments('/a/b').insert(1, 'x'))).toBe('/a/x/b');
      });

      it('must lead the first element of an empty list with a separator', () => {
        expect(written(segments('').append('x'))).toBe('/x');
      });

      it('must remove an item with the separator before it', () => {
        expect(
          written(
            segments('/a/b')
              .items()
              .where(item => String(item) === 'a')
              .remove()
          )
        ).toBe('/b');
      });

      it('must remove every match in one rewrite', () => {
        expect(
          written(
            segments('/q/p/q')
              .items()
              .where(item => String(item) === 'q')
              .remove()
          )
        ).toBe('/p');
      });

      it('must set an item', () => {
        expect(
          written(
            segments('/a/b')
              .items()
              .where(item => String(item) === 'b')
              .set('')
          )
        ).toBe('/a/');
      });
    });

    it('must filter the lists rather than their items', () => {
      const lists = PATH.in(parsed(PATH, 'a/b')).elements();

      expect(
        lists
          .where(list => String(list) === 'b')
          .values()
          .toArray()
      ).toEqual([]);
      expect(
        lists
          .where(list => list.elements().length === 2)
          .values()
          .map(String)
          .toArray()
      ).toEqual(['a/b']);
    });

    describe('of a part it keeps', () => {
      const STEP = new Rule('step', codec =>
        codec.character(['a', 'z'], ['.', '.']).many()
      );

      const FIRST = new Rule('first', codec =>
        codec.character(['a', 'z'], ['.', '.']).oneOrMore()
      );

      const ROOTLESS = new Rule('rootless', codec =>
        codec.list(FIRST, codec.literal('/'), STEP).many()
      );

      const ABSOLUTE = new Rule('absolute', codec =>
        codec.sequence(
          codec.literal('/'),
          codec.list(FIRST, codec.literal('/'), STEP).many().optional()
        )
      );

      const EMPTY = new Rule('empty', codec =>
        codec.character(['a', 'z']).times(0)
      );

      const ABEMPTY = new Rule('abempty', codec =>
        codec.list(codec.literal('/'), STEP).many()
      );

      const HIER = new Rule('hier', codec =>
        codec
          .sequence(codec.literal('//'), STEP, ABEMPTY)
          .or(ABSOLUTE)
          .or(ROOTLESS)
          .or(EMPTY)
      );

      const steps = (input: string) =>
        ROOTLESS.in(parsed(HIER, input)).elements().items();

      it('must switch to the kept part that reads an emptied list', () => {
        const removal = steps('a').keeping(ABSOLUTE, ROOTLESS, EMPTY).remove();

        assert(removal.ok());
        expect(String(removal.value())).toBe('');
        expect(
          EMPTY.in(removal.value()).values().map(String).toArray()
        ).toEqual(['']);
      });

      it('must switch to the kept part that reads an unpromoted list', () => {
        const removal = steps('..//x')
          .where(step => String(step) === '..')
          .keeping(ABSOLUTE, ROOTLESS, EMPTY)
          .remove();

        assert(removal.ok());
        expect(String(removal.value())).toBe('/x');
        expect(
          ABSOLUTE.in(removal.value()).values().map(String).toArray()
        ).toEqual(['/x']);
      });

      it('must refuse a switch to what no kept part reads', () => {
        const removal = Rule.any(FIRST, STEP)
          .in(parsed(HIER, '/.//x'))
          .where(step => String(step) === '.')
          .keeping(ABSOLUTE, ROOTLESS, EMPTY)
          .remove();

        assert(!removal.ok());
        expect(removal.error()).toBeInstanceOf(Displacement);
      });

      it('must refuse to switch a part it does not keep', () => {
        expect(steps('a').remove().ok()).toBe(false);
        expect(steps('a').keeping(ABSOLUTE).remove().ok()).toBe(false);
      });

      describe('when edited to a text its place cannot take', () => {
        const forms = (input: string) =>
          Rule.any(ABSOLUTE, ROOTLESS, EMPTY).in(parsed(HIER, input));

        it('must switch to the kept part that reads the text', () => {
          const edited = forms('x/../y')
            .keeping(ABSOLUTE, ROOTLESS, EMPTY)
            .edit(path => path.replace('x/..', ''));

          assert(edited.ok());
          expect(
            ABSOLUTE.in(edited.value()).values().map(String).toArray()
          ).toEqual(['/y']);
        });

        it('must put the text it edits each node to', () => {
          expect(
            written(
              Rule.any(FIRST, STEP)
                .in(parsed(HIER, 'x/y'))
                .keeping(ABSOLUTE, ROOTLESS, EMPTY)
                .edit(step => (step === 'x' ? '' : `${step}${step}`))
            )
          ).toBe('/yy');
        });

        it('must refuse a switch that reads a part it keeps as another', () => {
          expect(
            forms('x')
              .keeping(ABSOLUTE, ROOTLESS, EMPTY)
              .edit(() => '//y')
              .ok()
          ).toBe(false);
        });

        it('must refuse to switch a part it does not keep', () => {
          expect(forms('x/../y').edit(() => '/y')).toEqual(
            new Failure(new Misfit('absolute', '/y'))
          );
        });

        it('must refuse to edit a place that is missing', () => {
          expect(
            HIER.in(parsed(HIER, 'x'))
              .to(EMPTY)
              .keeping(ABSOLUTE, ROOTLESS, EMPTY)
              .edit(() => '')
              .ok()
          ).toBe(false);
        });

        it('must tell the displacement it may refuse with', () => {
          expectTypeOf(
            forms('x')
              .keeping(ABSOLUTE, ROOTLESS, EMPTY)
              .edit(() => '')
          ).toEqualTypeOf<
            Misfit.Written<Rule.Value<typeof HIER>, Displacement>
          >();
        });
      });

      describe('when set to a text its place cannot take', () => {
        const segments = (input: string, name: string) =>
          Rule.any(FIRST, STEP)
            .in(parsed(HIER, input))
            .where(step => String(step) === name);

        const kept = (input: string, name: string) =>
          segments(input, name).keeping(ABSOLUTE, ROOTLESS, EMPTY);

        it('must switch to the kept part that reads the text', () => {
          const set = kept('x/y', 'x').set('');

          assert(set.ok());
          expect(String(set.value())).toBe('/y');
          expect(
            ABSOLUTE.in(set.value()).values().map(String).toArray()
          ).toEqual(['/y']);
        });

        it('must switch to the kept part that reads the text it empties', () => {
          const set = kept('x', 'x').set('');

          assert(set.ok());
          expect(EMPTY.in(set.value()).values().map(String).toArray()).toEqual([
            '',
          ]);
        });

        it('must switch the first segment it empties before a removal', () => {
          const set = kept('x/../y', 'x').set('');

          assert(set.ok());
          expect(
            written(
              Rule.any(FIRST, STEP)
                .in(set.value())
                .where(step => String(step) === '..')
                .keeping(ABSOLUTE, ROOTLESS, EMPTY)
                .prune()
            )
          ).toBe('/y');
        });

        it('must refuse a switch that reads a part it keeps as another', () => {
          expect(kept('x//y', 'x').set('')).toEqual(
            new Failure(new Displacement('rootless', '//y'))
          );
        });

        it('must refuse to switch a part it does not keep', () => {
          expect(segments('x/y', 'x').set('')).toEqual(
            new Failure(new Misfit('step', ''))
          );
        });

        it('must refuse a text that no rule it selects reads', () => {
          const set = kept('x', 'x').set('/');

          assert(!set.ok());
          expect(set.error()).not.toBeInstanceOf(Misfit);
        });
      });

      describe('that an optional part also holds', () => {
        const ROOTED = new Rule('rooted', codec =>
          codec.sequence(codec.literal('/'), ROOTLESS.optional())
        );

        const ROUTE = new Rule('route', codec =>
          codec.choice(ROOTED, ROOTLESS, EMPTY)
        );

        const only = (input: string) =>
          ROOTLESS.in(parsed(ROUTE, input))
            .elements()
            .items()
            .keeping(ROOTLESS, EMPTY)
            .remove();

        it('must leave out the optional part it empties', () => {
          expect(written(only('/a'))).toBe('/');
        });

        it('must switch to the kept part that reads the list it empties', () => {
          expect(written(only('a'))).toBe('');
        });

        it('must refuse a text that no part it keeps can read', () => {
          const set = Rule.any(FIRST, STEP)
            .in(parsed(ROUTE, 'x//y'))
            .where(step => String(step) === 'x')
            .keeping(ROUTE, ROOTED, ROOTLESS)
            .set('');
          const unread = ROUTE.parse('//y');

          assert(!set.ok());
          assert(!unread.ok());
          expect(set.error()).toEqual(unread.error());
        });

        it('must refuse a removal that no part it keeps can read', () => {
          const removal = Rule.any(FIRST, STEP)
            .in(parsed(ROUTE, '/a//x'))
            .where(step => String(step) === 'a')
            .keeping(ROUTE, ROOTED, ROOTLESS)
            .remove();
          const unread = ROUTE.parse('//x');

          assert(!removal.ok());
          assert(!unread.ok());
          expect(removal.error()).toEqual(unread.error());
        });

        it('must refuse to switch to a part it does not keep', () => {
          expect(
            ROOTLESS.in(parsed(ROUTE, 'a'))
              .elements()
              .items()
              .keeping(ROOTLESS)
              .remove()
              .ok()
          ).toBe(false);
        });
      });
    });

    it('must remove what it keeps the parts of', () => {
      expect(
        written(
          items('a/b')
            .where(item => String(item) === 'b')
            .keeping(NAME)
            .remove()
        )
      ).toBe('a');
    });
  });

  describe('alternative', () => {
    it('must narrow to the alternative taken', () => {
      expect(
        SIGN.in(parsed(SIGN, '-1')).elements().alternative(1).find().map(String)
      ).toEqual(new Present('-1'));
    });

    it('must take another alternative with a default when set', () => {
      expect(
        String(
          SIGN.in(parsed(SIGN, '+'))
            .elements()
            .alternative(1)
            .at(1)
            .set(parsed(DIGIT.many(), '5'))
        )
      ).toBe('-5');
    });

    it('must keep the alternative taken when left as the default', () => {
      const tree = parsed(SIGN, '+');

      expect(
        SIGN.in(tree)
          .elements()
          .alternative(1)
          .modify(value => value)
      ).toEqual(tree);
    });

    it('must take another alternative without a default around the value set', () => {
      const tree = parsed(SIGNED, '#1');

      expect(SIGNED.in(tree).elements().alternative(0).find()).toEqual(
        new Absent()
      );
      expect(
        String(
          SIGNED.in(tree).elements().alternative(0).set(parsed(DIGIT, '2'))
        )
      ).toBe('2');
    });
  });
});
