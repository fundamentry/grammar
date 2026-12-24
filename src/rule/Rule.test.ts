import { assert, describe, expect, expectTypeOf, it } from 'vitest';

import { type Option as Maybe, Success } from '@fundamentry/coproduct';
import { UnicodeScalarValue } from '@fundamentry/scalar';

import { CharacterSet, type Codec, members } from '#project/codec';
import {
  Choice,
  Character,
  type Nonterminal,
  type Option,
  Repetition,
  Sequence,
  type Literal,
  type Node,
} from '#project/tree';

import { Rule } from './Rule.js';
import { type Selection } from './Selection.js';

const character = (char: string) => new Character(UnicodeScalarValue.of(char));

const literal = (value: string) => new Sequence(Array.from(value, character));

const DIGIT = new Rule('DIGIT', codec => codec.character(['0', '9']));

const NUMBER = new Rule('number', codec =>
  DIGIT.oneOrMore().or(codec.literal('-'))
);

type List = Nonterminal<
  'list',
  Choice<
    [
      Sequence<readonly [List, Literal, Rule.Value<typeof DIGIT>]>,
      Rule.Value<typeof DIGIT>,
    ]
  >
>;

const LIST: Rule.Of<List> = new Rule('list', codec =>
  codec.choice(codec.sequence(LIST, codec.literal(','), DIGIT), DIGIT)
);

const seven = new Character(UnicodeScalarValue.of('7'));

