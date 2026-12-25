import { assert, describe, expect, it } from 'vitest';

import { Morphism } from '@fundamentry/category';
import { Failure, Success } from '@fundamentry/coproduct';
import { UnicodeScalarValue } from '@fundamentry/scalar';

import { Named } from '#project/expectation';
import {
  Character,
  Choice,
  type Node,
  Nonterminal,
  Option,
  Repetition,
  Sequence,
} from '#project/tree';

import { Move } from './Move.js';
import { Slots } from './Slots.js';

const fallback = <T>(result: T) => ({ default: () => result });

const A = new Character(UnicodeScalarValue.of('a'));

const RULE = { name: () => 'rule' };

const OTHER = { name: () => 'other' };

describe('Move', () => {
  describe('rule', () => {
    it('must move into the elements of a nonterminal, named by its rule', () => {
      const move = Move.rule(RULE);
      const previewed = move.step(Slots.edit).preview(new Nonterminal(RULE, A));

      assert(previewed.ok());
      expect(previewed.value()).toBe(A);
      expect(String(move)).toBe('rule');
    });
  });

  describe('sequence', () => {
    it('must move to the element of a sequence at the index', () => {
      const move = Move.sequence(1);
      const previewed = move.step(Slots.edit).preview(new Sequence([A, A]));

      assert(previewed.ok());
      expect(previewed.value()).toBe(A);
      expect(String(move)).toBe('sequence[1]');
    });
  });

  describe('element', () => {
    it('must move to the element of a repetition at the index', () => {
      const B = new Character(UnicodeScalarValue.of('b'));
      const move = Move.element(1);
      const previewed = move.step(Slots.edit).preview(new Repetition([A, B]));

      assert(previewed.ok());
      expect(previewed.value()).toBe(B);
      expect(String(move)).toBe('element[1]');
    });

    describe('where the repetition lacks the element', () => {
      const B = new Character(UnicodeScalarValue.of('b'));
      const longer = (list: Repetition<Node, Node>) =>
        new Success(new Repetition([...list.elements(), A]));
      const set = (move: Move, slots: Slots, list: Node) =>
        move.step(slots).set(list, B);

      it('must grow the repetition to hold it', () => {
        expect(
          set(Move.element(1, longer), Slots.fill, new Repetition([A]))
        ).toEqual(new Repetition([A, B]));
      });

      it('must leave the repetition as it is where it cannot grow to hold it', () => {
        const list = new Repetition([A]);

        expect(set(Move.element(2, longer), Slots.fill, list)).toBe(list);
        expect(set(Move.element(1), Slots.fill, list)).toBe(list);
      });

      it('must leave the repetition as it is where the element keeps its default', () => {
        const list = new Repetition([A]);
        const kept = Move.element(1, longer)
          .step(Slots.edit)
          .modify(Morphism.of(element => element))
          .apply(list);

        expect(kept).toBe(list);
      });

      it('must refuse to grow where it cannot build the element', () => {
        const refused = Move.element(
          1,
          () => new Failure(new Named('an item'))
        );

        expect(() => set(refused, Slots.fill, new Repetition([A]))).toThrow(
          RangeError
        );
      });

      it('must leave what is not a repetition as it is', () => {
        expect(set(Move.element(0, longer), Slots.fill, A)).toBe(A);
      });
    });
  });

  describe('listed', () => {
    it('must move to the list an option holds, empty where it holds none', () => {
      const move = Move.listed();
      const previewed = move.step(Slots.edit).preview(new Option());

      assert(previewed.ok());
      expect(previewed.value()).toEqual(new Repetition([]));
      expect(String(move)).toBe('list');
    });
  });

  describe('choice', () => {
    it('must move to the alternative of a choice at the index', () => {
      const move = Move.choice(1, fallback(new Failure(new Named('default'))));

      expect(move.step(Slots.edit).preview(new Choice(1, A)).ok()).toBe(true);
      expect(move.step(Slots.edit).preview(new Choice(0, A)).ok()).toBe(false);
      expect(String(move)).toBe('choice[1]');
    });
  });

  describe('choose', () => {
    it('must take the alternative of a move to an alternative', () => {
      expect(
        Move.choice(1, fallback(new Failure(new Named('default'))))
          .choose(Slots.edit)
          .set(new Choice(0, A), A)
      ).toEqual(new Choice(1, A));
    });

    it('must take the step of any other move', () => {
      const B = new Character(UnicodeScalarValue.of('b'));

      expect(
        Move.sequence(1)
          .choose(Slots.edit)
          .set(new Sequence([A, A]), B)
      ).toEqual(new Sequence([A, B]));
    });
  });

  describe('option', () => {
    it('must move to the value of an option, creating it from the fallback', () => {
      const B = new Character(UnicodeScalarValue.of('b'));
      const move = Move.option(fallback(new Success(A)));

      expect(move.step(Slots.edit).set(new Option(), B)).toEqual(new Option(B));
      expect(String(move)).toBe('option');
    });
  });

  describe('preview', () => {
    it('must preview the value of a present option', () => {
      const previewed = Move.option(fallback(new Success(A))).preview(
        new Option(A)
      );

      assert(previewed.ok());
      expect(previewed.value()).toBe(A);
    });

    it('must find nothing in an absent option, even with a fallback', () => {
      expect(
        Move.option(fallback(new Success(A)))
          .preview(new Option())
          .ok()
      ).toBe(false);
    });

    it('must find nothing in another alternative', () => {
      expect(
        Move.choice(1, fallback(new Success(A)))
          .preview(new Choice(0, A))
          .ok()
      ).toBe(false);
    });

    it('must preview the element of a sequence', () => {
      const previewed = Move.sequence(1).preview(new Sequence([A, A]));

      assert(previewed.ok());
      expect(previewed.value()).toBe(A);
    });

    it('must preview the elements of a nonterminal of its rule', () => {
      const previewed = Move.rule(RULE).preview(new Nonterminal(RULE, A));

      assert(previewed.ok());
      expect(previewed.value()).toBe(A);
    });

    it('must find nothing in a nonterminal of another rule', () => {
      expect(Move.rule(RULE).preview(new Nonterminal(OTHER, A)).ok()).toBe(
        false
      );
    });
  });

  describe('blocks', () => {
    it('must be blocked by a choice taken another way', () => {
      expect(
        Move.choice(1, fallback(new Failure(new Named('default')))).blocks(
          new Choice(0, A)
        )
      ).toBe(true);
    });

    it('must not be blocked by a choice taken its way', () => {
      expect(
        Move.choice(0, fallback(new Failure(new Named('default')))).blocks(
          new Choice(0, A)
        )
      ).toBe(false);
    });

    it('must not be blocked by an absent option', () => {
      expect(
        Move.option(fallback(new Failure(new Named('default')))).blocks(
          new Option()
        )
      ).toBe(false);
    });

    it('must be blocked by a nonterminal of another rule', () => {
      expect(Move.rule(RULE).blocks(new Nonterminal(OTHER, A))).toBe(true);
    });

    it('must not be blocked by a nonterminal of its rule', () => {
      expect(Move.rule(RULE).blocks(new Nonterminal(RULE, A))).toBe(false);
    });
  });

  describe('bypasses', () => {
    it('must step to each other alternative of its choice', () => {
      const bypasses = Move.choice(1, fallback(new Success(A)), [
        fallback(new Success(A)),
        fallback(new Success(A)),
        fallback(new Success(A)),
      ]).bypasses(Slots.fill);

      expect(
        bypasses.map(bypass =>
          bypass.modify(Morphism.of(value => value)).apply(new Choice(1, A))
        )
      ).toEqual([new Choice(0, A), new Choice(2, A)]);
    });

    it('must have no bypass but for a choice', () => {
      expect(Move.sequence(0).bypasses(Slots.fill)).toEqual([]);
      expect(
        Move.choice(0, fallback(new Success(A))).bypasses(Slots.fill)
      ).toEqual([]);
    });
  });

  describe('switches', () => {
    it('must switch a choice taken another way', () => {
      expect(
        Move.choice(1, fallback(new Failure(new Named('default')))).switches(
          new Choice(0, A)
        )
      ).toBe(true);
    });

    it('must not switch a choice taken its way', () => {
      expect(
        Move.choice(0, fallback(new Failure(new Named('default')))).switches(
          new Choice(0, A)
        )
      ).toBe(false);
    });

    it('must not switch a nonterminal of another rule', () => {
      expect(Move.rule(RULE).switches(new Nonterminal(OTHER, A))).toBe(false);
    });

    it('must not switch an absent option', () => {
      expect(
        Move.option(fallback(new Failure(new Named('default')))).switches(
          new Option()
        )
      ).toBe(false);
    });
  });

  describe('excludes', () => {
    it('must hold for moves to different alternatives', () => {
      const first = Move.choice(0, fallback(new Failure(new Named('default'))));
      const second = Move.choice(
        1,
        fallback(new Failure(new Named('default')))
      );

      expect(first.excludes(second)).toBe(true);
      expect(second.excludes(first)).toBe(true);
      expect(
        first.excludes(
          Move.choice(0, fallback(new Failure(new Named('default'))))
        )
      ).toBe(false);
    });

    it('must not hold for moves that are not both to alternatives', () => {
      const choice = Move.choice(
        0,
        fallback(new Failure(new Named('default')))
      );

      expect(choice.excludes(Move.sequence(0))).toBe(false);
      expect(Move.sequence(0).excludes(choice)).toBe(false);
      expect(Move.sequence(0).excludes(Move.sequence(1))).toBe(false);
      expect(
        Move.option(fallback(new Failure(new Named('default')))).excludes(
          choice
        )
      ).toBe(false);
      expect(Move.rule(RULE).excludes(choice)).toBe(false);
      expect(Move.rule(RULE).excludes(Move.rule(OTHER))).toBe(false);
      expect(choice.excludes(undefined)).toBe(false);
    });
  });

  describe('equals', () => {
    it('must hold for moves to the same place', () => {
      expect(Move.sequence(1).equals(Move.sequence(1))).toBe(true);
      expect(Move.sequence(1).equals(Move.sequence(0))).toBe(false);
      expect(
        Move.sequence(0).equals(
          Move.choice(0, fallback(new Failure(new Named('default'))))
        )
      ).toBe(false);
      expect(Move.sequence(0).equals('sequence[0]')).toBe(false);
    });
  });
});
