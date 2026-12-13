import { assert, describe, expect, it } from 'vitest';

import { PartialIso } from '@fundamentry/category';
import { Failure, Success } from '@fundamentry/coproduct';
import { Range, RangeSet } from '@fundamentry/range';
import { CodePoint, Integer } from '@fundamentry/scalar';

import { Characters, Named } from '#project/expectation';
import {
  Alternation,
  Concatenation,
  type Expression,
  Label,
  Optional,
  Reference,
  Repetition,
  Rule,
  Separated,
  Terminal,
} from '#project/expression';
import { Character, type Nonterminal } from '#project/tree';

import { Restriction } from './Restriction.js';

const conversion = PartialIso.of<CodePoint, Character, string, string>(
  codePoint => new Success(new Character(codePoint)),
  character => new Success(character.codePoint())
);

const characters = (...ranges: readonly Range<CodePoint>[]) =>
  new Terminal(conversion, new Characters(RangeSet.from(ranges)));

const letter = (character: string) =>
  characters(Range.singleton(CodePoint.of(character)));

const LETTERS = Range.closed(CodePoint.of('a'), CodePoint.of('z'));

const restriction = () =>
  new Restriction(
    RangeSet.of(Range.closed(CodePoint.of('a'), CodePoint.of('m')))
  );

const visit = (expression: Expression<CodePoint>): unknown =>
  expression.accept<undefined, unknown>(
    {
      terminal: (_, expectation) => [String(expectation)],
      concatenation: elements => ['concatenation', ...elements.map(visit)],
      alternation: alternatives => ['alternation', ...alternatives.map(visit)],
      optional: element => ['optional', visit(element)],
      repetition: (element, bounds) => [
        'repetition',
        String(bounds),
        visit(element),
      ],
      separated: list => [
        'separated',
        String(list.bounds()),
        visit(list.element()),
        visit(list.separator()),
      ],
      label: (element, expectation) => [
        'label',
        String(expectation),
        visit(element),
      ],
      rule: (element, rule) => ['rule', rule.name(), visit(element)],
      reference: () => ['reference'],
    } satisfies Expression.Visitor<CodePoint, undefined, unknown>,
    undefined
  );

const converted = (expression: Expression<CodePoint>, codePoint: CodePoint) =>
  expression.accept<undefined, unknown>(
    {
      terminal: found => found.to(codePoint),
      concatenation: () => assert.fail('a concatenation'),
      alternation: () => assert.fail('an alternation'),
      optional: () => assert.fail('an option'),
      repetition: () => assert.fail('a repetition'),
      separated: () => assert.fail('a list'),
      label: () => assert.fail('a label'),
      rule: () => assert.fail('a rule'),
      reference: () => assert.fail('a reference'),
    },
    undefined
  );

const ruleOf = (expression: Expression<CodePoint>) =>
  expression.accept<
    undefined,
    { element: Expression<CodePoint>; rule: Nonterminal.Rule<string> }
  >(
    {
      terminal: () => assert.fail('a terminal'),
      concatenation: () => assert.fail('a concatenation'),
      alternation: () => assert.fail('an alternation'),
      optional: () => assert.fail('an option'),
      repetition: () => assert.fail('a repetition'),
      separated: () => assert.fail('a list'),
      label: () => assert.fail('a label'),
      rule: (element, rule) => ({ element, rule }),
      reference: () => assert.fail('a reference'),
    },
    undefined
  );

const targetOf = (expression: Expression<CodePoint>) =>
  expression.accept<undefined, Expression<CodePoint>>(
    {
      terminal: () => assert.fail('a terminal'),
      concatenation: () => assert.fail('a concatenation'),
      alternation: () => assert.fail('an alternation'),
      optional: () => assert.fail('an option'),
      repetition: () => assert.fail('a repetition'),
      separated: () => assert.fail('a list'),
      label: () => assert.fail('a label'),
      rule: () => assert.fail('a rule'),
      reference: target => target(),
    },
    undefined
  );

describe('Restriction', () => {
  describe('rewrite', () => {
    it('must expect of a terminal of characters only those it keeps', () => {
      expect(visit(restriction().rewrite(characters(LETTERS)))).toEqual([
        '%x61-6D',
      ]);
    });

    it('must keep any other expectation', () => {
      expect(
        visit(restriction().rewrite(new Terminal(conversion, new Named('a'))))
      ).toEqual(['a']);
    });

    it('must convert only the characters it keeps', () => {
      const restricted = restriction().rewrite(
        new Terminal(conversion, new Named('a'))
      );

      expect(converted(restricted, CodePoint.of('a'))).toEqual(
        new Success(new Character(CodePoint.of('a')))
      );
      expect(converted(restricted, CodePoint.of('z'))).toEqual(
        new Failure("'z' is not among %x61-6D")
      );
    });

    it('must rewrite within sequences, alternations, options, repetitions, lists and labels', () => {
      expect(
        visit(
          restriction().rewrite(
            new Concatenation([
              new Alternation([letter('a'), letter('z')]),
              new Optional(letter('b')),
              new Repetition(letter('c'), Range.atLeast(Integer.of(0))),
              new Separated(
                letter('d'),
                letter('y'),
                Range.singleton(Integer.of(1))
              ),
              new Label(letter('e'), new Named('an e')),
            ])
          )
        )
      ).toEqual([
        'concatenation',
        ['alternation', ['%x61'], ['']],
        ['optional', ['%x62']],
        ['repetition', '[0..+∞)', ['%x63']],
        ['separated', '[1..1]', ['%x64'], ['']],
        ['label', 'an e', ['%x65']],
      ]);
    });

    it('must rewrite the body of a rule, keeping the rule', () => {
      const identity = { name: () => 'A' };
      const rewritten = ruleOf(
        restriction().rewrite(new Rule(characters(LETTERS), () => identity))
      );

      expect(rewritten.rule).toBe(identity);
      expect(visit(rewritten.element)).toEqual(['%x61-6D']);
    });

    it('must rewrite the target of a reference', () => {
      expect(
        visit(targetOf(restriction().rewrite(new Reference(() => letter('a')))))
      ).toEqual(['%x61']);
    });

    it('must rewrite an expression once, however often it is used', () => {
      const restricting = restriction();
      const shared = letter('a');

      expect(restricting.rewrite(shared)).toBe(restricting.rewrite(shared));
    });

    it('must rewrite a rule that refers to itself into one that refers to its rewrite', () => {
      const identity = { name: () => 'A' };
      const grammar: { readonly a: Expression<CodePoint> } = {
        a: new Rule(
          new Concatenation([
            letter('a'),
            new Optional(new Reference(() => grammar.a)),
          ]),
          () => identity
        ),
      };
      const restricting = restriction();
      const rewritten = restricting.rewrite(grammar.a);

      const recurring = (
        expression: Expression<CodePoint>
      ): Expression<CodePoint> =>
        expression.accept<undefined, Expression<CodePoint>>(
          {
            terminal: () => assert.fail('a terminal'),
            concatenation: ([, option]) => {
              assert(option);

              return recurring(option);
            },
            alternation: () => assert.fail('an alternation'),
            optional: element => targetOf(element),
            repetition: () => assert.fail('a repetition'),
            separated: () => assert.fail('a list'),
            label: () => assert.fail('a label'),
            rule: () => assert.fail('a rule'),
            reference: () => assert.fail('a reference'),
          },
          undefined
        );

      expect(recurring(ruleOf(rewritten).element)).toBe(rewritten);
    });
  });
});
