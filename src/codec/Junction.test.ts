import { assert, describe, expect, it, vi } from 'vitest';

import { Morphism } from '@fundamentry/category';
import { Absent, Failure, Present, Success } from '@fundamentry/coproduct';
import { UnicodeScalarValue } from '@fundamentry/scalar';

import { Named } from '#project/expectation';
import { Mismatch } from '#project/mismatch';
import {
  Character,
  Choice,
  type Node,
  Nonterminal,
  Option,
} from '#project/tree';

import { preset } from './Defaults.js';
import { Displaced } from './Displaced.js';
import { Displacement } from './Displacement.js';
import { Junction } from './Junction.js';
import { type Kept } from './Kept.js';
import { Move } from './Move.js';
import { Route } from './Route.js';
import { occurrences } from './Routing.js';
import { Slots } from './Slots.js';
import { type Steps } from './Steps.js';
import { Unbuilt } from './Unbuilt.js';

const ruleNamed = (name: string): Route.Target => {
  const rule: Route.Target = {
    name: () => name,
    is: (node: Node) => node instanceof Nonterminal && node.rule() === rule,
  };

  return rule;
};

const fallback = <T>(result: T) => ({ default: () => result });

const character = (text: string) => new Character(UnicodeScalarValue.of(text));

const FIRST = ruleNamed('first');
const SECOND = ruleNamed('second');

const among = (routes: readonly Route[]) => new Junction(routes);

const nowhere = { [occurrences]: () => [] };

const choice = (index: number) =>
  Move.choice(index, fallback(new Failure(new Named('default'))));

const optional = (target: Route.Target) =>
  Route.to(target).after(
    Move.option(fallback(new Success(new Nonterminal(target, character('a')))))
  );

const option = () =>
  Move.option(
    fallback(new Success(new Choice(1, new Nonterminal(FIRST, character('a')))))
  );

const held = (index: number) =>
  Route.to(FIRST).after(choice(index)).after(option());

const first = Route.to(FIRST).after(choice(0));
const second = Route.to(SECOND).after(choice(1));

const taken = (text: string) =>
  new Choice(0, new Nonterminal(FIRST, character(text)));

