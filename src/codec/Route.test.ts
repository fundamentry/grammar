import { assert, describe, expect, it } from 'vitest';

import { Morphism } from '@fundamentry/category';
import { Absent, Failure, Present, Success } from '@fundamentry/coproduct';
import { UnicodeScalarValue } from '@fundamentry/scalar';

import { Named } from '#project/expectation';
import {
  Character,
  Choice,
  type Node,
  Nonterminal,
  Option,
  Sequence,
} from '#project/tree';

import { Move } from './Move.js';
import { Route } from './Route.js';
import { Slots } from './Slots.js';

const ruleNamed = (name: string): Route.Target => {
  const rule: Route.Target = {
    name: () => name,
    is: (node: Node) => node instanceof Nonterminal && node.rule() === rule,
  };

  return rule;
};

const fallback = <T>(result: T) => ({ default: () => result });

const A = new Character(UnicodeScalarValue.of('a'));

const TARGET = ruleNamed('target');

const through = (...moves: readonly Move[]) =>
  moves.reduceRight((route, move) => route.after(move), Route.to(TARGET));

const choice = (index: number) =>
  Move.choice(index, fallback(new Failure(new Named('default'))));

describe('Route', () => {
  describe('to', () => {
    it('must lead to the target itself', () => {
      const found = new Nonterminal(TARGET, A);
      const previewed = Route.to(TARGET).preview(found);

      assert(previewed.ok());
      expect(previewed.value()).toBe(found);
      expect(String(Route.to(TARGET))).toBe('/target');
    });
  });

  describe('after', () => {
    it('must take the move first, then the route', () => {
      const route = Route.to(TARGET)
        .after(Move.sequence(1))
        .after(Move.choice(0, fallback(new Failure(new Named('default')))));
      const found = new Nonterminal(TARGET, A);
      const previewed = route.preview(new Choice(0, new Sequence([A, found])));

      assert(previewed.ok());
      expect(previewed.value()).toBe(found);
      expect(String(route)).toBe('/choice[0]/sequence[1]/target');
    });
  });

  describe('andThen', () => {
    it('must take its own moves first, then the moves of the next route', () => {
      const next = ruleNamed('next');
      const found = new Nonterminal(next, A);
      const route = through(Move.sequence(1)).andThen(
        Route.to(next).after(Move.rule(TARGET))
      );
      const previewed = route.preview(
        new Sequence([A, new Nonterminal(TARGET, found)])
      );

      assert(previewed.ok());
      expect(previewed.value()).toBe(found);
      expect(String(route)).toBe('/sequence[1]/target/next');
      expect(route.target()).toBe(next);
    });
  });

  describe('preview', () => {
    it('must find nothing where a move finds nothing', () => {
      expect(
        through(Move.option(fallback(new Failure(new Named('default')))))
          .preview(new Option())
          .ok()
      ).toBe(false);
    });
  });

  describe('excludes', () => {
    it('must hold for routes that part where they choose an alternative', () => {
      expect(
        through(Move.sequence(0), choice(0)).excludes(
          through(Move.sequence(0), choice(1), Move.sequence(1))
        )
      ).toBe(true);
    });

    it('must not hold for routes that part within a sequence', () => {
      expect(
        through(choice(0), Move.sequence(0)).excludes(
          through(choice(0), Move.sequence(1))
        )
      ).toBe(false);
    });

    it('must not depend on which route is asked', () => {
      const shorter = through(Move.sequence(0));
      const longer = through(Move.sequence(0), choice(0));

      expect(longer.excludes(shorter)).toBe(shorter.excludes(longer));
    });
  });

  describe('bypasses', () => {
    it('must step to the other alternatives of its innermost choice', () => {
      const alternatives = [fallback(new Success(A)), fallback(new Success(A))];
      const route = through(
        Move.choice(0, fallback(new Success(A)), alternatives),
        Move.sequence(1),
        Move.choice(1, fallback(new Success(A)), alternatives)
      );

      expect(
        route
          .bypasses(Slots.fill)
          .map(bypass =>
            bypass
              .modify(Morphism.of(value => value))
              .apply(new Choice(0, new Sequence([A, new Choice(1, A)])))
          )
      ).toEqual([new Choice(0, new Sequence([A, new Choice(0, A)]))]);
    });

    it('must have no bypass without a choice', () => {
      expect(through(Move.sequence(1)).bypasses(Slots.fill)).toEqual([]);
    });
  });

  describe('switching', () => {
    it('must find the choice a tree takes another way', () => {
      const taken = new Choice(0, A);

      expect(through(choice(1)).switching(taken)).toEqual(new Present(taken));
    });

    it('must find the choice past the moves the tree takes', () => {
      const taken = new Choice(0, A);

      expect(
        through(Move.sequence(1), choice(1)).switching(new Sequence([A, taken]))
      ).toEqual(new Present(taken));
    });

    it('must find nothing in a tree that takes it', () => {
      expect(
        through(choice(1)).switching(new Choice(1, new Nonterminal(TARGET, A)))
      ).toEqual(new Absent());
    });

    it('must find nothing in a tree that lacks an option on the way', () => {
      expect(
        through(
          Move.option(fallback(new Failure(new Named('default'))))
        ).switching(new Option())
      ).toEqual(new Absent());
    });
  });

  describe('fits', () => {
    it('must fit a tree that takes it', () => {
      expect(
        through(choice(1)).fits(new Choice(1, new Nonterminal(TARGET, A)))
      ).toBe(true);
    });

    it('must fit a tree that lacks an option on the way', () => {
      expect(
        through(Move.option(fallback(new Failure(new Named('default'))))).fits(
          new Option()
        )
      ).toBe(true);
    });

    it('must not fit a tree that takes another alternative on the way', () => {
      expect(through(choice(1)).fits(new Choice(0, A))).toBe(false);
    });

    it('must not fit a tree that takes another alternative past an option', () => {
      expect(
        through(
          Move.option(fallback(new Failure(new Named('default')))),
          choice(1)
        ).fits(new Option(new Choice(0, A)))
      ).toBe(false);
    });
  });

  describe('target', () => {
    it('must be the rule the route leads to', () => {
      expect(through(Move.sequence(0)).target()).toBe(TARGET);
    });
  });

  describe('admits', () => {
    it('must hold for the nodes of its target', () => {
      expect(through().admits(new Nonterminal(TARGET, A))).toBe(true);
    });

    it('must not hold for the nodes of another rule', () => {
      expect(
        through().admits(new Nonterminal({ name: () => 'target' }, A))
      ).toBe(false);
    });

    it('must not hold for anything but a nonterminal', () => {
      expect(through().admits(A)).toBe(false);
    });

    it('must hold for what its target takes', () => {
      const vowels: Route.Target = {
        name: () => 'vowels',
        is: node => /^[aeiou]$/u.test(String(node)),
      };

      expect(Route.to(vowels).admits(A)).toBe(true);
      expect(
        Route.to(vowels).admits(new Character(UnicodeScalarValue.of('b')))
      ).toBe(false);
    });
  });

  describe('choose', () => {
    it('must take the alternatives of the route where others were taken', () => {
      const found = new Nonterminal(TARGET, A);

      expect(
        through(Move.sequence(1), choice(1))
          .choose(Slots.edit)
          .set(new Sequence([A, new Choice(0, A)]), found)
      ).toEqual(new Sequence([A, new Choice(1, found)]));
    });
  });

  describe('alternates', () => {
    it('must hold for routes that part only at their last alternative', () => {
      expect(
        through(Move.sequence(0), choice(0)).alternates(
          through(Move.sequence(0), choice(1))
        )
      ).toBe(true);
    });

    it('must not hold for routes that part before their last move', () => {
      expect(
        through(choice(0), Move.sequence(0)).alternates(
          through(choice(1), Move.sequence(0))
        )
      ).toBe(false);
    });

    it('must not hold for routes that part within a sequence', () => {
      expect(
        through(Move.sequence(0)).alternates(through(Move.sequence(1)))
      ).toBe(false);
    });

    it('must not hold for routes of different lengths', () => {
      expect(
        through(choice(0)).alternates(through(choice(1), Move.sequence(0)))
      ).toBe(false);
    });

    it('must not hold for a route and itself', () => {
      const route = through(choice(0));

      expect(route.alternates(route)).toBe(false);
    });

    it('must not hold for routes without moves', () => {
      expect(through().alternates(through())).toBe(false);
    });
  });

  describe('equals', () => {
    it('must hold for routes with the same moves to the same target', () => {
      const route = Route.to(TARGET).after(Move.sequence(1));

      expect(route.equals(Route.to(TARGET).after(Move.sequence(1)))).toBe(true);
      expect(route.equals(Route.to(TARGET).after(Move.sequence(0)))).toBe(
        false
      );
      expect(
        route.equals(Route.to(ruleNamed('target')).after(Move.sequence(1)))
      ).toBe(false);
      expect(route.equals('/sequence[1]/target')).toBe(false);
    });
  });
});
