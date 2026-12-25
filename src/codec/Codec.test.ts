import { assert, describe, expect, expectTypeOf, it, vi } from 'vitest';

import { PartialIso, Prism } from '@fundamentry/category';
import { Failure, type Result, Success } from '@fundamentry/coproduct';
import { Range, RangeSet } from '@fundamentry/range';
import { NonNegativeInteger, UnicodeScalarValue } from '@fundamentry/scalar';

import { Named } from '#project/expectation';
import { Mismatch } from '#project/mismatch';
import { Misprint } from '#project/misprint';
import {
  Choice,
  Character,
  type Node,
  Option,
  Repetition,
  Sequence,
  Focus,
  type Literal,
} from '#project/tree';

import { alphabet, CharacterSet } from './CharacterSet.js';
import { Codec } from './Codec.js';
import { preset } from './Defaults.js';
import { Entries, entry, narrow } from './Entries.js';
import { type Insertion, insert, insertion } from './Insertion.js';
import { Junction } from './Junction.js';
import { gaps, occurrences, route, union } from './Routing.js';
import { Slots } from './Slots.js';
import { members, Union } from './Union.js';
import { write, Writer } from './Writer.js';

class Exposed extends Codec<never> {
  static readonly build = Codec.builder;

  static readonly terminal = Codec.terminal;

  static rule<Value extends Node>(
    target: Union.Member,
    body: Codec<Value>
  ): Codec<never> {
    return new Exposed(
      Codec.named(
        () => target,
        () => body
      )
    );
  }
}

const { build, terminal } = Exposed;

const member = (): Union.Member => {
  const target: Union.Member = {
    name: () => 'target',
    characters: () => RangeSet.empty(),
    rule: () => target,
    restricting: grammar => grammar,
    is: () => false,
    parse: () => new Failure(new Mismatch(0, [], 'nothing')),
    [route]: () => new Junction([]),
    [gaps]: () => [],
    [preset]: () => new Map(),
    [union]: targets => new Union(new Junction([]), targets.optic()),
    [occurrences]: () => [],
    [entry]: way => Exposed.rule(target, letter)[entry](way),
    [insertion]: index => Exposed.rule(target, letter)[insertion](index),
  };

  return target;
};

const character = (value: string): Character =>
  new Character(UnicodeScalarValue.of(value));

const characters = (text: string): readonly Character[] =>
  Array.from(text, character);

const parse = <A extends Node>(
  codec: Codec<A>,
  input: string
): Codec.Parsed<A> => codec.parse(input);

const print = <A extends Node>(codec: Codec<A>, value: A) => codec.print(value);

const matching = (pattern: RegExp, name: string) =>
  terminal(
    PartialIso.of<UnicodeScalarValue, Character, string, string>(
      candidate =>
        pattern.test(candidate.toString())
          ? new Success(new Character(candidate))
          : new Failure(`Expected ${name}, got '${candidate.toString()}'`),
      value => new Success(value.codePoint())
    ),
    new Named(name)
  );

const digit = matching(/^[0-9]$/u, 'a digit');
const letter = matching(/^[a-z]$/u, 'a letter');

const error = new Error('Oops!');

const mockedCodec = () => {
  const to = vi.fn<(token: UnicodeScalarValue) => Result<Character, string>>();
  const from =
    vi.fn<(value: Character) => Result<UnicodeScalarValue, string>>();

  return {
    codec: terminal(PartialIso.of(to, from), new Named('a mock')),
    to,
    from,
  };
};

