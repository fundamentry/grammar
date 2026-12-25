import { assert, describe, expect, it } from 'vitest';

import { PartialIso } from '@fundamentry/category';
import { Failure, Success } from '@fundamentry/coproduct';
import { Range, RangeSet } from '@fundamentry/range';
import { NonNegativeInteger, UnicodeScalarValue } from '@fundamentry/scalar';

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
import {
  Character,
  Choice,
  type Node,
  Nonterminal,
  Option,
  Sequence,
} from '#project/tree';

import { Entries } from './Entries.js';
import { insertion } from './Insertion.js';
import { type Route } from './Route.js';
import { Routes } from './Routes.js';
import { Slots } from './Slots.js';

const ruleNamed = (name: string): Routes.Target => {
  const rule: Routes.Target = {
    name: () => name,
    rule: () => rule,
    is: (node: Node) => node instanceof Nonterminal && node.rule() === rule,
  };

  return rule;
};

const fallback = <T>(result: T) => ({
  default: () => result,
  [insertion]: () => {
    throw new Error('Unused');
  },
});

const itself = (target: Route.Target) => target;

const conversion = PartialIso.of<UnicodeScalarValue, Character, string, string>(
  codePoint => new Success(new Character(codePoint)),
  character => new Success(character.codePoint())
);

const letter = new Terminal(
  conversion,
  new Characters(RangeSet.of(Range.singleton(UnicodeScalarValue.of('a'))))
);

const A = new Character(UnicodeScalarValue.of('a'));

const TARGET = ruleNamed('target');
const OTHER = ruleNamed('other');

const target = new Rule(letter, () => TARGET);
const found = new Nonterminal(TARGET, A);

const routes = (expression: Expression<UnicodeScalarValue>) =>
  new Routes(
    [TARGET],
    new Entries(() => fallback(new Failure(new Named('default')))),
    itself
  ).from(expression);