describe('Junction', () => {
  describe('optic', () => {
    it('must preview the node on the route the tree takes', () => {
      const tree = new Choice(1, new Nonterminal(SECOND, character('b')));
      const previewed = among([first, second]).optic(Slots.edit).preview(tree);

      assert(previewed.ok());
      expect(String(previewed.value())).toBe('b');
    });

    it('must preview nothing its targets do not admit', () => {
      expect(
        among([Route.to(FIRST)])
          .optic(Slots.edit)
          .preview(new Nonterminal(SECOND, character('b')))
          .ok()
      ).toBe(false);
    });

    it('must take no route whose target does not admit the node', () => {
      const replaced = new Nonterminal(SECOND, character('c'));

      expect(
        among([Route.to(FIRST), Route.to(SECOND)])
          .optic(Slots.edit)
          .set(new Nonterminal(SECOND, character('b')), replaced)
      ).toBe(replaced);
    });

    it('must preview nothing where the tree takes none of the routes', () => {
      expect(
        among([first]).optic(Slots.edit).preview(character('a')).ok()
      ).toBe(false);
    });

    it('must modify the node on the route the tree takes', () => {
      const replaced = new Nonterminal(FIRST, character('c'));

      expect(
        among([first, second])
          .optic(Slots.edit)
          .modify(Morphism.of((): Node => replaced))
          .apply(taken('a'))
      ).toEqual(new Choice(0, replaced));
    });

    it('must take the alternative of a node put in place of the one taken', () => {
      const replaced = new Nonterminal(SECOND, character('b'));

      expect(
        among([first, second])
          .optic(Slots.edit)
          .modify(Morphism.of((): Node => replaced))
          .apply(taken('a'))
      ).toEqual(new Choice(1, replaced));
    });

    it('must refuse a node that none of the alternatives admits', () => {
      const replace = among([first])
        .optic(Slots.edit)
        .modify(
          Morphism.of((): Node => new Nonterminal(SECOND, character('b')))
        );

      expect(() => replace.apply(taken('a'))).toThrow(
        new RangeError("'b' cannot take the place of /choice[0]/first")
      );
    });

    it('must leave a tree that takes none of the routes as it is', () => {
      const tree = new Choice(1, character('b'));

      expect(
        among([first])
          .optic(Slots.edit)
          .modify(Morphism.of((): Node => character('c')))
          .apply(tree)
      ).toBe(tree);
    });

    it('must create the node along the route that fits a missing place', () => {
      const created = new Nonterminal(FIRST, character('c'));

      expect(
        among([optional(FIRST)])
          .optic(Slots.edit)
          .modify(Morphism.of((): Node => created))
          .apply(new Option())
      ).toEqual(new Option(created));
    });

    it('must refuse to create a node the route does not admit', () => {
      const create = among([optional(FIRST)])
        .optic(Slots.edit)
        .modify(
          Morphism.of((): Node => new Nonterminal(SECOND, character('b')))
        );

      expect(() => create.apply(new Option())).toThrow(
        new RangeError("'b' cannot take the place of /option/first")
      );
    });

    it('must create the node along the alternative the missing place is built with', () => {
      const created = new Nonterminal(FIRST, character('c'));

      expect(
        among([held(0), held(1)])
          .optic(Slots.fill)
          .modify(Morphism.of((): Node => created))
          .apply(new Option())
      ).toEqual(new Option(new Choice(1, created)));
    });
  });

  describe('opening', () => {
    it('must open the routes that lack the same place past it', () => {
      const opened = among([held(0), held(1)]).opening(new Option());
      const built = new Choice(1, new Nonterminal(FIRST, character('a')));

      assert(opened.present());

      const [entry, rest] = opened.value();
      const previewed = rest.optic(Slots.edit).preview(built);

      expect(entry).toEqual(Route.to(FIRST).after(option()).path());
      assert(previewed.ok());
      expect(previewed.value()).toBe(built.value());
    });

    it('must open nothing where no route lacks a place', () => {
      expect(among([first, second]).opening(taken('a'))).toEqual(new Absent());
    });
  });

  describe('or', () => {
    it('must take the routes of both junctions', () => {
      const tree = new Choice(1, new Nonterminal(SECOND, character('b')));
      const previewed = among([first])
        .or(among([second]))
        .optic(Slots.edit)
        .preview(tree);

      assert(previewed.ok());
      expect(String(previewed.value())).toBe('b');
      expect(
        among([first])
          .or(among([second]))
          .targets()
      ).toEqual([FIRST, SECOND]);
    });

    it('must stay where it was opened', () => {
      const opened = among([optional(FIRST)]).opening(new Option());

      assert(opened.present());

      const [, rest] = opened.value();
      const replace = rest
        .or(among([Route.to(SECOND)]))
        .optic(Slots.edit)
        .modify(
          Morphism.of((): Node => new Nonterminal(SECOND, character('b')))
        );

      expect(() =>
        replace.apply(new Nonterminal(FIRST, character('a')))
      ).toThrow(new RangeError("'b' cannot take the place of /option/first"));
    });
  });

  describe('switching', () => {
    const THIRD = ruleNamed('third');

    const third = Route.to(THIRD).after(choice(2));

    const kept: Kept.Part = {
      name: () => 'second',
      is: (node: Node) => node instanceof Nonterminal && node.rule() === SECOND,
      [preset]: () => new Map(),
    };

    const tree = new Choice(1, new Nonterminal(SECOND, character('b')));

    const unbuilt = () => {
      throw new Unbuilt(new Named('default'));
    };

    it('must not switch without kept parts', () => {
      const create = vi.fn(() => new Success(tree));

      expect(among([first]).switching(tree, Slots.fill, create)).toEqual(
        new Absent()
      );
      expect(create).not.toHaveBeenCalled();
    });

    it('must not switch where no route meets another alternative', () => {
      const create = vi.fn(() => new Success(tree));

      expect(
        among([optional(FIRST)]).switching(
          new Option(),
          Slots.fill.keeping([]),
          create
        )
      ).toEqual(new Absent());
      expect(create).not.toHaveBeenCalled();
    });

    it('must switch along the first route that can be built', () => {
      const switched = new Choice(2, new Nonterminal(SECOND, character('b')));

      expect(
        among([first, third]).switching(
          tree,
          Slots.fill.keeping([kept]),
          route => (route === first ? unbuilt() : new Success(switched))
        )
      ).toEqual(new Present(switched));
    });

    it('must switch along another route when one loses a kept part', () => {
      const lost = new Choice(0, new Nonterminal(FIRST, character('a')));
      const switched = new Choice(2, new Nonterminal(SECOND, character('b')));

      expect(
        among([first, third]).switching(
          tree,
          Slots.fill.keeping([kept]),
          route => new Success(route === first ? lost : switched)
        )
      ).toEqual(new Present(switched));
    });

    it('must refuse to fill when no route can be built', () => {
      expect(() =>
        among([first, third]).switching(tree, Slots.fill.keeping([]), unbuilt)
      ).toThrow(new Unbuilt(new Named('default')));
    });

    it('must refuse to fill with a lost kept part over a route that cannot be built', () => {
      const lost = new Choice(2, new Nonterminal(THIRD, character('c')));

      expect(() =>
        among([first, third]).switching(
          tree,
          Slots.fill.keeping([kept]),
          route => (route === first ? unbuilt() : new Success(lost))
        )
      ).toThrow(new Displaced(new Displacement('second', 'b')));
    });

    it('must refuse to fill with refused text over a route that cannot be built', () => {
      const refused = new Mismatch(1, [new Named('third')], "' '");

      expect(() =>
        among([first, third]).switching(
          tree,
          Slots.fill.keeping([kept]),
          route => (route === first ? unbuilt() : new Failure(refused))
        )
      ).toThrow(new Unbuilt(refused));
    });

    it('must refuse to fill with a lost kept part over refused text', () => {
      const lost = new Choice(2, new Nonterminal(THIRD, character('c')));
      const refused = new Mismatch(1, [new Named('first')], "' '");

      expect(() =>
        among([first, third]).switching(
          tree,
          Slots.fill.keeping([kept]),
          route => (route === first ? new Failure(refused) : new Success(lost))
        )
      ).toThrow(new Displaced(new Displacement('second', 'b')));
    });

    it('must leave the tree as it is when editing and no route can be built', () => {
      expect(
        among([first]).switching(tree, Slots.edit.keeping([]), unbuilt)
      ).toEqual(new Present(tree));
    });

    it('must let any other error through', () => {
      const error = new Error('Oops!');

      expect(() =>
        among([first]).switching(tree, Slots.fill.keeping([]), () => {
          throw error;
        })
      ).toThrow(error);
    });
  });

  describe('removing', () => {
    const THIRD = ruleNamed('third');

    const node = (rule: Nonterminal.Rule<string>, text: string) =>
      new Nonterminal(rule, character(text));

    const choosing = (...alternatives: readonly Steps.Fallback[]) => {
      const reaching = (index: number, target: Route.Target) =>
        Route.to(target).after(
          Move.choice(
            index,
            alternatives[index] ?? fallback(new Success(node(target, 'x'))),
            alternatives
          )
        );

      return reaching;
    };

    const tree = new Choice(0, node(FIRST, 'a'));

    const keeping = (text: string): Kept.Part => ({
      name: () => 'first',
      is: (part: Node) => part instanceof Nonterminal && String(part) === text,
      [preset]: () => new Map(),
    });

    it('must not switch without kept parts', () => {
      const reaching = choosing(
        fallback(new Success(node(FIRST, 'a'))),
        fallback(new Success(node(SECOND, 'b')))
      );

      expect(among([reaching(0, FIRST)]).removing(tree, Slots.fill)).toEqual(
        new Failure(new Absent())
      );
    });

    it('must not switch where the tree lacks the place', () => {
      const reaching = choosing(
        fallback(new Success(node(FIRST, 'a'))),
        fallback(new Success(node(SECOND, 'b')))
      );

      expect(
        among([reaching(0, FIRST)]).removing(
          new Choice(1, node(SECOND, 'b')),
          Slots.fill.keeping([])
        )
      ).toEqual(new Failure(new Absent()));
    });

    it('must switch to the first other alternative without the place', () => {
      const reaching = choosing(
        fallback(new Success(node(FIRST, 'a'))),
        fallback(new Failure(new Named('default'))),
        fallback(new Success(node(FIRST, 'c'))),
        fallback(new Success(node(THIRD, 'd')))
      );

      expect(
        among([reaching(0, FIRST), reaching(2, FIRST)]).removing(
          tree,
          Slots.fill.keeping([])
        )
      ).toEqual(new Success(new Choice(3, node(THIRD, 'd'))));
    });

    it('must blame the kept part that another alternative would lose', () => {
      const reaching = choosing(
        fallback(new Success(node(FIRST, 'a'))),
        fallback(new Success(node(SECOND, 'b')))
      );

      expect(
        among([reaching(0, FIRST)]).removing(
          tree,
          Slots.fill.keeping([keeping('a')])
        )
      ).toEqual(new Failure(new Present(new Displacement('first', 'a'))));
    });

    it('must blame nothing when no other alternative can be built', () => {
      const reaching = choosing(
        fallback(new Success(node(FIRST, 'a'))),
        fallback(new Failure(new Named('default')))
      );

      expect(
        among([reaching(0, FIRST)]).removing(
          tree,
          Slots.fill.keeping([keeping('a')])
        )
      ).toEqual(new Failure(new Absent()));
    });

    it('must let any other error through', () => {
      const error = new Error('Oops!');
      const reaching = choosing(fallback(new Success(node(FIRST, 'a'))), {
        default: () => {
          throw error;
        },
      });

      expect(() =>
        among([reaching(0, FIRST)]).removing(tree, Slots.fill.keeping([]))
      ).toThrow(error);
    });
  });

  describe('required', () => {
    it('must keep routes that lead somewhere', () => {
      const junction = among([first]);

      expect(junction.required([FIRST], nowhere)).toBe(junction);
    });

    it('must refuse to lead nowhere, naming the targets', () => {
      expect(() => among([]).required([FIRST, SECOND], nowhere)).toThrow(
        new RangeError('0 routes lead to first or second')
      );
    });

    it('must point to within for targets found only where repeated', () => {
      const repeating = {
        [occurrences]: (target: Route.Target) =>
          [target].filter(found => found === SECOND),
      };

      expect(() => among([]).required([FIRST, SECOND], repeating)).toThrow(
        new RangeError(
          '0 routes lead to first or second, found only where repeated; select with within instead'
        )
      );
    });
  });

  describe('targets', () => {
    it('must list each target of its routes once', () => {
      expect(among([first, optional(FIRST), second]).targets()).toEqual([
        FIRST,
        SECOND,
      ]);
    });
  });

  describe('andThen', () => {
    const NEXT = ruleNamed('next');

    const within = (target: Nonterminal.Rule<string>) =>
      among([
        Route.to(NEXT)
          .after(Move.option(fallback(new Failure(new Named('default')))))
          .after(Move.rule(target)),
      ]);

    it('must continue each route with the routes from its target', () => {
      const found = new Nonterminal(NEXT, character('n'));
      const tree = new Choice(1, new Nonterminal(SECOND, new Option(found)));
      const previewed = among([first, second])
        .andThen(within)
        .optic(Slots.edit)
        .preview(tree);

      assert(previewed.ok());
      expect(previewed.value()).toBe(found);
    });

    it('must find nothing within a node of another rule', () => {
      const tree = new Nonterminal(
        FIRST,
        new Option(new Nonterminal(NEXT, character('n')))
      );

      expect(
        among([Route.to(SECOND)])
          .andThen(within)
          .optic(Slots.edit)
          .preview(tree)
          .ok()
      ).toBe(false);
    });

    it('must stay where it was opened', () => {
      const opened = among([optional(FIRST)]).opening(new Option());

      assert(opened.present());

      const [, rest] = opened.value();
      const replace = rest
        .andThen(target => among([Route.to(NEXT).after(Move.rule(target))]))
        .optic(Slots.edit)
        .modify(
          Morphism.of((): Node => new Nonterminal(SECOND, character('b')))
        );

      expect(() =>
        replace.apply(
          new Nonterminal(FIRST, new Nonterminal(NEXT, character('n')))
        )
      ).toThrow(
        new RangeError("'b' cannot take the place of /option/first/next")
      );
    });
  });
});