describe('Codec', () => {
  describe('terminal', () => {
    it('must report end of input', () => {
      const outcome = parse(digit, '');

      assert(!outcome.ok());
      expect(String(outcome.error())).toBe(
        'Expected a digit, got end of input'
      );
    });

    it('must parse a token into whatever its conversion makes of it', () => {
      expect(parse(digit, '1')).toEqual(new Success(character('1')));
    });

    it('must report the rejection message for a token its conversion does not accept', () => {
      const outcome = parse(digit, 'x');

      assert(!outcome.ok());
      expect(String(outcome.error())).toBe("Expected a digit, got 'x'");
    });

    it('must propagate an error thrown while converting a token', () => {
      const { codec, to } = mockedCodec();

      to.mockImplementationOnce(() => {
        throw error;
      });

      expect(() => parse(codec, 'x')).toThrow(error);
    });

    it('must print a value through its conversion', () => {
      expect(print(digit, character('1'))).toEqual(new Success('1'));
    });

    it('must reject printing a value that does not belong to it', () => {
      expect(print(digit, character('x'))).toEqual(
        new Failure(new Misprint([], "'x' does not belong to this rule"))
      );
    });

    it('must report why its conversion does not convert a value back', () => {
      const { codec, from } = mockedCodec();

      from.mockReturnValueOnce(new Failure('nope'));

      expect(print(codec, character('x'))).toEqual(
        new Failure(new Misprint([], 'nope'))
      );
    });
  });

  describe('character', () => {
    const digits = RangeSet.of(
      Range.closed(UnicodeScalarValue.of('0'), UnicodeScalarValue.of('9'))
    );
    const numeral = build.character(digits);

    it('must parse a code point within its ranges', () => {
      expect(parse(numeral, '0')).toEqual(new Success(character('0')));
    });

    it('must expect its ranges where a code point falls outside them', () => {
      const outcome = parse(numeral, 'a');

      assert(!outcome.ok());
      expect(String(outcome.error())).toBe("Expected %x30-39, got 'a'");
    });

    it('must print the code point of a character within its ranges', () => {
      expect(print(numeral, character('0'))).toEqual(new Success('0'));
    });

    it('must reject printing a character outside its ranges', () => {
      expect(print(numeral, character('a'))).toEqual(
        new Failure(new Misprint([], "'a' does not belong to this rule"))
      );
    });

    it('must reject printing a node that is not a character', () => {
      expect(
        print(numeral, new Sequence([character('0')]) as unknown as Character)
      ).toEqual(new Failure(new Misprint([], "'0' is not a character")));
    });

    const accepts = (codec: Codec<Character>, text: string) =>
      Array.from(text, token => parse(codec, token).ok());

    it('must accept a single character', () => {
      expect(accepts(build.character('2'), '23')).toEqual([true, false]);
    });

    it('must accept any of several characters', () => {
      expect(accepts(build.character('V', 'v'), 'Vvw')).toEqual([
        true,
        true,
        false,
      ]);
    });

    it('must reject a string of more than one character', () => {
      expect(() => build.character('Vv')).toThrow(RangeError);
      expect(() => build.character(['0', '42'])).toThrow(RangeError);
    });

    it('must accept a closed range of characters', () => {
      expect(accepts(build.character(['0', '4']), '045')).toEqual([
        true,
        true,
        false,
      ]);
    });

    it('must accept code points given by number, alone and as range bounds', () => {
      expect(accepts(build.character(0x56, [0x30, 0x39]), 'V5v')).toEqual([
        true,
        true,
        false,
      ]);
    });

    it('must accept code points and sets of code points as they are', () => {
      const codec = build.character(
        UnicodeScalarValue.of('x'),
        RangeSet.of(
          Range.closed(UnicodeScalarValue.of('a'), UnicodeScalarValue.of('c'))
        )
      );

      expect(accepts(codec, 'xbd')).toEqual([true, true, false]);
    });

    it('must expect every member it was given as one set', () => {
      const outcome = parse(build.character('x', ['0', '9']), '!');

      assert(!outcome.ok());
      expect(String(outcome.error())).toBe("Expected %x30-39 / %x78, got '!'");
    });
  });

  describe('literal', () => {
    it('must produce a literal', () => {
      expectTypeOf(build.literal('::')).toEqualTypeOf<Codec<Literal>>();
    });

    it('must parse into a sequence of its characters', () => {
      expect(parse(build.literal('::'), '::')).toEqual(
        new Success(new Sequence(characters('::')))
      );
    });

    it('must expect the whole literal where it does not start', () => {
      const outcome = parse(build.literal('http'), 'ftp');

      assert(!outcome.ok());
      expect(String(outcome.error())).toBe('Expected %s"http", got \'f\'');
    });

    it('must expect the next matching where it stops part way', () => {
      const outcome = parse(build.literal('http'), 'htp');

      assert(!outcome.ok());
      expect(String(outcome.error())).toBe('Expected %s"t", got \'p\'');
    });

    it('must match case-sensitively by default', () => {
      expect(parse(build.literal('http'), 'HTTP').ok()).toBe(false);
    });

    it('must match empty input for an empty literal', () => {
      expect(parse(build.literal(''), '')).toEqual(
        new Success(new Sequence([]))
      );
    });
  });

  describe('sequence', () => {
    const codec = build.sequence(digit, letter);

    it('must parse its elements in sequence', () => {
      expect(parse(codec, '1a')).toEqual(
        new Success(new Sequence([character('1'), character('a')]))
      );
    });

    it('must fail at the first element its codec does not accept, without trying the rest', () => {
      const { codec: rest, to } = mockedCodec();

      const outcome = parse(build.sequence(digit, rest), 'xy');

      assert(!outcome.ok());
      expect(String(outcome.error())).toBe("Expected a digit, got 'x'");
      expect(to).not.toHaveBeenCalled();
    });

    it('must print its elements in sequence', () => {
      expect(
        print(codec, new Sequence([character('1'), character('a')]))
      ).toEqual(new Success('1a'));
    });
  });

  describe('parse', () => {
    it('must round-trip a whole input', () => {
      const codec = digit.oneOrMore();

      expect(parse(codec, '123')).toEqual(
        new Success(new Repetition(characters('123')))
      );
      expect(print(codec, new Repetition(characters('123')))).toEqual(
        new Success('123')
      );
    });

    it('must reject trailing input, reporting where it starts', () => {
      const outcome = parse(digit.oneOrMore(), '12a');

      assert(!outcome.ok());
      expect(String(outcome.error())).toBe(
        "Expected a digit or end of input, got 'a'"
      );
      expect(outcome.error().offset()).toBe(2);
    });

    it.each([
      ['a high surrogate', 'x😀\uD800', "'\\uD800'"],
      ['a low surrogate', 'x😀\uDC00y', "'\\uDC00'"],
    ])(
      'must report %s that stands alone, counting code points',
      (_, input, found) => {
        const outcome = parse(digit.or(letter).oneOrMore(), input);

        assert(!outcome.ok());
        expect(String(outcome.error())).toBe(
          `Expected a character, got ${found}`
        );
        expect(outcome.error().offset()).toBe(2);
      }
    );

    it('must report a lone surrogate before any mismatch that comes earlier', () => {
      const outcome = parse(digit, 'x\uD800');

      assert(!outcome.ok());
      expect(String(outcome.error())).toBe(
        "Expected a character, got '\\uD800'"
      );
      expect(outcome.error().offset()).toBe(1);
    });

    it('must report the furthest failure across backtracked branches', () => {
      const outcome = parse(
        build.sequence(digit.or(build.sequence(digit, digit)), letter),
        '123'
      );

      assert(!outcome.ok());
      expect(String(outcome.error())).toBe("Expected a letter, got '3'");
      expect(outcome.error().offset()).toBe(2);
    });

    it('must report trailing input after the furthest candidate', () => {
      const outcome = parse(digit.or(build.sequence(digit, digit)), '12a');

      assert(!outcome.ok());
      expect(String(outcome.error())).toBe("Expected end of input, got 'a'");
      expect(outcome.error().offset()).toBe(2);
    });

    it.each<
      [
        string,
        (one: Codec<Character>, input: string) => Result<unknown, unknown>,
      ]
    >([
      [
        'oneOrMore().many()',
        (one, input) => parse(one.oneOrMore().many(), input),
      ],
      ['or(itself).many()', (one, input) => parse(one.or(one).many(), input)],
      [
        'or(sequence(itself, itself)).many()',
        (one, input) => parse(one.or(build.sequence(one, one)).many(), input),
      ],
    ])(
      'must fail %s within polynomially many token conversions',
      (_, grammar) => {
        const input = `${'1'.repeat(20)}!`;
        const { codec: one, to } = mockedCodec();

        to.mockImplementation(token =>
          token.equals(UnicodeScalarValue.of('1'))
            ? new Success(new Character(token))
            : new Failure("Expected '1'")
        );

        expect(grammar(one, input).ok()).toBe(false);
        expect(to.mock.calls.length).toBeLessThan(input.length ** 2);
      }
    );

    it('must stop exploring once it finds a full parse', () => {
      const { codec: next, to } = mockedCodec();

      expect(parse(digit.or(next), '1')).toEqual(
        new Success(new Choice(0, character('1')))
      );
      expect(to).not.toHaveBeenCalled();
    });

    it('must be stack-safe when backtracking over long input', () => {
      const input = '1'.repeat(100_000);

      expect(parse(build.sequence(digit.many(), digit), input).ok()).toBe(true);
    });
  });

  describe('choice', () => {
    const bang = matching(/^!$/u, "'!'");
    const codec = build.choice(digit, letter, bang);

    it('must take in the alternatives of a nested choice', () => {
      const nested = build.choice(build.choice(digit, letter), bang);

      expectTypeOf(nested).toEqualTypeOf<
        Codec<Choice<[Character, Character, Character]>>
      >();
      expect(parse(nested, '!')).toEqual(
        new Success(new Choice(2, character('!')))
      );
    });

    it('must define a nested choice as one alternation', () => {
      expect(
        String(
          build
            .choice(
              build.choice(build.literal('a'), build.literal('b')),
              build.literal('c')
            )
            .definition()
        )
      ).toBe('%s"a" / %s"b" / %s"c"');
    });

    it('must choose among several alternatives', () => {
      expect(parse(codec, 'a')).toEqual(
        new Success(new Choice(1, character('a')))
      );
    });

    it('must report every alternative that cannot start with the next token', () => {
      const outcome = parse(codec, '?');

      assert(!outcome.ok());
      expect(String(outcome.error())).toBe(
        "Expected a digit, a letter, or '!', got '?'"
      );
    });

    it('must print a value with the alternative it took', () => {
      expect(print(codec, new Choice(2, character('!')))).toEqual(
        new Success('!')
      );
    });
  });

  describe('or', () => {
    const codec = digit.or(letter);

    it('must report the alternative that got furthest', () => {
      const bracketed = build.sequence(
        matching(/^\[$/u, "'['"),
        digit,
        matching(/^\]$/u, "']'")
      );
      const outcome = parse(bracketed.or(letter), '[1x');

      assert(!outcome.ok());
      expect(String(outcome.error())).toBe("Expected ']', got 'x'");
    });

    it('must report every alternative that got as far, in the order tried', () => {
      const outcome = parse(codec, '!');

      assert(!outcome.ok());
      expect(String(outcome.error())).toBe(
        "Expected a digit or a letter, got '!'"
      );
    });

    it('must report every alternative of a chain that cannot start with the next token', () => {
      const bang = matching(/^!$/u, "'!'");
      const outcome = parse(digit.or(letter).or(bang), '?');

      assert(!outcome.ok());
      expect(String(outcome.error())).toBe(
        "Expected a digit, a letter, or '!', got '?'"
      );
    });

    it('must report every alternative at the end of input', () => {
      const outcome = parse(digit.or(build.sequence(letter, digit)), '');

      assert(!outcome.ok());
      expect(String(outcome.error())).toBe(
        'Expected a digit or a letter, got end of input'
      );
    });

    it('must report a repetition that cannot start with the next token', () => {
      const outcome = parse(digit.oneOrMore().or(letter), '!');

      assert(!outcome.ok());
      expect(String(outcome.error())).toBe(
        "Expected a digit or a letter, got '!'"
      );
    });

    it('must report what follows an empty repetition that cannot start with the next token', () => {
      const outcome = parse(
        build
          .sequence(
            digit.repeat(
              Range.closed(NonNegativeInteger.of(0), NonNegativeInteger.of(0))
            ),
            letter
          )
          .or(digit),
        '!'
      );

      assert(!outcome.ok());
      expect(String(outcome.error())).toBe(
        "Expected a letter or a digit, got '!'"
      );
    });

    it('must extend a chain of alternatives instead of nesting it', () => {
      const bang = matching(/^!$/u, "'!'");
      const chain = digit.or(letter).or(bang);

      expectTypeOf(chain).toEqualTypeOf<
        Codec<Choice<[Character, Character, Character]>>
      >();
      expect(parse(chain, '!')).toEqual(
        new Success(new Choice(2, character('!')))
      );
    });

    it('must take in the alternatives of an alternation it is given', () => {
      const bang = matching(/^!$/u, "'!'");

      expect(parse(digit.or(letter.or(bang)), '!')).toEqual(
        new Success(new Choice(2, character('!')))
      );
    });

    it('must take in the alternatives of a labelled alternation', () => {
      const bang = matching(/^!$/u, "'!'");

      expect(
        parse(digit.or(letter).label('an alphanumeric').or(bang), 'a')
      ).toEqual(new Success(new Choice(1, character('a'))));
    });

    it('must print a value of a flattened alternation', () => {
      const bang = matching(/^!$/u, "'!'");

      expect(
        print(digit.or(letter.or(bang)), new Choice(2, character('!')))
      ).toEqual(new Success('!'));
    });

    it('must report a labelled alternative by its label within a chain', () => {
      const bang = matching(/^!$/u, "'!'");
      const outcome = parse(
        digit.or(letter).label('an alphanumeric').or(bang),
        '?'
      );

      assert(!outcome.ok());
      expect(String(outcome.error())).toBe(
        "Expected an alphanumeric or '!', got '?'"
      );
    });

    it('must report each distinct failure once', () => {
      const outcome = parse(digit.or(digit), 'x');

      assert(!outcome.ok());
      expect(String(outcome.error())).toBe("Expected a digit, got 'x'");
    });

    it('must fall back to a later alternative when an earlier one fails', () => {
      expect(parse(codec, 'x')).toEqual(
        new Success(new Choice(1, character('x')))
      );
    });

    it('must backtrack into the next alternative when the rest does not match', () => {
      expect(
        parse(
          build.sequence(digit.or(build.sequence(digit, digit)), letter),
          '12a'
        )
      ).toEqual(
        new Success(
          new Sequence([
            new Choice(1, new Sequence([character('1'), character('2')])),
            character('a'),
          ])
        )
      );
    });

    it('must prefer the earlier alternative when both parse the whole input', () => {
      expect(parse(digit.or(build.sequence(digit)), '1')).toEqual(
        new Success(new Choice(0, character('1')))
      );
    });

    it('must print a value with the first alternative', () => {
      expect(print(codec, new Choice(0, character('1')))).toEqual(
        new Success('1')
      );
    });

    it('must print a value with a later alternative', () => {
      expect(print(codec, new Choice(1, character('x')))).toEqual(
        new Success('x')
      );
    });
  });

  describe('parse', () => {
    it('must read no further into its input than it needs', () => {
      const of = vi.spyOn(UnicodeScalarValue, 'of');

      try {
        expect(parse(digit, `x${'1'.repeat(1_000)}`).ok()).toBe(false);
        expect(of.mock.calls.length).toBeLessThan(3);
      } finally {
        of.mockRestore();
      }
    });

    it('must not expect characters of an empty set', () => {
      const outcome = parse(
        build.sequence(
          build.literal('x'),
          build.character().or(build.character('a'))
        ),
        'xb'
      );

      assert(!outcome.ok());
      expect(String(outcome.error())).toBe("Expected %x61, got 'b'");
    });

    it('must read text by code point, not by code unit', () => {
      expect(parse(build.character(0x1f600), '😀')).toEqual(
        new Success(character('😀'))
      );
    });
  });

  describe('print', () => {
    it('must print a value as a string', () => {
      expect(
        build
          .literal('a:')
          .or(digit)
          .print(new Choice(0, new Sequence(characters('a:'))))
      ).toEqual(new Success('a:'));
    });

    it('must refuse a value it cannot print', () => {
      expect(digit.print(character('x'))).toEqual(
        new Failure(new Misprint([], "'x' does not belong to this rule"))
      );
    });

    it('must print a code point outside the basic plane whole', () => {
      expect(build.character(0x1f600).print(character('😀'))).toEqual(
        new Success('😀')
      );
    });
  });

  describe('is', () => {
    it('must accept a node it can print', () => {
      expect(digit.many().is(new Repetition(characters('12')))).toBe(true);
    });

    it('must refuse a node it cannot print', () => {
      expect(digit.many().is(new Repetition(characters('1a')))).toBe(false);
    });

    it('must accept the head an item counted from the end may be', () => {
      const [, last] = build
        .list(letter, build.literal('&'), digit)
        .many()
        [entry](Entries.item(-1));

      expect(last.is(character('1'))).toBe(true);
      expect(last.is(character('a'))).toBe(true);
      expect(last.is(character('&'))).toBe(false);
    });
  });

  describe('optic', () => {
    it('must preview a node it can print', () => {
      const node = new Sequence(characters('1a'));

      expect(build.sequence(digit, letter).optic().preview(node)).toEqual(
        new Success(node)
      );
    });

    it('must not preview a node it cannot print', () => {
      expect(
        build.sequence(digit, letter).optic().preview(character('1'))
      ).toEqual(new Failure(undefined));
    });
  });

  describe('at', () => {
    it('must parse with the element of a sequence at the index', () => {
      const second = build.sequence(digit, letter).at(1);

      expect(parse(second, 'a').ok()).toBe(true);
      expect(parse(second, '1').ok()).toBe(false);
    });

    it('must see through a label', () => {
      const first = build.sequence(digit, letter).label('pair').at(0);

      expect(parse(first, '1').ok()).toBe(true);
    });

    it('must type the codec by the element at the index', () => {
      expectTypeOf(
        build.sequence(digit, build.literal('-')).at(1)
      ).toEqualTypeOf<Codec<Literal>>();
    });
  });

  describe('alternative', () => {
    it('must parse with the alternative at the index', () => {
      const second = build.choice(digit, letter).alternative(1);

      expect(parse(second, 'a').ok()).toBe(true);
      expect(parse(second, '1').ok()).toBe(false);
    });

    it('must index the alternatives of nested choices as the parse does', () => {
      const codec = build.choice(
        build.choice(digit, letter),
        build.literal('-')
      );
      const parsed = parse(codec, '-');

      assert(parsed.ok());
      expect(parsed.value().index()).toBe(2);
      expect(parse(codec.alternative(2), '-').ok()).toBe(true);
    });
  });

  describe('value', () => {
    it('must parse with what an option holds', () => {
      const held = digit.optional().value();

      expect(parse(held, '1').ok()).toBe(true);
      expect(parse(held, '').ok()).toBe(false);
    });
  });

  describe('element', () => {
    it('must parse with what a repetition repeats', () => {
      const repeated = digit.many().element();

      expect(parse(repeated, '1').ok()).toBe(true);
      expect(parse(repeated, '11').ok()).toBe(false);
    });
  });

  describe('separator', () => {
    it('must parse with what separates the elements of a list', () => {
      const separator = build
        .list(digit, build.literal('&'), digit)
        .many()
        .separator();

      expect(parse(separator, '&').ok()).toBe(true);
      expect(parse(separator, '1').ok()).toBe(false);
    });
  });

  describe('separators', () => {
    it('must have none for a plain repetition', () => {
      expect(digit.many().separators()).toEqual([]);
    });

    it('must have the separator of a list', () => {
      const [separator] = build
        .list(digit, build.literal('&'), digit)
        .many()
        .separators();

      expect(separator && String(separator.definition())).toBe('"&"');
    });
  });

  describe('head', () => {
    it('must be the element of a repetition', () => {
      expect(String(digit.many().head().definition())).toBe('<a digit>');
    });

    it('must be the element of a list led by its separator', () => {
      expect(
        String(build.list(build.literal('&'), digit).many().head().definition())
      ).toBe('<a digit>');
    });

    it('must be the head of a list', () => {
      const list = build.list(letter, build.literal('&'), digit).many();

      expect(String(list.head().definition())).toBe('<a letter>');
      expect(list.separators()).toHaveLength(1);
    });
  });

  describe('separating', () => {
    it('must count the separators a list of so many elements holds', () => {
      expect(
        build.list(digit, build.literal('&'), digit).many().separating(2)
      ).toBe(1);
      expect(build.list(build.literal('/'), digit).many().separating(2)).toBe(
        2
      );
      expect(digit.many().separating(2)).toBe(0);
    });
  });

  describe('items', () => {
    it('must accept the head and the elements of a list', () => {
      const items = build
        .list(letter, build.literal('&'), digit)
        .many()
        .items();

      expect(items.is(character('a'))).toBe(true);
      expect(items.is(character('1'))).toBe(true);
      expect(items.is(character('&'))).toBe(false);
    });
  });

  describe('default', () => {
    it('must parse the default text of the codec', () => {
      const defaulted = build
        .sequence(build.literal('-'), digit.optional())
        .default();

      assert(defaulted.ok());
      expect(defaulted.value()).toEqual(
        new Sequence([new Sequence(characters('-')), new Option()])
      );
    });

    it('must default past an alternative of no characters', () => {
      expect(build.character().or(build.character('a')).default()).toEqual(
        new Success(new Choice(1, character('a')))
      );
    });

    it('must report what has no default', () => {
      const defaulted = build.sequence(build.literal('-'), digit).default();

      assert(!defaulted.ok());
      expect(String(defaulted.error())).toBe('a digit');
    });

    it('must not choose between the shortest texts of the codec', () => {
      const defaulted = build
        .choice(build.literal('-'), build.literal('.'))
        .default();

      assert(!defaulted.ok());
      expect(String(defaulted.error())).toBe(
        'Expected "-" or ".", got nothing'
      );
    });

    it('must parse the default text around the presets', () => {
      const defaulted = build
        .sequence(build.literal('-'), digit)
        .default(digit[preset]('7'));

      assert(defaulted.ok());
      expect(defaulted.value()).toEqual(
        new Sequence([new Sequence(characters('-')), character('7')])
      );
    });
  });

  describe('shortest', () => {
    it('must parse the first of the shortest texts of the codec', () => {
      const shortest = build
        .choice(build.literal('-'), build.literal('.'))
        .shortest();

      assert(shortest.ok());
      expect(String(shortest.value())).toBe('-');
    });

    it('must report what has no shortest text', () => {
      const shortest = digit.shortest();

      assert(!shortest.ok());
      expect(String(shortest.error())).toBe('a digit');
    });
  });

  describe('preset', () => {
    it('must preset its own text', () => {
      const parsed = digit.default(digit[preset]('5'));

      assert(parsed.ok());
      expect(parsed.value()).toEqual(character('5'));
    });

    it('must preset an item counted from the end as one place with the head it may be', () => {
      const list = build.list(letter, build.literal('&'), digit).many();
      const [, last] = list[entry](Entries.item(-1));
      const presets = last[preset]('5');
      const [ofElement, ofHead] = presets.values();

      expect(presets.size).toBe(2);
      expect(ofElement).toEqual({ text: '5' });
      expect(ofHead).toBe(ofElement);
      expect(list[entry](Entries.item(1))[1][preset]('5').size).toBe(1);
    });
  });

  describe('entry', () => {
    it('must enter a part with the grammar of the part', () => {
      const [move, part] = build
        .sequence(digit, letter)
        [entry](Entries.part(1));

      expect(String(move)).toBe('sequence[1]');
      expect(parse(part, 'a').ok()).toBe(true);
      expect(parse(part, '1').ok()).toBe(false);
    });

    it('must enter the body of a rule by the rule', () => {
      const [move, part] = Exposed.rule(member(), letter)[entry](
        Entries.part(0)
      );

      expect(String(move)).toBe('target');
      expect(parse(part, 'a').ok()).toBe(true);
    });

    it('must refuse an index it has no entry at', () => {
      expect(() => digit[entry](Entries.part(0))).toThrow(
        new RangeError('No entry at 0')
      );
    });
  });

  describe('narrow', () => {
    it('must step into a part with the grammar of the part', () => {
      const sequence = build.sequence(digit, letter);
      const parsed = parse(sequence, '1a');
      const { step, grammar } = sequence[narrow](Entries.part(1));

      assert(parsed.ok());

      const previewed = step(Slots.edit).preview(parsed.value());

      assert(previewed.ok());
      expect(String(previewed.value())).toBe('a');
      expect(parse(grammar, 'b').ok()).toBe(true);
      expect(parse(grammar, '1').ok()).toBe(false);
    });
  });

  describe('insert', () => {
    it('must offer each list it holds with its insertion', () => {
      const codec = build.list(letter, build.literal(','), letter).many();
      const parsed = parse(codec, 'a,b');

      assert(parsed.ok());

      const tree = new Sequence([parsed.value()]);
      const written = new Writer<Insertion.Site>(site =>
        site.insertion.text(site.list, 'c').map(list => ({ ...site, list }))
      ).write(
        codec[insert](
          Focus.of(tree, (node): node is Node => node instanceof Repetition),
          1
        )
      );

      assert(written.ok());
      expect(String(written.value())).toBe('a,c,b');
    });

    it('must refuse to insert into what is not a list', () => {
      const tree = new Sequence([]);

      expect(() =>
        letter[insert](
          Focus.of(tree, (node): node is Node => node === tree),
          0
        )
      ).toThrow(new RangeError('Cannot insert into what is not a list'));
    });
  });

  describe('route', () => {
    it('must find the route to a target once', () => {
      const target = member();
      const codec = build.sequence(digit, Exposed.rule(target, letter));

      expect(codec[route](target)).toBe(codec[route](target));
    });
  });

  describe('gaps', () => {
    it('must find where trees can lack its targets, once', () => {
      const target = member();
      const targets = { [members]: () => [target] };
      const codec = build.choice(digit, Exposed.rule(target, letter));

      expect(codec[gaps](targets)).toEqual(['/choice[0]']);
      expect(codec[gaps](targets)).toBe(codec[gaps](targets));
    });
  });

  describe('characters', () => {
    it('must hold every character a codec can contain', () => {
      expect(
        build
          .sequence(build.literal('ab'), build.character(['0', '9']).many())
          .characters()
      ).toEqual(new CharacterSet(['a', 'b', ['0', '9']]).ranges());
    });

    it('must hold only the characters a restriction keeps', () => {
      expect(
        build.character(['a', 'z']).many().restricted(['a', 'm']).characters()
      ).toEqual(new CharacterSet([['a', 'm']]).ranges());
    });

    it('must hold both cases of a caseless codec', () => {
      expect(build.literal('a').caseless().characters()).toEqual(
        new CharacterSet(['A', 'a']).ranges()
      );
    });
  });

  describe('alphabet', () => {
    it('must hold the characters a codec of one character matches', () => {
      expect(
        build
          .choice(build.character(['a', 'c']), build.literal('x'))
          [alphabet]()
      ).toEqual(new CharacterSet([['a', 'c'], 'x']).ranges());
    });

    it('must refuse a codec that matches other than one character', () => {
      expect(() => build.literal('ab')[alphabet]()).toThrow(
        new RangeError('%s"ab" does not match exactly one character')
      );
    });

    it('must let a codec of one character restrict another', () => {
      const vowels = build.choice(build.literal('a'), build.literal('e'));
      const codec = build.character(['a', 'z']).restricted(vowels);

      expect(parse(codec, 'e').ok()).toBe(true);
      expect(parse(codec, 'b').ok()).toBe(false);
    });
  });

  describe('occurrences', () => {
    it('must find a target wherever it occurs, once', () => {
      const target = member();
      const codec = build.sequence(digit, Exposed.rule(target, letter).many());
      const [found, ...others] = codec[occurrences](target);

      expect(others).toEqual([]);
      expect(found?.name()).toBe('target');
      expect(codec[occurrences](target)).toBe(codec[occurrences](target));
    });

    it('must find a target as the target restricts it', () => {
      const target = member();
      const restricting: Union.Member = {
        ...target,
        restricting: grammar => grammar.restricted('a'),
      };
      const codec = build.sequence(
        digit,
        Exposed.rule(target, build.character(['a', 'z']))
      );
      const [found] = codec[occurrences](restricting);

      expect(found?.parse('a').ok()).toBe(true);
      expect(found?.parse('b').ok()).toBe(false);
    });
  });

  describe('union', () => {
    it('must find the routes to its targets once', () => {
      const target = member();
      const targets = {
        [members]: vi.fn(() => [target]),
        optic: () =>
          Prism.fromPredicate(
            (node: Node): node is Node => node instanceof Sequence,
            () => undefined
          ),
      };
      const codec = build.sequence(digit, Exposed.rule(target, letter));

      codec[union](targets);
      codec[union](targets);

      expect(targets[members]).toHaveBeenCalledOnce();
    });
  });

  describe('write', () => {
    it('must write text parsed by the codec', () => {
      const tree = digit.many().parse('12');

      assert(tree.ok());

      const written = digit[write](
        Focus.of(
          tree.value(),
          (node): node is Node => node instanceof Character
        ),
        () => '7'
      );

      assert(written.ok());
      expect(String(written.value())).toBe('77');
    });

    it('must write the head an item counted from the end is by the grammar of the head', () => {
      const list = build.list(letter, build.literal('&'), digit).many();
      const [, last] = list[entry](Entries.item(-1));
      const rewritten = (input: string, text: string) => {
        const tree = list.parse(input);

        assert(tree.ok());

        const [node] = tree.value().elements().slice(-1);

        return last[write](
          Focus.of(tree.value(), (held): held is Node => held === node),
          () => text
        );
      };

      const head = rewritten('a', 'b');
      const element = rewritten('a&1', '2');

      assert(head.ok());
      assert(element.ok());
      expect([String(head.value()), String(element.value())]).toEqual([
        'b',
        'a&2',
      ]);
      expect(rewritten('a', '2').ok()).toBe(false);
    });
  });

  describe('definition', () => {
    it('must define a repetition by its bounds', () => {
      expect(String(build.character(['0', '9']).many().definition())).toBe(
        '*%x30-39'
      );
    });

    it('must define an optional list as its first element and the separated rest', () => {
      const digits = build.character(['0', '9']);

      expect(
        String(
          build
            .list(digits, build.literal('&'), digits)
            .many()
            .optional()
            .definition()
        )
      ).toBe('[%x30-39 *("&" %x30-39)]');
    });

    it('must define a literal as a quoted string', () => {
      expect(String(build.literal('http').caseless().definition())).toBe(
        '"http"'
      );
    });

    it('must define a literal without letters as a plain quoted string', () => {
      expect(String(build.literal('::').definition())).toBe('"::"');
    });
  });

  describe('definitions', () => {
    it('must define a codec that uses no rule by itself alone', () => {
      expect(
        Array.from(
          build
            .sequence(build.character('#'), build.character(['0', '9']))
            .definitions(),
          String
        )
      ).toEqual(['%x23 %x30-39']);
    });
  });

  describe('caseless', () => {
    it('must match a literal in any case, keeping the case it parsed', () => {
      const codec = build.literal('http').caseless();
      const parsed = parse(codec, 'HtTp');

      assert(parsed.ok());
      expect(print(codec, parsed.value())).toEqual(new Success('HtTp'));
    });

    it('must expect a literal without case', () => {
      const outcome = parse(build.literal('http').caseless(), 'ftp');

      assert(!outcome.ok());
      expect(String(outcome.error())).toBe('Expected "http", got \'f\'');
    });

    it('must define a set of letters by both of its cases', () => {
      expect(String(build.character(['a', 'f']).caseless().definition())).toBe(
        '%x41-46 / %x61-66'
      );
    });

    it('must leave terminals it cannot fold as they are', () => {
      const codec = build.sequence(build.literal('x'), digit).caseless();

      expect(parse(codec, 'X1').ok()).toBe(true);
    });

    it('must keep the alternatives of a choice for flattening', () => {
      const codec = build
        .literal('a')
        .or(build.literal('b'))
        .caseless()
        .or(build.literal('c'));

      expectTypeOf(codec).toEqualTypeOf<
        Codec<Choice<[Literal, Literal, Literal]>>
      >();
      expect(parse(codec, 'B')).toEqual(
        new Success(new Choice(1, new Sequence(characters('B'))))
      );
    });

    it('must keep a codec of one alternative whole', () => {
      expect(parse(build.literal('ab').caseless().or(digit), 'aB').ok()).toBe(
        true
      );
    });
  });

  describe('restricted', () => {
    const letters = build.character(['a', 'z']);

    it('must parse only the characters it keeps', () => {
      const codec = letters.many().restricted(['a', 'm']);

      expect(parse(codec, 'am').ok()).toBe(true);

      const outcome = parse(codec, 'az');

      assert(!outcome.ok());
      expect(outcome.error().offset()).toBe(1);
      expect(String(outcome.error())).toBe(
        "Expected %x61-6D or end of input, got 'z'"
      );
    });

    it('must expect nothing where it keeps none of the characters', () => {
      const outcome = parse(letters.restricted('0'), 'a');

      assert(!outcome.ok());
      expect(String(outcome.error())).toBe("Expected nothing, got 'a'");
    });

    it('must print only the characters it keeps', () => {
      const codec = letters.restricted(['a', 'm']);

      expect(print(codec, character('a'))).toEqual(new Success('a'));
      expect(print(codec, character('z')).ok()).toBe(false);
      expect(codec.is(character('z'))).toBe(false);
    });

    it('must keep the characters of each set it is given', () => {
      const codec = letters.restricted('a', 0x7a);

      expect(parse(codec, 'z').ok()).toBe(true);
      expect(parse(codec, 'b').ok()).toBe(false);
    });

    it('must keep the alternatives of a choice for flattening', () => {
      const codec = build
        .literal('a')
        .or(build.literal('b'))
        .restricted(['a', 'z'])
        .or(build.literal('c'));

      expectTypeOf(codec).toEqualTypeOf<
        Codec<Choice<[Literal, Literal, Literal]>>
      >();
      expect(parse(codec, 'c')).toEqual(
        new Success(new Choice(2, new Sequence(characters('c'))))
      );
    });

    it('must parse the alternatives it keeps into the choices they were', () => {
      expect(parse(digit.or(letter).restricted(['a', 'z']), 'q')).toEqual(
        new Success(new Choice(1, character('q')))
      );
    });
  });

  describe('label', () => {
    it('must replace what was expected when nothing was consumed', () => {
      const outcome = parse(digit.or(letter).label('an alphanumeric'), '!');

      assert(!outcome.ok());
      expect(String(outcome.error())).toBe("Expected an alphanumeric, got '!'");
    });

    it('must keep what was expected further in once something was consumed', () => {
      const outcome = parse(
        build.sequence(digit, letter).label('a pair'),
        '1!'
      );

      assert(!outcome.ok());
      expect(String(outcome.error())).toBe("Expected a letter, got '!'");
    });

    it('must let the outer of two labels starting at the same point win', () => {
      const outcome = parse(digit.label('a number').label('a numeral'), '!');

      assert(!outcome.ok());
      expect(String(outcome.error())).toBe("Expected a numeral, got '!'");
    });

    it('must let an inner label win where it starts after the outer one', () => {
      const outcome = parse(
        build.sequence(digit, letter.label('a suffix')).label('a pair'),
        '1!'
      );

      assert(!outcome.ok());
      expect(String(outcome.error())).toBe("Expected a suffix, got '!'");
    });

    it('must parse and print through its element', () => {
      const codec = digit.label('a number');

      expect(parse(codec, '1')).toEqual(new Success(character('1')));
      expect(print(codec, character('1'))).toEqual(new Success('1'));
    });
  });

  describe('optional', () => {
    const codec = digit.optional();

    it('must parse the value when the rule matches', () => {
      expect(parse(codec, '1')).toEqual(
        new Success(new Option(character('1')))
      );
    });

    it('must parse an absent value when the rule does not match', () => {
      expect(parse(codec, '')).toEqual(new Success(new Option<Character>()));
    });

    it('must backtrack to an absent value when the rest does not match', () => {
      expect(parse(build.sequence(codec, digit), '1')).toEqual(
        new Success(new Sequence([new Option<Character>(), character('1')]))
      );
    });

    it('must prefer a present value when both parse the whole input', () => {
      expect(parse(build.sequence(codec, codec), '1')).toEqual(
        new Success(
          new Sequence([new Option(character('1')), new Option<Character>()])
        )
      );
    });

    it('must print the value when present', () => {
      expect(print(codec, new Option(character('1')))).toEqual(
        new Success('1')
      );
    });
  });

  describe('repeat', () => {
    it('must reject bounds that contain no count when built', () => {
      expect(() =>
        digit.repeat(
          Range.open(NonNegativeInteger.of(1), NonNegativeInteger.of(2))
        )
      ).toThrow(RangeError);
    });

    it('must succeed with exactly the minimum when it equals the maximum', () => {
      expect(
        parse(
          digit.repeat(
            Range.closed(NonNegativeInteger.of(2), NonNegativeInteger.of(2))
          ),
          '12'
        )
      ).toEqual(new Success(new Repetition(characters('12'))));
    });

    it('must stop on a zero-width match without collecting it', () => {
      expect(parse(digit.optional().many(), '')).toEqual(
        new Success(new Repetition([]))
      );
    });

    it('must stop at the maximum', () => {
      expect(
        parse(
          build.sequence(
            digit.repeat(
              Range.closed(NonNegativeInteger.of(1), NonNegativeInteger.of(2))
            ),
            digit
          ),
          '123'
        )
      ).toEqual(
        new Success(
          new Sequence([new Repetition(characters('12')), character('3')])
        )
      );
    });

    it('must not match beyond the maximum', () => {
      const outcome = parse(
        digit.repeat(
          Range.closed(NonNegativeInteger.of(1), NonNegativeInteger.of(2))
        ),
        '123'
      );

      assert(!outcome.ok());
      expect(String(outcome.error())).toBe("Expected end of input, got '3'");
      expect(outcome.error().offset()).toBe(2);
    });

    it('must backtrack to fewer matches when the rest does not match', () => {
      expect(
        parse(
          build.sequence(build.sequence(digit, letter).many(), digit, letter),
          '1a2a3a'
        )
      ).toEqual(
        new Success(
          new Sequence([
            new Repetition([
              new Sequence([character('1'), character('a')]),
              new Sequence([character('2'), character('a')]),
            ]),
            character('3'),
            character('a'),
          ])
        )
      );
    });

    it('must prefer more matches when both parse the whole input', () => {
      expect(parse(build.sequence(digit.many(), digit.many()), '12')).toEqual(
        new Success(
          new Sequence([new Repetition(characters('12')), new Repetition([])])
        )
      );
    });

    it('must fail when fewer than the minimum match', () => {
      const outcome = parse(
        digit.repeat(Range.atLeast(NonNegativeInteger.of(2))),
        '1a'
      );

      assert(!outcome.ok());
      expect(String(outcome.error())).toBe("Expected a digit, got 'a'");
    });

    it('must collect zero-width matches up to the minimum', () => {
      expect(
        parse(
          digit.optional().repeat(Range.atLeast(NonNegativeInteger.of(2))),
          ''
        )
      ).toEqual(
        new Success(
          new Repetition([new Option<Character>(), new Option<Character>()])
        )
      );
    });

    it('must reject printing a count outside its bounds', () => {
      expect(
        digit
          .repeat(
            Range.closed(NonNegativeInteger.of(1), NonNegativeInteger.of(3))
          )
          .print(new Repetition(characters('1234')))
      ).toEqual(
        new Failure(new Misprint([], 'Expected a count in [1..3], got 4'))
      );
    });
  });

  describe('times', () => {
    const pair = digit.times(2);

    it('must collect exactly the given number of matches', () => {
      expect(parse(pair, '12')).toEqual(
        new Success(new Repetition(characters('12')))
      );
    });

    it('must fail on fewer matches', () => {
      expect(parse(pair, '1').ok()).toBe(false);
    });

    it('must fail on more matches', () => {
      expect(parse(pair, '123').ok()).toBe(false);
    });
  });

  describe('many', () => {
    it('must succeed with an empty repetition when there are no matches', () => {
      expect(parse(digit.many(), '')).toEqual(new Success(new Repetition([])));
    });

    it('must collect every consecutive match', () => {
      expect(parse(digit.many(), '123')).toEqual(
        new Success(new Repetition(characters('123')))
      );
    });

    it('must be stack-safe on long input', () => {
      const input = '1'.repeat(100_000);

      expect(parse(digit.many(), input).ok()).toBe(true);
    });
  });

  describe('list of like elements', () => {
    const list = () => build.list(digit, build.literal('&'), digit).many();

    it('must collect the elements and the separators between them', () => {
      expect(parse(list(), '1&2&3')).toEqual(
        new Success(
          new Repetition(characters('123'), [
            new Sequence(characters('&')),
            new Sequence(characters('&')),
          ])
        )
      );
    });

    it('must refuse an empty list unless it is optional', () => {
      expect(parse(list(), '').ok()).toBe(false);
      expect(parse(list().optional(), '')).toEqual(new Success(new Option()));
    });

    it('must refuse a separator without an element after it', () => {
      expect(parse(list(), '1&').ok()).toBe(false);
      expect(parse(list(), '&1').ok()).toBe(false);
    });

    it('must print the elements with the separators between them', () => {
      const printed = print(
        list(),
        new Repetition(characters('12'), [new Sequence(characters('&'))])
      );

      assert(printed.ok());
      expect(printed.value()).toBe('1&2');
    });

    it('must refuse to print a list without a separator between each element', () => {
      const printed = print(list(), new Repetition(characters('12'), []));

      assert(!printed.ok());
      expect(printed.error().message()).toBe('Expected 1 separators, got 0');
    });

    it('must refuse to print a list with a count out of its bounds', () => {
      const printed = print(
        build.list(digit, build.literal('&'), digit).oneOrMore(),
        new Repetition(characters('1'), [])
      );

      assert(!printed.ok());
      expect(printed.error().message()).toBe(
        'Expected a count in [2..+∞), got 1'
      );
    });

    it('must default to as few elements as its bounds allow', () => {
      const defaulted = build
        .list(build.literal('a'), build.literal('&'), build.literal('a'))
        .repeat(
          Range.closed(NonNegativeInteger.of(1), NonNegativeInteger.of(2))
        )
        .default();

      assert(defaulted.ok());
      expect(String(defaulted.value())).toBe('a&a');
    });

    it('must hold exactly the number of elements its bounds allow', () => {
      const pairs = build
        .list(digit, build.literal('&'), digit)
        .repeat(Range.singleton(NonNegativeInteger.of(1)));

      expect(parse(pairs, '1&2').ok()).toBe(true);
      expect(parse(pairs, '1').ok()).toBe(false);
      expect(parse(pairs, '1&2&3').ok()).toBe(false);
    });

    it('must refuse bounds that allow no group', () => {
      const none = Range.lessThan(NonNegativeInteger.of(0));

      expect(() =>
        build.list(digit, build.literal('&'), digit).repeat(none)
      ).toThrow(new RangeError(`Invalid list bounds: ${String(none)}`));
    });

    it('must widen its elements and separators to both cases', () => {
      const caseless = build
        .list(build.literal('a'), build.literal('x'), build.literal('a'))
        .many()
        .caseless();

      expect(parse(caseless, 'aXA').ok()).toBe(true);
    });
  });

  describe('list with a head', () => {
    const list = () => build.list(letter, build.literal('&'), digit).many();

    it('must collect the head with the elements after it', () => {
      expect(parse(list(), 'a&1&2')).toEqual(
        new Success(
          new Repetition(characters('a12'), [
            new Sequence(characters('&')),
            new Sequence(characters('&')),
          ])
        )
      );
    });

    it('must refuse an element in place of the head', () => {
      expect(parse(list(), '1&2').ok()).toBe(false);
    });

    it('must refuse the head in place of an element', () => {
      expect(parse(list(), 'a&b').ok()).toBe(false);
    });

    it('must print the head and the elements after it', () => {
      const printed = print(
        list(),
        new Repetition(characters('a1'), [new Sequence(characters('&'))])
      );

      assert(printed.ok());
      expect(printed.value()).toBe('a&1');
    });

    it('must define the list as its head and separated rest', () => {
      expect(String(list().definition())).toBe('<a letter> *("&" <a digit>)');
    });

    it('must widen its head to both cases', () => {
      expect(
        parse(
          build
            .list(build.literal('a'), build.literal('&'), digit)
            .many()
            .caseless(),
          'A&1'
        ).ok()
      ).toBe(true);
    });
  });

  describe('list led by its separator', () => {
    const list = () => build.list(build.literal('/'), digit).many();

    it('must collect the elements and the separators before them', () => {
      expect(parse(list(), '/1/2')).toEqual(
        new Success(
          new Repetition(characters('12'), [
            new Sequence(characters('/')),
            new Sequence(characters('/')),
          ])
        )
      );
    });

    it('must succeed with an empty list when there are no matches', () => {
      expect(parse(list(), '')).toEqual(new Success(new Repetition([], [])));
    });

    it('must refuse an element without a separator before it', () => {
      expect(parse(list(), '1/2').ok()).toBe(false);
      expect(parse(list(), '/1/').ok()).toBe(false);
    });

    it('must print the elements with the separators before them', () => {
      const printed = print(
        list(),
        new Repetition(characters('12'), [
          new Sequence(characters('/')),
          new Sequence(characters('/')),
        ])
      );

      assert(printed.ok());
      expect(printed.value()).toBe('/1/2');
    });

    it('must refuse to print a list without a separator before each element', () => {
      const printed = print(
        list(),
        new Repetition(characters('12'), [new Sequence(characters('/'))])
      );

      assert(!printed.ok());
      expect(printed.error().message()).toBe('Expected 2 separators, got 1');
    });

    it('must define the list as a repetition of the separator and the element', () => {
      expect(String(list().definition())).toBe('*("/" <a digit>)');
    });

    it('must widen its elements and separators to both cases', () => {
      expect(
        parse(
          build.list(build.literal('x'), build.literal('a')).many().caseless(),
          'XaxA'
        ).ok()
      ).toBe(true);
    });

    it('must hold at least the elements its bounds require', () => {
      const some = build.list(build.literal('/'), digit).oneOrMore();

      expect(parse(some, '').ok()).toBe(false);
      expect(parse(some, '/1').ok()).toBe(true);
    });

    it('must have its element as head and its separator', () => {
      expect(String(list().head().definition())).toBe('<a digit>');
      expect(
        list()
          .separators()
          .map(part => String(part.definition()))
      ).toEqual(['"/"']);
    });
  });

  describe('list', () => {
    it('must repeat a separator and an element after its head', () => {
      const list = build.list(letter, build.literal('&'), digit).many();

      expect(parse(list, 'a&1&2')).toEqual(
        new Success(
          new Repetition(characters('a12'), [
            new Sequence(characters('&')),
            new Sequence(characters('&')),
          ])
        )
      );
      expect(parse(list, 'a')).toEqual(
        new Success(new Repetition(characters('a'), []))
      );
      expect(parse(list, '').ok()).toBe(false);
    });

    it('must count the separated elements after its head', () => {
      const list = build.list(letter, build.literal('&'), digit);

      expect(parse(list.oneOrMore(), 'a').ok()).toBe(false);
      expect(parse(list.oneOrMore(), 'a&1').ok()).toBe(true);
      expect(
        parse(
          list.repeat(
            Range.closed(NonNegativeInteger.of(1), NonNegativeInteger.of(2))
          ),
          'a&1&2&3'
        ).ok()
      ).toBe(false);
    });

    it('must lead each element with its separator without a head', () => {
      const list = build.list(build.literal('/'), digit);

      expect(parse(list.many(), '/1/2')).toEqual(
        new Success(
          new Repetition(characters('12'), [
            new Sequence(characters('/')),
            new Sequence(characters('/')),
          ])
        )
      );
      expect(parse(list.many(), '')).toEqual(
        new Success(new Repetition([], []))
      );
      expect(parse(list.oneOrMore(), '').ok()).toBe(false);
    });

    it('must define a list in the order of its text', () => {
      expect(
        String(
          build.list(letter, build.literal('&'), digit).many().definition()
        )
      ).toBe('<a letter> *("&" <a digit>)');
      expect(
        String(build.list(build.literal('/'), digit).many().definition())
      ).toBe('*("/" <a digit>)');
    });

    it('must have its head, its separator and its element', () => {
      const list = build.list(letter, build.literal('&'), digit).many();

      expect(String(list.head().definition())).toBe('<a letter>');
      expect(String(list.element().definition())).toBe('<a digit>');
      expect(list.separators().map(part => String(part.definition()))).toEqual([
        '"&"',
      ]);
    });
  });

  describe('list of an optional list', () => {
    it('must hold the list or no elements at all', () => {
      const list = build
        .list(digit, build.literal('&'), digit)
        .many()
        .optional()
        .list();

      expect(parse(list, '')).toEqual(new Success(new Repetition([], [])));
      expect(parse(list, '1&2')).toEqual(
        new Success(
          new Repetition(characters('12'), [new Sequence(characters('&'))])
        )
      );
    });
  });

  describe('oneOrMore', () => {
    it('must fail when there are no matches', () => {
      expect(parse(digit.oneOrMore(), '').ok()).toBe(false);
    });

    it('must collect one or more matches', () => {
      expect(parse(digit.oneOrMore(), '123')).toEqual(
        new Success(new Repetition(characters('123')))
      );
    });
  });
});