describe('Routes', () => {
  describe('from', () => {
    it('must lead to the target itself', () => {
      const [route] = routes(target);

      assert(route);
      expect(route.path().optic(Slots.edit).preview(found).ok()).toBe(true);
    });

    it('must lead to a target standing for the rule', () => {
      const STANDING: Routes.Target = {
        name: () => 'standing',
        rule: () => TARGET,
        is: () => true,
      };

      const [route, ...others] = new Routes(
        [STANDING],
        new Entries(() => fallback(new Failure(new Named('default')))),
        itself
      ).from(new Concatenation([letter, target]));

      assert(route);
      expect(others).toEqual([]);
      expect(route.target()).toBe(STANDING);
      expect(String(route)).toBe('/sequence[1]/standing');
    });

    it('must lead through a concatenation to the element at the index', () => {
      const [route, ...others] = routes(new Concatenation([letter, target]));

      assert(route);
      expect(others).toEqual([]);
      expect(String(route)).toBe('/sequence[1]/target');

      const previewed = route
        .path()
        .optic(Slots.edit)
        .preview(new Sequence([A, found]));

      assert(previewed.ok());
      expect(previewed.value()).toBe(found);
    });

    it('must lead through an alternation to the alternative at the index', () => {
      const [route] = routes(new Alternation([letter, target]));

      assert(route);

      const previewed = route
        .path()
        .optic(Slots.edit)
        .preview(new Choice(1, found));

      assert(previewed.ok());
      expect(previewed.value()).toBe(found);
    });

    it('must create the alternative from its default', () => {
      const [route] = new Routes(
        [TARGET],
        new Entries(() => fallback(new Success(found))),
        itself
      ).from(new Alternation([letter, target]));

      assert(route);

      const other = new Nonterminal(
        TARGET,
        new Character(UnicodeScalarValue.of('b'))
      );

      expect(
        route.path().optic(Slots.edit).preview(new Choice(0, A)).ok()
      ).toBe(false);
      expect(
        route.path().optic(Slots.edit).set(new Choice(0, A), other)
      ).toEqual(new Choice(1, other));
    });

    it('must lead through an option to its value', () => {
      const [route] = new Routes(
        [TARGET],
        new Entries(() => fallback(new Success(found))),
        itself
      ).from(new Optional(target));

      assert(route);

      const previewed = route
        .path()
        .optic(Slots.edit)
        .preview(new Option(found));
      const other = new Nonterminal(
        TARGET,
        new Character(UnicodeScalarValue.of('b'))
      );

      assert(previewed.ok());
      expect(previewed.value()).toBe(found);
      expect(route.path().optic(Slots.edit).set(new Option(), other)).toEqual(
        new Option(other)
      );
    });

    it('must lead to each of several targets', () => {
      const SECOND = ruleNamed('second');
      const second = new Rule(letter, () => SECOND);

      expect(
        new Routes(
          [TARGET, SECOND],
          new Entries(() => fallback(new Failure(new Named('default')))),
          itself
        )
          .from(new Concatenation([target, second]))
          .map(String)
      ).toEqual(['/sequence[0]/target', '/sequence[1]/second']);
    });

    it('must stop at the first target on its way', () => {
      const outer = new Rule(target, () => OTHER);

      expect(
        new Routes(
          [TARGET, OTHER],
          new Entries(() => fallback(new Failure(new Named('default')))),
          itself
        )
          .from(outer)
          .map(String)
      ).toEqual(['/other']);
    });

    it('must lead through other rules, labels and references', () => {
      const [route] = routes(
        new Rule(
          new Label(new Reference(() => target), new Named('other')),
          () => OTHER
        )
      );

      assert(route);
      expect(String(route)).toBe('/other/target');

      const previewed = route
        .path()
        .optic(Slots.edit)
        .preview(new Nonterminal(OTHER, found));

      assert(previewed.ok());
      expect(previewed.value()).toBe(found);
    });

    it('must not lead through a repetition', () => {
      expect(
        routes(new Repetition(target, Range.atLeast(NonNegativeInteger.of(0))))
      ).toEqual([]);
    });

    it('must not lead through a list', () => {
      expect(
        routes(
          new Separated(target, letter, Range.atLeast(NonNegativeInteger.of(0)))
        )
      ).toEqual([]);
    });

    it('must not lead through a rule a second time', () => {
      const loop: Expression<UnicodeScalarValue> = new Rule(
        new Alternation([new Reference(() => loop), target]),
        () => OTHER
      );

      expect(routes(loop)).toHaveLength(1);
    });

    it('must find every route to the target', () => {
      expect(routes(new Concatenation([target, target]))).toHaveLength(2);
    });

    it('must find the target where its rule occurs', () => {
      const places: Expression<UnicodeScalarValue>[] = [];

      new Routes(
        [TARGET],
        new Entries(() => fallback(new Failure(new Named('default')))),
        (rule, expression) => {
          places.push(expression);

          return rule;
        }
      ).from(new Concatenation([letter, target]));

      const [place, ...others] = places;

      expect(place).toBe(target);
      expect(others).toEqual([]);
    });

    it('must find no route where the target does not occur', () => {
      expect(routes(letter)).toEqual([]);
    });
  });

  describe('exclusive', () => {
    const SECOND = ruleNamed('second');
    const second = new Rule(letter, () => SECOND);

    const exclusive = (expression: Expression<UnicodeScalarValue>) =>
      new Routes(
        [TARGET, SECOND],
        new Entries(() => fallback(new Failure(new Named('default')))),
        itself
      ).exclusive(expression);

    it('must return routes that branch only where an alternative is chosen', () => {
      expect(
        exclusive(
          new Alternation([
            new Concatenation([letter, target]),
            new Alternation([target, second]),
          ])
        ).map(String)
      ).toEqual([
        '/choice[0]/sequence[1]/target',
        '/choice[1]/choice[0]/target',
        '/choice[1]/choice[1]/second',
      ]);
    });

    it('must refuse routes that branch within a concatenation', () => {
      expect(() =>
        exclusive(
          new Alternation([letter, new Concatenation([target, second])])
        )
      ).toThrow(
        new RangeError(
          'Routes /choice[1]/sequence[0]/target and /choice[1]/sequence[1]/second can meet in one tree'
        )
      );
    });

    it('must find no routes in an expression without a route to any target', () => {
      expect(exclusive(letter)).toEqual([]);
    });
  });
});
