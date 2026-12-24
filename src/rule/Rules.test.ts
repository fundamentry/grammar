import { assert, describe, expect, expectTypeOf, it, vi } from 'vitest';

import {
  Absent,
  type Option,
  Present,
  type Result,
  Success,
} from '@fundamentry/coproduct';
import { UnicodeScalarValue } from '@fundamentry/scalar';

import {
  alphabet,
  CharacterSet,
  type Codec,
  insert,
  type Insertion,
  members,
  Misfit,
  preset,
  Slots,
  write,
} from '#project/codec';
import { Character, Focus, type Node, type Nonterminal } from '#project/tree';

import { Rule } from './Rule.js';
import { Rules } from './Rules.js';
import { enclose, Selection } from './Selection.js';

const DIGIT = new Rule('DIGIT', codec => codec.character(['0', '9']));
const ALPHA = new Rule('ALPHA', codec => codec.character(['a', 'z']));

const WORD = new Rule('word', codec => codec.choice(DIGIT, ALPHA).many());

const parsed = (input: string) => {
  const result = WORD.parse(input);

  assert(result.ok());

  return result.value();
};

const removed = <T>(result: Result<T, unknown>) => {
  assert(result.ok());

  return result.value();
};

describe('Rules', () => {
  describe('is', () => {
    it('must hold for the nodes of any of its rules', () => {
      const seven = new Character(UnicodeScalarValue.of('7'));

      expect(new Rules([DIGIT], 'DIGIT').is(DIGIT.node(seven))).toBe(true);
      expect(new Rules([DIGIT], 'DIGIT').is(ALPHA.node(seven))).toBe(false);
    });
  });

  describe('optic', () => {
    it('must match the nodes of any of its rules', () => {
      const seven = new Character(UnicodeScalarValue.of('7'));
      const digit = DIGIT.node(seven);
      const optic = new Rules([DIGIT], 'DIGIT').optic();

      expect(optic.preview(digit).ok()).toBe(true);
      expect(optic.preview(ALPHA.node(seven)).ok()).toBe(false);
    });
  });

  describe('members', () => {
    it('must list the rules of its unions among its own', () => {
      expect(
        new Rules([new Rules([DIGIT], 'DIGIT'), ALPHA], 'DIGIT / ALPHA')[
          members
        ]()
      ).toEqual([DIGIT, ALPHA]);
    });
  });

  describe('preset', () => {
    it('must preset the text of each of its rules', () => {
      const presets = new Rules([DIGIT, ALPHA], 'DIGIT / ALPHA')[preset]('7');

      expect(String(removed(DIGIT.default(presets)))).toBe('7');
      expect(ALPHA.default(presets).ok()).toBe(false);
    });
  });

  describe('in', () => {
    it('must select the outermost nodes of any of its rules', () => {
      expect(new Rules([DIGIT], 'DIGIT').in(parsed('a1b2'))).toBeInstanceOf(
        Selection
      );
      expect(
        new Rules([DIGIT], 'DIGIT')
          .in(parsed('a1b2'))
          .map(String)
          .values()
          .toArray()
      ).toEqual(['1', '2']);
    });

    it('must edit the text of each node with its own rule', () => {
      const edited = new Rules([DIGIT, ALPHA], 'DIGIT / ALPHA')
        .in(parsed('a1'))
        .edit(text => (/\d/u.test(text) ? '9' : 'z'));

      assert(edited.ok());
      expect(String(edited.value())).toBe('z9');
    });
  });

  describe('path', () => {
    it('must select the outermost nodes of any of its rules in any tree it is put in', () => {
      const digits = new Rules([DIGIT], 'DIGIT').path();

      expect(digits.in(parsed('a1b2')).map(String).values().toArray()).toEqual([
        '1',
        '2',
      ]);
      expect(digits.in(parsed('3c')).map(String).values().toArray()).toEqual([
        '3',
      ]);
    });

    it('must be a path to the nodes of its rules', () => {
      expectTypeOf(
        new Rules([DIGIT, ALPHA], 'DIGIT / ALPHA').path()
      ).toEqualTypeOf<
        Selection.Path<Rule.Value<typeof DIGIT> | Rule.Value<typeof ALPHA>>
      >();
    });
  });

  describe('restricted', () => {
    it('must parse only the characters it keeps', () => {
      const restricted = Rule.any(ALPHA, DIGIT).restricted(['a', 'm'], '7');

      expect(restricted.parse('b').ok()).toBe(true);
      expect(restricted.parse('7').ok()).toBe(true);
      expect(restricted.parse('z').ok()).toBe(false);
      expect(restricted.parse('8').ok()).toBe(false);
    });

    it('must restrict the rules of its unions', () => {
      const restricted = Rule.any(Rule.any(ALPHA), DIGIT).restricted('7');

      expect(restricted.parse('a').ok()).toBe(false);
      expect(restricted.parse('7').ok()).toBe(true);
    });

    it('must keep its name and the nodes of its rules', () => {
      const restricted = Rule.any(DIGIT).as('digit').restricted('7');
      const seven = restricted.parse('7');

      assert(seven.ok());
      expect(restricted.name()).toBe('digit');
      expect(DIGIT.is(seven.value())).toBe(true);
    });

    it('must edit each node only within the characters it keeps', () => {
      const selection = Rule.any(DIGIT, ALPHA)
        .restricted(['0', '9'], ['a', 'm'])
        .in(parsed('a1'));

      expect(
        selection.edit(text => (/\d/u.test(text) ? '9' : 'b')).map(String)
      ).toEqual(new Success('b9'));
      expect(selection.edit(text => (/\d/u.test(text) ? '9' : 'z')).ok()).toBe(
        false
      );
    });

    it('must reach places within the characters it keeps', () => {
      const PAIR = new Rule('pair', codec => codec.sequence(ALPHA, DIGIT));
      const pair = PAIR.parse('a1');

      assert(pair.ok());

      const letter = Rule.any(PAIR)
        .as('pair')
        .restricted(['0', '9'], ['a', 'm'])
        .in(pair.value())
        .to(ALPHA);

      expect(letter.set('b').map(String)).toEqual(new Success('b1'));
      expect(letter.set('z').ok()).toBe(false);
    });

    it('must keep the nodes it selects within the characters it keeps', () => {
      const LABEL = new Rule('label', codec =>
        codec.sequence(WORD, codec.literal(':'), WORD)
      );
      const label = LABEL.parse('a1:b2');

      assert(label.ok());

      const characters = LABEL.restricted(['0', '9'], ['a', 'm'], ':')
        .in(label.value())
        .within(Rule.any(DIGIT, ALPHA));

      expect(
        characters.edit(text => (/\d/u.test(text) ? '9' : 'c')).map(String)
      ).toEqual(new Success('c9:c9'));
      expect(characters.set('z').ok()).toBe(false);
    });

    it('must be reached within the characters it keeps', () => {
      const PAIR = new Rule('pair', codec => codec.sequence(ALPHA, DIGIT));
      const pair = PAIR.parse('a1');

      assert(pair.ok());

      const letter = PAIR.in(pair.value()).to(
        Rule.any(ALPHA).restricted(['a', 'm'])
      );

      expect(letter.set('b').map(String)).toEqual(new Success('b1'));
      expect(letter.set('z').ok()).toBe(false);
    });
  });

  describe('characters', () => {
    it('must join the characters of its rules', () => {
      expect(Rule.any(WORD, DIGIT).characters()).toEqual(
        new CharacterSet([
          ['0', '9'],
          ['a', 'z'],
        ]).ranges()
      );
    });

    it('must hold only the characters a restriction keeps', () => {
      expect(Rule.any(WORD).restricted(['0', 'c']).characters()).toEqual(
        new CharacterSet([
          ['0', '9'],
          ['a', 'c'],
        ]).ranges()
      );
    });
  });

  describe('alphabet', () => {
    it('must join the characters of its rules', () => {
      expect(Rule.any(DIGIT, ALPHA)[alphabet]()).toEqual(
        DIGIT[alphabet]().union(ALPHA[alphabet]())
      );
    });

    it('must let its rules restrict another', () => {
      const restricted = WORD.restricted(
        Rule.any(DIGIT, ALPHA).restricted(['0', 'm'])
      );

      expect(restricted.parse('a1').ok()).toBe(true);
      expect(restricted.parse('z').ok()).toBe(false);
    });
  });

  describe('enclose', () => {
    it('must take each rule as the grammar has it where it occurs', () => {
      const enclosed = Rule.any(DIGIT, ALPHA)[enclose](DIGIT.restricted('7'));
      const node = (rule: typeof DIGIT | typeof ALPHA, text: string) =>
        rule.node(new Character(UnicodeScalarValue.of(text)));

      expect(enclosed.optic(Slots.edit).preview(node(DIGIT, '7')).ok()).toBe(
        true
      );
      expect(enclosed.optic(Slots.edit).preview(node(DIGIT, '8')).ok()).toBe(
        false
      );
      expect(enclosed.optic(Slots.edit).preview(node(ALPHA, 'z')).ok()).toBe(
        true
      );
    });
  });

  describe('name', () => {
    it('must return the name it was made with', () => {
      expect(new Rules([DIGIT], 'digit').name()).toBe('digit');
    });
  });

  describe('as', () => {
    it('must name the rules', () => {
      expect(Rule.any(DIGIT, ALPHA).as('character').name()).toBe('character');
    });

    it('must keep the rules it names', () => {
      expect(
        Rule.any(DIGIT, ALPHA)
          .as('character')
          .in(parsed('a1'))
          .map(String)
          .values()
          .toArray()
      ).toEqual(['a', '1']);
    });

    it('must keep the name of the rules it names', () => {
      const rules = Rule.any(DIGIT);

      rules.as('digit');

      expect(rules.name()).toBe('DIGIT');
    });

    it('must type the name as written', () => {
      expectTypeOf(Rule.any(DIGIT).as('digit').name()).toEqualTypeOf<'digit'>();
    });

    it('must fit wherever the unnamed rules fit', () => {
      expectTypeOf(Rule.any(DIGIT).as('digit')).toExtend<
        Rules<readonly [typeof DIGIT]>
      >();
    });
  });

  describe('parse', () => {
    it('must parse the whole text with the first of its rules that can', () => {
      const digit = Rule.any(ALPHA, DIGIT, WORD).parse('7');

      assert(digit.ok());
      expect(DIGIT.is(digit.value())).toBe(true);
    });

    it('must parse with the rules of its unions', () => {
      const letter = Rule.any(Rule.any(ALPHA), DIGIT).parse('a');

      assert(letter.ok());
      expect(ALPHA.is(letter.value())).toBe(true);
    });

    it('must parse as the rule it names', () => {
      expect(Rule.any(DIGIT).as('digit').parse('7')).toEqual(DIGIT.parse('7'));
      expect(Rule.any(DIGIT).as('digit').parse('a')).toEqual(DIGIT.parse('a'));
    });

    it('must report the mismatch that reached furthest', () => {
      const rejected = Rule.any(DIGIT, WORD).parse('a1!');

      assert(!rejected.ok());
      expect(rejected.error().offset()).toBe(2);
    });

    it.each([
      ['a character none of them starts with', '!'],
      ['ill-formed text', '7\uD800'],
    ])('must reject %s as a choice of its rules would', (_, input) => {
      expect(Rule.any(DIGIT, ALPHA).parse(input)).toEqual(
        DIGIT.or(ALPHA).parse(input)
      );
    });

    it('must type the node as one of its rules', () => {
      expectTypeOf(Rule.any(DIGIT, ALPHA).parse('7')).toEqualTypeOf<
        Codec.Parsed<
          Nonterminal<'DIGIT', Character> | Nonterminal<'ALPHA', Character>
        >
      >();
    });
  });

  describe('insert', () => {
    it('must leave the nodes of its rules as they are, holding no list', () => {
      const update = vi.fn((site: Insertion.Site) => site);
      const tree = parsed('a1');

      Rule.any(DIGIT, ALPHA)
        [insert](
          Focus.of(tree, (node): node is Node => node !== tree),
          0,
          Slots.fill
        )
        .modify(update);

      expect(update).not.toHaveBeenCalled();
    });
  });

  describe('write', () => {
    const place = <T extends Node>(rules: Rule.Any, tree: T) =>
      Focus.of(tree, (node): node is Node => rules.is(node));

    const letters = (text: string) => (/\d/u.test(text) ? text : 'z');

    it('must parse the text of each node with its own rule', () => {
      const written = Rule.any(DIGIT, ALPHA)[write](
        place(Rule.any(DIGIT, ALPHA), parsed('a1')),
        letters
      );

      assert(written.ok());
      expect(String(written.value())).toBe('z1');
    });

    it('must parse the text of a node with a rule of a union of unions', () => {
      const written = Rule.any(Rule.any(ALPHA), DIGIT)[write](
        place(Rule.any(ALPHA), parsed('a1')),
        letters
      );

      assert(written.ok());
      expect(String(written.value())).toBe('z1');
    });

    it('must report text none of its rules accepts', () => {
      const written = Rule.any(DIGIT, ALPHA)[write](
        place(Rule.any(DIGIT, ALPHA), parsed('a1')),
        () => '!'
      );

      assert(!written.ok());
      expect(String(written.error())).toBe("Expected DIGIT or ALPHA, got '!'");
    });

    it('must refuse text only another of its rules accepts as a misfit', () => {
      const written = Rule.any(DIGIT, ALPHA)[write](
        place(Rule.any(DIGIT, ALPHA), parsed('a1')),
        () => 'b'
      );

      assert(!written.ok());
      expect(written.error()).toEqual(new Misfit('ALPHA', 'b'));
    });

    it('must leave a node of none of its rules as it is', () => {
      const tree = parsed('a1');

      const written = Rule.any(DIGIT)[write](
        place(Rule.any(ALPHA), tree),
        letters
      );

      assert(written.ok());
      expect(written.value()).toEqual(tree);
    });
  });
});