describe('Rule', () => {
  describe('name', () => {
    it('must return the name it was made with', () => {
      expect(DIGIT.name()).toBe('DIGIT');
    });
  });

  describe('as', () => {
    it('must name the rule otherwise', () => {
      expect(DIGIT.as('digit').name()).toBe('digit');
    });

    it('must select the nodes of the rule', () => {
      const parsed = LIST.parse('1,2');

      assert(parsed.ok());

      expect(
        DIGIT.as('digit').in(parsed.value()).map(String).values().toArray()
      ).toEqual(['1', '2']);
    });

    it('must keep the name of the rule', () => {
      DIGIT.as('digit');

      expect(DIGIT.name()).toBe('DIGIT');
    });

    it('must type the name as written', () => {
      expectTypeOf(DIGIT.as('digit').name()).toEqualTypeOf<'digit'>();
    });
  });

  describe('parse', () => {
    it('must parse into a nonterminal of the rule', () => {
      const parsed = DIGIT.parse('7');

      assert(parsed.ok());
      expect(parsed.value()).toEqual(DIGIT.node(seven));
    });

    it('must parse a rule that refers to itself', () => {
      const parsed = LIST.parse('1,2,3');

      assert(parsed.ok());
      expect(String(parsed.value())).toBe('1,2,3');
    });
  });

  describe('print', () => {
    it('must print a node of the rule', () => {
      const printed = DIGIT.print(DIGIT.node(seven));

      assert(printed.ok());
      expect(printed.value()).toBe('7');
    });

    it('must refuse a node whose elements the rule does not produce', () => {
      expect(DIGIT.print(DIGIT.node(character('x'))).ok()).toBe(false);
    });

    it('must refuse a node of another rule of the same name', () => {
      const other = new Rule('DIGIT', codec => codec.character(['0', '9']));
      const printed = DIGIT.print(other.node(seven));

      assert(!printed.ok());
      expect(String(printed.error())).toBe("at /DIGIT: '7' is not DIGIT");
    });
  });

  describe('definitions', () => {
    it('must define every rule it reaches by name', () => {
      expect(Array.from(NUMBER.definitions(), String)).toEqual([
        'number = 1*DIGIT / "-"',
        'DIGIT = %x30-39',
      ]);
    });

    it('must reject two different rules of the same name', () => {
      const other = new Rule('DIGIT', codec => codec.character('x'));
      const BOTH = new Rule('both', codec => codec.sequence(DIGIT, other));

      expect(() => Array.from(BOTH.definitions())).toThrow(
        "Two different rules are named 'DIGIT'"
      );
    });
  });

  describe('characters', () => {
    it('must hold every character the rule and the rules it refers to can contain', () => {
      expect(LIST.characters()).toEqual(
        new CharacterSet([',', ['0', '9']]).ranges()
      );
    });
  });

  describe('caseless', () => {
    it('must leave the rules it refers to as they are', () => {
      const X = new Rule('x', codec => codec.literal('x'));
      const BOTH = new Rule('both', codec =>
        codec.sequence(codec.literal('a'), X).caseless()
      );

      expect(BOTH.parse('Ax').ok()).toBe(true);
      expect(BOTH.parse('AX').ok()).toBe(false);
    });
  });

  describe('restricted', () => {
    const ALPHA = new Rule('ALPHA', codec => codec.character(['a', 'z']));
    const UCS = new Rule('UCS', codec => codec.character([0xa0, 0xd7ff]));
    const WORD = new Rule('word', codec =>
      codec.choice(ALPHA, UCS).oneOrMore()
    );

    it('must parse nodes of the rules it restricts', () => {
      const parsed = WORD.restricted([0x01, 0x7f]).parse('ab');

      assert(parsed.ok());
      expect(WORD.is(parsed.value())).toBe(true);
      expect(WORD.print(parsed.value())).toEqual(new Success('ab'));
    });

    it('must reject the characters it does not keep', () => {
      expect(WORD.parse('aé').ok()).toBe(true);
      expect(WORD.restricted([0x01, 0x7f]).parse('aé').ok()).toBe(false);
    });

    it('must expect only the rules that still match something', () => {
      const parsed = WORD.restricted([0x01, 0x7f]).parse('a!');

      assert(!parsed.ok());
      expect(String(parsed.error())).toBe(
        "Expected ALPHA or end of input, got '!'"
      );
    });

    it('must keep the characters of a rule that matches one character', () => {
      const CHAR = new Rule('CHAR', codec => codec.character([0x01, 0x7f]));

      expect(WORD.restricted(CHAR).parse('ab').ok()).toBe(true);
      expect(WORD.restricted(CHAR).parse('aé').ok()).toBe(false);
      expect(WORD.restricted(CHAR, 'é').parse('aé').ok()).toBe(true);
    });

    it('must refuse a rule that matches other than one character', () => {
      expect(() => WORD.restricted(WORD)).toThrow(
        new RangeError('word does not match exactly one character')
      );
    });

    it('must define only the rules that still match something', () => {
      expect(
        Array.from(WORD.restricted([0x01, 0x7f]).definitions(), String)
      ).toEqual(['word = 1*ALPHA', 'ALPHA = %x61-7A']);
    });
  });

  describe('rule', () => {
    it('must stand for itself', () => {
      expect(DIGIT.rule()).toBe(DIGIT);
    });
  });

  describe('restricting', () => {
    it('must leave a grammar as it is', () => {
      const elements = DIGIT.elements();

      expect(DIGIT.restricting(elements)).toBe(elements);
    });
  });

  describe('node', () => {
    it('must make a nonterminal of the rule', () => {
      const node = DIGIT.node(seven);

      expect(node.elements()).toBe(seven);
      expect(node.rule()).toBe(DIGIT);
    });

    it('must parse into a nonterminal that refers to the rule itself', () => {
      const parsed = DIGIT.parse('7');

      assert(parsed.ok());
      expect(parsed.value().rule()).toBe(DIGIT);
    });
  });

  describe('is', () => {
    it('must hold for a node of the rule', () => {
      expect(DIGIT.is(DIGIT.node(seven))).toBe(true);
    });

    it('must not hold for a node of another rule of the same name', () => {
      const other = new Rule('DIGIT', codec => codec.character(['0', '9']));

      expect(DIGIT.is(other.node(seven))).toBe(false);
    });

    it('must not hold for a node that is not a nonterminal', () => {
      expect(DIGIT.is(seven)).toBe(false);
    });
  });

  describe('optic', () => {
    it('must preview a node of the rule', () => {
      const node = DIGIT.node(character('1'));

      expect(DIGIT.optic().preview(node).ok()).toBe(true);
    });

    it('must not preview a node of another rule', () => {
      const node = NUMBER.node(new Choice(1, literal('-')));

      expect(DIGIT.optic().preview(node).ok()).toBe(false);
    });
  });

  describe('elements', () => {
    it('must parse with the body of the rule', () => {
      const body = LIST.elements();
      const parsed = body.parse('1,2');

      assert(parsed.ok());
      expect(String(parsed.value())).toBe('1,2');
      expect(parsed.value().index()).toBe(0);
    });

    it('must type the codec by the elements of the rule', () => {
      expectTypeOf(DIGIT.elements()).toEqualTypeOf<Codec<Character>>();
    });
  });

  describe('in', () => {
    it('must select every outermost node of the rule', () => {
      const parsed = LIST.parse('1,2,3');

      assert(parsed.ok());

      const changed = DIGIT.in(parsed.value()).set(DIGIT.node(seven));

      expect(String(changed)).toBe('7,7,7');
    });

    it('must hand only the outermost node of a nested rule to the update', () => {
      const parsed = LIST.parse('1,2,3');

      assert(parsed.ok());

      const updated: string[] = [];

      LIST.in(parsed.value()).modify(list => {
        updated.push(String(list));

        return list;
      });

      expect(updated).toEqual(['1,2,3']);
    });

    it('must type the selection by the rule and the tree', () => {
      const tree = new Sequence([DIGIT.node(seven), seven] as const);

      expectTypeOf(DIGIT.in(tree)).toEqualTypeOf<
        Selection<
          Sequence<readonly [Nonterminal<'DIGIT', Character>, Character]>,
          Nonterminal<'DIGIT', Character>
        >
      >();
    });
  });

  describe('members', () => {
    it('must list the rule itself', () => {
      expect(DIGIT[members]()).toEqual([DIGIT]);
    });
  });

  describe('Any', () => {
    it('must fit every rule', () => {
      expectTypeOf(DIGIT).toExtend<Rule.Any>();
      expectTypeOf(LIST).toExtend<Rule.Any>();
    });

    it('must read the text of any rule in a tree', () => {
      const parsed = LIST.parse('1,2');

      assert(parsed.ok());

      const text = (rule: Rule.Any) =>
        rule.in(parsed.value()).map(String).values().toArray();

      expect([text(DIGIT), text(LIST)]).toEqual([['1', '2'], ['1,2']]);
    });

    it('must select from any rule to any other rule', () => {
      const parsed = LIST.parse('1');

      assert(parsed.ok());

      const root: Rule.Any = LIST;

      expect(String(root.in(parsed.value()).to(DIGIT).only())).toBe('1');
    });

    it('must type a narrowed selection by the rule it narrows to', () => {
      const parsed = LIST.parse('1');

      assert(parsed.ok());

      const root: Rule.Any = LIST;
      const digits = root.in(parsed.value()).to(DIGIT);

      expectTypeOf(digits.find()).toEqualTypeOf<
        Maybe<Rule.Selected<typeof DIGIT>>
      >();
      expectTypeOf(digits.only()).toEqualTypeOf<Rule.Selected<typeof DIGIT>>();
      expect(digits.only()).toEqual(DIGIT.in(parsed.value()).only());
    });

    it('must type a narrowed selection by the rules a named union selects', () => {
      const parsed = LIST.parse('1');

      assert(parsed.ok());

      const root: Rule.Any = LIST;

      expectTypeOf(
        root.in(parsed.value()).to(DIGIT.as('digit')).find()
      ).toEqualTypeOf<Maybe<Rule.Selected<typeof DIGIT>>>();
    });

    it('must type a narrowed selection as nodes when its rule is any rule', () => {
      const parsed = LIST.parse('1');

      assert(parsed.ok());

      const root: Rule.Any = LIST;
      const digit: Rule.Any = DIGIT;

      expectTypeOf(root.in(parsed.value()).to(digit).find()).toEqualTypeOf<
        Maybe<Node>
      >();
    });

    it('must type the selection by the tree', () => {
      const parsed = LIST.parse('1');

      assert(parsed.ok());

      const root: Rule.Any = LIST;

      expectTypeOf(root.in(parsed.value())).toEqualTypeOf<
        Selection.Any<Rule.Selected<typeof LIST>>
      >();
    });

    it('must select from the path of any rule in each tree it is put in', () => {
      const first = LIST.parse('1,2');
      const second = LIST.parse('3');

      assert(first.ok());
      assert(second.ok());

      const root: Rule.Any = LIST;
      const digits = root.restricted(['0', '9'], ',').path().within(DIGIT);

      expect([
        digits.in(first.value()).map(String).values().toArray(),
        digits.in(second.value()).map(String).values().toArray(),
      ]).toEqual([['1', '2'], ['3']]);
    });

    it('must type the path of any rule by the nodes it selects', () => {
      const root: Rule.Any<'list', Rule.Selected<typeof LIST>> = LIST;

      expectTypeOf(root.path()).toEqualTypeOf<
        Selection.Path<Rule.Selected<typeof LIST>>
      >();
      expectTypeOf(root.restricted(['0', '9']).path()).toEqualTypeOf<
        Selection.Path<Rule.Selected<typeof LIST>>
      >();
    });
  });

  describe('Value', () => {
    it('must be the nonterminal the rule produces', () => {
      expectTypeOf<Rule.Value<typeof DIGIT>>().toEqualTypeOf<
        Nonterminal<'DIGIT', Character>
      >();
    });
  });

  describe('grouping', () => {
    const SIGN = new Rule('sign', codec =>
      codec.choice(codec.literal('+'), codec.literal('-'))
    );
    const SIGNED = new Rule('signed', codec => codec.choice(SIGN, DIGIT));

    it('must keep an alternation behind a rule as one alternative', () => {
      expectTypeOf<Rule.Value<typeof SIGNED>>().toEqualTypeOf<
        Nonterminal<
          'signed',
          Choice<[Rule.Value<typeof SIGN>, Rule.Value<typeof DIGIT>]>
        >
      >();

      const parsed = SIGNED.parse('-');

      assert(parsed.ok());
      expect(parsed.value()).toEqual(
        SIGNED.node(new Choice(0, SIGN.node(new Choice(1, literal('-')))))
      );
    });
  });

  describe('recursion', () => {
    type Nested = Nonterminal<
      'nested',
      Sequence<
        readonly [
          Literal,
          Repetition<Choice<[Rule.Value<typeof DIGIT>, Nested]>>,
          Literal,
        ]
      >
    >;

    const NESTED: Rule.Of<Nested> = new Rule('nested', codec =>
      codec.sequence(
        codec.literal('('),
        codec.choice(DIGIT, NESTED).many(),
        codec.literal(')')
      )
    );

    const printed = (rule: typeof NESTED, input: string) => {
      const parsed = rule.parse(input);

      assert(parsed.ok());

      const output = rule.print(parsed.value());

      assert(output.ok());

      return output.value();
    };

    it('must parse a rule that refers to itself', () => {
      const parsed = NESTED.parse('(())');

      assert(parsed.ok());
      expect(parsed.value()).toEqual(
        NESTED.node(
          new Sequence([
            literal('('),
            new Repetition([
              new Choice(
                1,
                NESTED.node(
                  new Sequence([
                    literal('('),
                    new Repetition([]),
                    literal(')'),
                  ] as const)
                )
              ),
            ]),
            literal(')'),
          ] as const)
        )
      );
    });

    it('must print what it parses', () => {
      expect(printed(NESTED, '(1(2)3)')).toBe('(1(2)3)');
    });

    it('must be stack-safe and linear on deeply nested input', () => {
      const depth = 10_000;
      const start = performance.now();

      expect(
        NESTED.parse(`${'('.repeat(depth)}${')'.repeat(depth)}`).ok()
      ).toBe(true);
      expect(performance.now() - start).toBeLessThan(5_000);
    });

    it('must parse rules that refer to each other', () => {
      type Odd = Nonterminal<
        'odd',
        Sequence<readonly [Rule.Value<typeof DIGIT>, Option<Even>]>
      >;
      type Even = Nonterminal<
        'even',
        Sequence<readonly [Character, Option<Odd>]>
      >;

      const ODD: Rule.Of<Odd> = new Rule('odd', codec =>
        codec.sequence(DIGIT, EVEN.optional())
      );
      const EVEN: Rule.Of<Even> = new Rule('even', codec =>
        codec.sequence(codec.character(['a', 'z']), ODD.optional())
      );

      expect(ODD.parse('1a2').ok()).toBe(true);
      expect(ODD.parse('1a').ok()).toBe(true);
      expect(ODD.parse('12').ok()).toBe(false);
    });

    it('must report a rule that fails where it starts by its name', () => {
      const START = new Rule('start', codec =>
        codec.choice(codec.character(['a', 'z']), NESTED)
      );
      const parsed = START.parse('1');

      assert(!parsed.ok());
      expect(String(parsed.error())).toBe("Expected start, got '1'");
    });

    it('must report the rules it refers to by their names where it stops short', () => {
      const parsed = NESTED.parse('((1)');

      assert(!parsed.ok());
      expect(String(parsed.error())).toBe(
        'Expected DIGIT, nested, or ")", got end of input'
      );
    });

    it('must report what a rule expects once it has started', () => {
      const parsed = NESTED.parse('(x');

      assert(!parsed.ok());
      expect(String(parsed.error())).toBe(
        'Expected DIGIT, nested, or ")", got \'x\''
      );
    });

    it('must resolve its body once, however often it parses and prints', () => {
      const resolved: string[] = [];
      const ONCE = new Rule('once', codec => {
        resolved.push('once');

        return codec.character(['0', '9']);
      });

      ONCE.parse('1');
      ONCE.parse('2');
      ONCE.print(ONCE.node(character('3')));

      expect(resolved).toEqual(['once']);
    });

    describe('left recursion', () => {
      type Sum = Nonterminal<
        'sum',
        Choice<
          [
            Sequence<readonly [Sum, Literal, Rule.Value<typeof DIGIT>]>,
            Rule.Value<typeof DIGIT>,
          ]
        >
      >;

      const SUM: Rule.Of<Sum> = new Rule('sum', codec =>
        codec.choice(codec.sequence(SUM, codec.literal('+'), DIGIT), DIGIT)
      );

      const digit = (char: string) => DIGIT.node(character(char));

      it('must parse a rule that starts with itself, associating to the left', () => {
        const parsed = SUM.parse('1+2+3');

        assert(parsed.ok());
        expect(parsed.value()).toEqual(
          SUM.node(
            new Choice(
              0,
              new Sequence([
                SUM.node(
                  new Choice(
                    0,
                    new Sequence([
                      SUM.node(new Choice(1, digit('1'))),
                      literal('+'),
                      digit('2'),
                    ] as const)
                  )
                ),
                literal('+'),
                digit('3'),
              ] as const)
            )
          )
        );
      });

      it('must parse the base case of a rule that starts with itself', () => {
        const parsed = SUM.parse('1');

        assert(parsed.ok());
        expect(parsed.value()).toEqual(SUM.node(new Choice(1, digit('1'))));
      });

      it('must print what it parses', () => {
        const parsed = SUM.parse('1+2+3');

        assert(parsed.ok());

        const output = SUM.print(parsed.value());

        assert(output.ok());
        expect(output.value()).toBe('1+2+3');
      });

      it('must report how far a rule that starts with itself got', () => {
        const parsed = SUM.parse('1+2+x');

        assert(!parsed.ok());
        expect(String(parsed.error())).toBe("Expected DIGIT, got 'x'");
        expect(parsed.error().offset()).toBe(4);
      });

      it('must parse rules that start with each other', () => {
        type Term = Nonterminal<
          'term',
          Choice<
            [Sequence<readonly [Factor, Character]>, Rule.Value<typeof DIGIT>]
          >
        >;
        type Factor = Nonterminal<
          'factor',
          Choice<[Sequence<readonly [Term, Literal]>, Character]>
        >;

        const TERM: Rule.Of<Term> = new Rule('term', codec =>
          codec.choice(
            codec.sequence(FACTOR, codec.character(['a', 'z'])),
            DIGIT
          )
        );
        const FACTOR: Rule.Of<Factor> = new Rule('factor', codec =>
          codec.choice(
            codec.sequence(TERM, codec.literal('+')),
            codec.character(['a', 'z'])
          )
        );

        expect(TERM.parse('1+a+b').ok()).toBe(true);
        expect(TERM.parse('ab').ok()).toBe(true);
        expect(TERM.parse('1+').ok()).toBe(false);
      });

      it('must parse a rule that starts with itself within another one', () => {
        type Sums = Nonterminal<
          'sums',
          Choice<[Sequence<readonly [Sums, Literal, Sum]>, Sum]>
        >;

        const SUMS: Rule.Of<Sums> = new Rule('sums', codec =>
          codec.choice(codec.sequence(SUMS, codec.literal(','), SUM), SUM)
        );
        const parsed = SUMS.parse('1+2,3,4+5');

        assert(parsed.ok());
        expect(String(parsed.value())).toBe('1+2,3,4+5');
      });

      it('must be stack-safe and fast on a long rule that starts with itself', () => {
        const input = Array.from({ length: 5_000 }, () => '1').join('+');
        const start = performance.now();

        expect(SUM.parse(input).ok()).toBe(true);
        expect(performance.now() - start).toBeLessThan(5_000);
      });
    });
  });
});
