import { describe, expect, it } from 'vitest';

import { Absent, Failure, Present } from '@fundamentry/coproduct';
import { UnicodeScalarValue } from '@fundamentry/scalar';

import { Named } from '#project/expectation';
import {
  Character,
  Choice,
  type Node,
  Nonterminal,
  Option,
} from '#project/tree';

import { Move } from './Move.js';
import { Path } from './Path.js';
import { Route } from './Route.js';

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
      expect(Route.to(TARGET).path()).toEqual(Path.empty);
      expect(String(Route.to(TARGET))).toBe('/target');
    });
  });

  describe('after', () => {
    it('must take the move first, then the route', () => {
      const route = Route.to(TARGET).after(Move.sequence(1)).after(choice(0));

      expect(route.path()).toEqual(
        Path.empty.after(Move.sequence(1)).after(choice(0))
      );
      expect(route.target()).toBe(TARGET);
      expect(String(route)).toBe('/choice[0]/sequence[1]/target');
    });
  });

  describe('andThen', () => {
    it('must take its own moves first, then the next route to its target', () => {
      const next = ruleNamed('next');
      const route = through(Move.sequence(1)).andThen(
        Route.to(next).after(Move.rule(TARGET))
      );

      expect(route.path()).toEqual(
        Path.empty.after(Move.rule(TARGET)).after(Move.sequence(1))
      );
      expect(route.target()).toBe(next);
      expect(String(route)).toBe('/sequence[1]/target/next');
    });
  });

  describe('opening', () => {
    it('must keep its target past the place a tree lacks', () => {
      const option = Move.option(fallback(new Failure(new Named('default'))));

      expect(through(option, Move.sequence(1)).opening(new Option())).toEqual(
        new Present([Path.empty.after(option), through(Move.sequence(1))])
      );
    });

    it('must find no opening in a tree that takes it', () => {
      expect(through(choice(0)).opening(new Choice(0, A))).toEqual(
        new Absent()
      );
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
