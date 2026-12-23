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
import { Path } from './Path.js';
import { Slots } from './Slots.js';

const TARGET: Nonterminal.Rule<string> = { name: () => 'target' };

const fallback = <T>(result: T) => ({ default: () => result });

const A = new Character(UnicodeScalarValue.of('a'));

const through = (...moves: readonly Move[]) =>
  moves.reduceRight((path, move) => path.after(move), Path.empty);

const choice = (index: number) =>
  Move.choice(index, fallback(new Failure(new Named('default'))));

const option = () => Move.option(fallback(new Failure(new Named('default'))));

describe('Path', () => {
  describe('empty', () => {
    it('must stay where it is', () => {
      const previewed = Path.empty.preview(A);

      assert(previewed.ok());
      expect(previewed.value()).toBe(A);
      expect(String(Path.empty)).toBe('');
    });
  });

  describe('after', () => {
    it('must take the move first, then the path', () => {
      const path = Path.empty.after(Move.sequence(1)).after(choice(0));
      const previewed = path.preview(new Choice(0, new Sequence([A, A])));

      assert(previewed.ok());
      expect(previewed.value()).toBe(A);
      expect(String(path)).toBe('/choice[0]/sequence[1]');
    });
  });

  describe('andThen', () => {
    it('must take its own moves first, then the moves of the next path', () => {
      const path = through(Move.sequence(1)).andThen(
        through(Move.rule(TARGET))
      );
      const previewed = path.preview(
        new Sequence([A, new Nonterminal(TARGET, A)])
      );

      assert(previewed.ok());
      expect(previewed.value()).toBe(A);
      expect(String(path)).toBe('/sequence[1]/target');
    });
  });

  describe('preview', () => {
    it('must find nothing where a move finds nothing', () => {
      expect(through(option()).preview(new Option()).ok()).toBe(false);
    });
  });

  describe('excludes', () => {
    it('must hold for paths that part where they choose an alternative', () => {
      expect(
        through(Move.sequence(0), choice(0)).excludes(
          through(Move.sequence(0), choice(1), Move.sequence(1))
        )
      ).toBe(true);
    });

    it('must not hold for paths that part within a sequence', () => {
      expect(
        through(choice(0), Move.sequence(0)).excludes(
          through(choice(0), Move.sequence(1))
        )
      ).toBe(false);
    });

    it('must not depend on which path is asked', () => {
      const shorter = through(Move.sequence(0));
      const longer = through(Move.sequence(0), choice(0));

      expect(longer.excludes(shorter)).toBe(shorter.excludes(longer));
    });
  });

  describe('bypasses', () => {
    it('must step to the other alternatives of its innermost choice', () => {
      const alternatives = [fallback(new Success(A)), fallback(new Success(A))];
      const path = through(
        Move.choice(0, fallback(new Success(A)), alternatives),
        Move.sequence(1),
        Move.choice(1, fallback(new Success(A)), alternatives)
      );

      expect(
        path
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
      expect(through(choice(1)).switching(new Choice(1, A))).toEqual(
        new Absent()
      );
    });

    it('must find nothing in a tree that lacks an option on the way', () => {
      expect(through(option()).switching(new Option())).toEqual(new Absent());
    });
  });

  describe('opening', () => {
    it('must part past the option a tree lacks', () => {
      expect(
        through(Move.sequence(1), option(), choice(1)).opening(
          new Sequence([A, new Option()])
        )
      ).toEqual(
        new Present([through(Move.sequence(1), option()), through(choice(1))])
      );
    });

    it('must part at the first option a tree lacks', () => {
      expect(through(option(), option()).opening(new Option())).toEqual(
        new Present([through(option()), through(option())])
      );
    });

    it('must find no opening in a tree that takes it', () => {
      expect(through(choice(1)).opening(new Choice(1, A))).toEqual(
        new Absent()
      );
    });

    it('must find no opening in a tree that takes another alternative on the way', () => {
      expect(through(choice(1)).opening(new Choice(0, A))).toEqual(
        new Absent()
      );
    });

    it('must find no opening in a tree that takes another alternative past an option', () => {
      expect(
        through(option(), choice(1)).opening(new Option(new Choice(0, A)))
      ).toEqual(new Absent());
    });
  });

  describe('optic', () => {
    it('must build what the tree lacks on the way', () => {
      const path = through(
        Move.option(fallback(new Success(new Sequence([A])))),
        Move.sequence(0)
      );
      const found: Node = new Nonterminal(TARGET, A);

      expect(
        path
          .optic(Slots.fill)
          .modify(Morphism.of(() => found))
          .apply(new Option())
      ).toEqual(new Option(new Sequence([found])));
    });
  });

  describe('choose', () => {
    it('must take the alternatives of the path where others were taken', () => {
      const found = new Nonterminal(TARGET, A);

      expect(
        through(Move.sequence(1), choice(1))
          .choose(Slots.edit)
          .set(new Sequence([A, new Choice(0, A)]), found)
      ).toEqual(new Sequence([A, new Choice(1, found)]));
    });
  });

  describe('alternates', () => {
    it('must hold for paths that part only at their last alternative', () => {
      expect(
        through(Move.sequence(0), choice(0)).alternates(
          through(Move.sequence(0), choice(1))
        )
      ).toBe(true);
    });

    it('must not hold for paths that part before their last move', () => {
      expect(
        through(choice(0), Move.sequence(0)).alternates(
          through(choice(1), Move.sequence(0))
        )
      ).toBe(false);
    });

    it('must not hold for paths that part within a sequence', () => {
      expect(
        through(Move.sequence(0)).alternates(through(Move.sequence(1)))
      ).toBe(false);
    });

    it('must not hold for paths of different lengths', () => {
      expect(
        through(choice(0)).alternates(through(choice(1), Move.sequence(0)))
      ).toBe(false);
    });

    it('must not hold for a path and itself', () => {
      const path = through(choice(0));

      expect(path.alternates(path)).toBe(false);
    });

    it('must not hold for paths without moves', () => {
      expect(Path.empty.alternates(Path.empty)).toBe(false);
    });
  });

  describe('equals', () => {
    it('must hold for paths with the same moves', () => {
      const path = through(Move.sequence(1));

      expect(path.equals(through(Move.sequence(1)))).toBe(true);
      expect(path.equals(through(Move.sequence(0)))).toBe(false);
      expect(path.equals('/sequence[1]')).toBe(false);
    });
  });
});