describe('Rule.any', () => {
  it.each([
    ['one rule', Rule.any(DIGIT), 'DIGIT'],
    ['several rules', Rule.any(DIGIT, ALPHA), 'DIGIT / ALPHA'],
    [
      'a union of unions',
      Rule.any(Rule.any(DIGIT, ALPHA), DIGIT),
      'DIGIT / ALPHA / DIGIT',
    ],
  ])('must name %s after its rules', (_, rules, expected) => {
    expect(rules.name()).toBe(expected);
  });

  it('must take at least one rule', () => {
    expectTypeOf<Parameters<typeof Rule.any>>().not.toExtend<[]>();
  });

  it('must select the nodes of any of the rules in document order', () => {
    expect(
      Rule.any(DIGIT, ALPHA).in(parsed('a1b')).map(String).values().toArray()
    ).toEqual(['a', '1', 'b']);
  });

  it('must find the first node of any of the rules', () => {
    expect(Rule.any(DIGIT, ALPHA).in(parsed('1a')).find().map(String)).toEqual(
      new Present('1')
    );
  });

  it('must find nothing where none of the rules occur', () => {
    expect(Rule.any(DIGIT).in(parsed('ab')).find()).toEqual(new Absent());
  });

  it('must select the nodes of a union of unions', () => {
    expect(
      Rule.any(Rule.any(DIGIT), ALPHA)
        .in(parsed('a1'))
        .map(String)
        .values()
        .toArray()
    ).toEqual(['a', '1']);
  });

  it('must remove the nodes of any of the rules', () => {
    expect(String(removed(Rule.any(DIGIT).in(parsed('a1b2')).remove()))).toBe(
      'ab'
    );
  });

  it('must type the selection as the union of the nodes of the rules', () => {
    expectTypeOf(Rule.any(DIGIT, ALPHA).in(parsed('a')).find()).toEqualTypeOf<
      Option<Nonterminal<'DIGIT', Character> | Nonterminal<'ALPHA', Character>>
    >();
  });

  it('must fit wherever any rule fits', () => {
    expectTypeOf(Rule.any(DIGIT, ALPHA)).toExtend<Rule.Any>();
  });
});
