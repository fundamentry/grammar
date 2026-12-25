import { assert, describe, expect, expectTypeOf, it, vi } from 'vitest';

import { Prism } from '@fundamentry/category';
import { Failure, Success } from '@fundamentry/coproduct';
import { RangeSet } from '@fundamentry/range';
import { UnicodeScalarValue } from '@fundamentry/scalar';

import { Named } from '#project/expectation';
import { type Expression, Reference } from '#project/expression';
import { Mismatch } from '#project/mismatch';
import {
  Character,
  Choice,
  Focus,
  type Node,
  Nonterminal,
  Option,
  Sequence,
} from '#project/tree';

import { CharacterSet } from './CharacterSet.js';
import { Codec } from './Codec.js';
import { preset } from './Defaults.js';
import { Entries, entry, narrow } from './Entries.js';
import { Found } from './Found.js';
import { type Insertion, insert, insertion } from './Insertion.js';
import { Junction } from './Junction.js';
import { Misfit } from './Misfit.js';
import { Move } from './Move.js';
import { Route } from './Route.js';
import { gaps, occurrences, route, type Routing, union } from './Routing.js';
import { Slots } from './Slots.js';
import { members, Union } from './Union.js';
import { write, Writer } from './Writer.js';

class Exposed extends Codec<Node> {
  static readonly build = Codec.builder;

  static found(target: Routing.Target): Found {
    return Exposed.holding(target, Codec.builder.character(['a', 'z']));
  }

  static holding<V extends Node>(
    target: Routing.Target,
    body: Codec<V>
  ): Found {
    return new Found(
      target,
      new Exposed(
        Codec.named(
          () => target,
          () => body
        )
      )
    );
  }
}

const fallback = <T>(result: T) => ({ default: () => result });

const character = (text: string) => new Character(UnicodeScalarValue.of(text));

const member = (name: string, accepts: RegExp): Union.Member => {
  const within = <R extends Route.Target>(target: R) =>
    Route.to(target).after(Move.rule(rule));

  const rule: Union.Member = {
    name: () => name,
    characters: () => RangeSet.empty(),
    rule: () => rule,
    restricting: grammar => grammar,
    is: (node: Node) => node instanceof Nonterminal && node.rule() === rule,
    parse: (text: string) =>
      accepts.test(text)
        ? new Success(new Nonterminal(rule, character(text)))
        : new Failure(new Mismatch(0, [new Named(name)], `'${text}'`)),
    [route]: target => new Junction([within(Exposed.found(target))]),
    [gaps]: () => [`/${name}`],
    [preset]: () => new Map(),
    [union]: targets =>
      new Union(new Junction(targets[members]().map(within)), targets.optic()),
    [occurrences]: target => [Exposed.found(target)],
    [entry]: way => Exposed.found(rule)[entry](way),
    [insertion]: index => Exposed.found(rule)[insertion](index),
  };

  return rule;
};

const FIRST = member('first', /^[ac]$/u);
const SECOND = member('second', /^[bc]$/u);
const NEXT = member('next', /^n$/u);

const among = (routes: readonly Route<Union.Member>[]) =>
  new Union(
    new Junction(routes),
    Prism.fromPredicate(
      (node: Node): node is Node => node instanceof Nonterminal,
      () => undefined
    )
  );

const choice = (index: number) =>
  Move.choice(index, fallback(new Failure(new Named('default'))));

const optional = (target: Union.Member) =>
  Route.to(target).after(
    Move.option(fallback(new Success(new Nonterminal(target, character('a')))))
  );

const first = Route.to(FIRST).after(choice(0));
const second = Route.to(SECOND).after(choice(1));

const taken = (text: string) =>
  new Choice(0, new Nonterminal(FIRST, character(text)));

const written = <A extends Node>(
  writer: Union<A>,
  tree: Node,
  update: (text: string) => string
) =>
  writer[write](
    Focus.of(tree, (node): node is Node => node instanceof Choice),
    update,
    Slots.edit
  );

describe('Union', () => {
  describe('optic', () => {
    it('must preview the member on the route the tree takes', () => {
      const tree = new Choice(1, new Nonterminal(SECOND, character('b')));
      const previewed = among([first, second]).optic(Slots.edit).preview(tree);

      assert(previewed.ok());
      expect(String(previewed.value())).toBe('b');
    });

    it('must preview nothing its witness refuses', () => {
      const witness = Prism.fromPredicate(
        (node: Node): node is Node => !(node instanceof Nonterminal),
        () => undefined
      );

      expect(
        new Union(new Junction([first]), witness)
          .optic(Slots.edit)
          .preview(taken('a'))
          .ok()
      ).toBe(false);
    });
  });

  describe('or', () => {
    it('must take the members of both unions', () => {
      const tree = new Choice(1, new Nonterminal(SECOND, character('b')));
      const previewed = among([first])
        .or(among([second]))
        .optic(Slots.edit)
        .preview(tree);

      assert(previewed.ok());
      expect(String(previewed.value())).toBe('b');
    });
  });

  describe('write', () => {
    it('must keep the member taken when it accepts the text', () => {
      const result = written(among([first, second]), taken('a'), () => 'c');

      assert(result.ok());
      expect(result.value()).toEqual(
        new Choice(0, new Nonterminal(FIRST, character('c')))
      );
    });

    it('must take an alternative member when the one taken refuses the text', () => {
      const result = written(among([first, second]), taken('a'), () => 'b');

      assert(result.ok());
      expect(result.value()).toEqual(
        new Choice(1, new Nonterminal(SECOND, character('b')))
      );
    });

    it('must hand the update the text of the member taken', () => {
      const result = written(among([first, second]), taken('a'), text =>
        text === 'a' ? 'b' : 'x'
      );

      assert(result.ok());
      expect(String(result.value())).toBe('b');
    });

    it('must report why no member accepts the text', () => {
      const result = written(among([first, second]), taken('a'), () => 'x');

      assert(!result.ok());
      expect(result.error()).toEqual(
        new Mismatch(0, [new Named('first'), new Named('second')], "'x'")
      );
    });

    it('must refuse text only a member it cannot take accepts as a misfit', () => {
      const elsewhere = Route.to(SECOND)
        .after(Move.sequence(0))
        .after(choice(1));
      const result = written(among([first, elsewhere]), taken('a'), () => 'b');

      assert(!result.ok());
      expect(result.error()).toEqual(new Misfit('second', 'b'));
    });

    it('must not take a member on a route that parts earlier', () => {
      const elsewhere = Route.to(SECOND)
        .after(Move.sequence(0))
        .after(choice(1));

      expect(
        written(among([first, elsewhere]), taken('a'), () => 'b').ok()
      ).toBe(false);
    });

    it('must leave a tree that takes none of the routes as it is', () => {
      const tree = new Choice(1, character('b'));
      const result = written(among([first]), tree, () => 'a');

      assert(result.ok());
      expect(result.value()).toBe(tree);
    });

    it('must create the member along the route that fits a missing place', () => {
      const result = among([optional(FIRST)])[write](
        Focus.of(new Option(), (node): node is Node => node instanceof Option),
        text => (text === 'a' ? 'c' : 'x'),
        Slots.edit
      );

      assert(result.ok());
      expect(result.value()).toEqual(
        new Option(new Nonterminal(FIRST, character('c')))
      );
    });

    it('must leave a missing place missing when its default text stays', () => {
      const missing = new Option();
      const result = among([optional(FIRST)])[write](
        Focus.of(missing, (node): node is Node => node instanceof Option),
        () => 'a',
        Slots.edit
      );

      assert(result.ok());
      expect(result.value()).toBe(missing);
    });

    it('must create the member from its default text when the slots fill it', () => {
      const result = among([optional(FIRST)])[write](
        Focus.of(new Option(), (node): node is Node => node instanceof Option),
        () => 'a',
        Slots.fill
      );

      assert(result.ok());
      expect(result.value()).toEqual(
        new Option(new Nonterminal(FIRST, character('a')))
      );
    });

    it('must report text the member it creates refuses', () => {
      const result = among([optional(FIRST)])[write](
        Focus.of(new Option(), (node): node is Node => node instanceof Option),
        () => 'x',
        Slots.edit
      );

      assert(!result.ok());
      expect(result.error()).toEqual(
        new Mismatch(0, [new Named('first')], "'x'")
      );
    });
  });

  describe('characters', () => {
    it('must join the characters of its members', () => {
      const holding = (name: string, from: string, to: string) => ({
        ...member(name, /^$/u),
        characters: () => new CharacterSet([[from, to]]).ranges(),
      });

      const characters = Union.of({
        [members]: () => [
          holding('first', 'a', 'c'),
          holding('second', 'x', 'z'),
        ],
        optic: () =>
          Prism.fromPredicate(
            (node: Node): node is Node => node instanceof Nonterminal,
            () => undefined
          ),
      }).characters();

      expect(characters).toEqual(
        new CharacterSet([
          ['a', 'c'],
          ['x', 'z'],
        ]).ranges()
      );
    });
  });

  describe('preset', () => {
    it('must preset the text of each of its members as one place', () => {
      const presetting = (name: string): Union.Member => {
        const expression: Expression<UnicodeScalarValue> = new Reference(
          () => expression
        );

        return {
          ...member(name, /^$/u),
          [preset]: text => new Map([[expression, { text }]]),
        };
      };

      const presets = Union.of({
        [members]: () => [presetting('first'), presetting('second')],
        optic: () =>
          Prism.fromPredicate(
            (node: Node): node is Node => node instanceof Nonterminal,
            () => undefined
          ),
      })[preset]('t');

      const [ofFirst, ofSecond] = presets.values();

      expect(presets.size).toBe(2);
      expect(ofFirst).toEqual({ text: 't' });
      expect(ofSecond).toBe(ofFirst);
    });
  });

  describe('of', () => {
    const targets = {
      [members]: () => [FIRST, SECOND],
      optic: () =>
        Prism.fromPredicate(
          (node: Node): node is Node => node instanceof Nonterminal,
          () => undefined
        ),
    };

    it('must preview whichever of the targets the node is', () => {
      const node = new Nonterminal(SECOND, character('b'));
      const previewed = Union.of(targets).optic(Slots.edit).preview(node);

      assert(previewed.ok());
      expect(previewed.value()).toBe(node);
    });

    it('must lead on from whichever of the targets the node is', () => {
      const found = new Nonterminal(NEXT, character('n'));
      const previewed = Union.of(targets)
        [route](NEXT)
        .optic(Slots.edit)
        .preview(new Nonterminal(SECOND, found));

      assert(previewed.ok());
      expect(previewed.value()).toBe(found);
    });
  });

  describe('narrowing', () => {
    const { build } = Exposed;
    const digit = build.character(['0', '9']);
    const EARLY = member('early', /^$/u);
    const ANY = member('any', /^$/u);
    const early = Exposed.holding(
      EARLY,
      build.sequence(build.character(['a', 'm']), digit)
    );
    const any = Exposed.holding(
      ANY,
      build.sequence(build.character(['a', 'z']), digit)
    );

    const pairs = (...routes: readonly Route<Union.Member>[]) =>
      new Union(
        new Junction(routes),
        Prism.fromPredicate(
          (
            node: Node
          ): node is Nonterminal<
            string,
            Sequence<readonly [Character, Character]>
          > => node instanceof Nonterminal,
          () => undefined
        )
      );

    const both = () =>
      pairs(
        Route.to<Union.Member>(early).after(choice(0)),
        Route.to<Union.Member>(any).after(choice(1))
      );

    const holding = (index: number, held: Found, text: string) => {
      const parsed = held.parse(text);

      assert(parsed.ok());

      return new Choice(index, parsed.value());
    };

    const lone = <V extends Node>(body: Codec<V>) => {
      const held = Exposed.holding(member('lone', /^$/u), body);

      return {
        union: new Union(
          new Junction([Route.to<Union.Member>(held)]),
          Prism.fromPredicate(
            (node: Node): node is Nonterminal<string, V> =>
              node instanceof Nonterminal,
            () => undefined
          )
        ),
        tree: (text: string) => {
          const parsed = held.parse(text);

          assert(parsed.ok());

          return parsed.value();
        },
      };
    };

    describe('elements', () => {
      it('must narrow each member to its elements', () => {
        const previewed = both()
          .elements()
          .optic(Slots.edit)
          .preview(holding(1, any, 'z1'));

        assert(previewed.ok());
        expect(String(previewed.value())).toBe('z1');
      });
    });

    describe('at', () => {
      it('must narrow each member to the part at the index', () => {
        const previewed = both()
          .elements()
          .at(1)
          .optic(Slots.edit)
          .preview(holding(1, any, 'z1'));

        assert(previewed.ok());
        expect(String(previewed.value())).toBe('1');
      });

      it('must write a part by the grammar of the member the tree holds', () => {
        const result = written(
          both().elements().at(0),
          holding(0, early, 'a1'),
          () => 'b'
        );

        assert(result.ok());
        expect(String(result.value())).toBe('b1');
      });

      it('must refuse a part the member the tree holds refuses', () => {
        expect(
          written(
            both().elements().at(0),
            holding(0, early, 'a1'),
            () => 'z'
          ).ok()
        ).toBe(false);
      });

      it('must take a part another member accepts where the tree holds it', () => {
        const result = written(
          both().elements().at(0),
          holding(1, any, 'a1'),
          () => 'z'
        );

        assert(result.ok());
        expect(String(result.value())).toBe('z1');
      });

      it('must type the union by the part at the index', () => {
        expectTypeOf(both().elements().at(1)).toEqualTypeOf<Union<Character>>();
      });
    });

    describe('insert', () => {
      const comma = build.literal(',');
      const earlyList = Exposed.holding(
        member('early list', /^$/u),
        build
          .list(build.character(['a', 'm']), comma, build.character(['a', 'm']))
          .many()
      );
      const anyList = Exposed.holding(
        member('any list', /^$/u),
        build
          .list(build.character(['a', 'z']), comma, build.character(['a', 'z']))
          .many()
      );

      const lists = () =>
        new Union(
          new Junction([
            Route.to<Union.Member>(earlyList).after(choice(0)),
            Route.to<Union.Member>(anyList).after(choice(1)),
          ]),
          Prism.fromPredicate(
            (node: Node): node is Nonterminal<string, Node> =>
              node instanceof Nonterminal,
            () => undefined
          )
        ).elements();

      const appended = (tree: Node, text: string) =>
        new Writer<Insertion.Site>(site =>
          site.insertion.text(site.list, text).map(list => ({ ...site, list }))
        ).write(
          lists()[insert](
            Focus.of(tree, (node): node is Node => node instanceof Choice),
            Infinity,
            Slots.fill
          )
        );

      it('must insert into the list of the member the tree holds', () => {
        const result = appended(holding(0, earlyList, 'a'), 'b');

        assert(result.ok());
        expect(String(result.value())).toBe('a,b');
      });

      it('must refuse what the list of the member the tree holds refuses', () => {
        expect(appended(holding(0, earlyList, 'a'), 'z').ok()).toBe(false);
      });

      it('must insert where the tree holds a member whose list accepts it', () => {
        const result = appended(holding(1, anyList, 'a'), 'z');

        assert(result.ok());
        expect(String(result.value())).toBe('a,z');
      });

      it('must create the member along the route that fits a missing place', () => {
        const missing = new Union(
          new Junction([
            Route.to<Union.Member>(anyList).after(
              Move.option(fallback(anyList.parse('a')))
            ),
          ]),
          Prism.fromPredicate(
            (node: Node): node is Nonterminal<string, Node> =>
              node instanceof Nonterminal,
            () => undefined
          )
        ).elements();
        const result = new Writer<Insertion.Site>(site =>
          site.insertion.text(site.list, 'b').map(list => ({ ...site, list }))
        ).write(
          missing[insert](
            Focus.of(
              new Option(),
              (node): node is Node => node instanceof Option
            ),
            Infinity,
            Slots.fill
          )
        );

        assert(result.ok());
        expect(String(result.value())).toBe('a,b');
      });

      it('must leave a node no route leads from as it is', () => {
        const update = vi.fn((site: Insertion.Site) => site);
        const tree = new Sequence([]);

        lists()
          [insert](
            Focus.of(tree, (node): node is Node => node === tree),
            0,
            Slots.fill
          )
          .modify(update);

        expect(update).not.toHaveBeenCalled();
      });

      it('must refuse members that are not lists, even where it selects nothing', () => {
        const tree = new Sequence([]);

        expect(() =>
          among([first, second])[insert](
            Focus.of(tree, (node): node is Node => node !== tree),
            0,
            Slots.fill
          )
        ).toThrow(new RangeError('Cannot insert into what is not a list'));
      });
    });

    describe('narrow', () => {
      it('must keep its place and narrow each member to the part at the index', () => {
        const tree = holding(1, any, 'z1');
        const { step, grammar } = both().elements()[narrow](Entries.part(1));
        const kept = step(Slots.edit).preview(tree);
        const previewed = grammar.optic(Slots.edit).preview(tree);

        assert(kept.ok());
        assert(previewed.ok());
        expect(kept.value()).toBe(tree);
        expect(String(previewed.value())).toBe('1');
      });
    });

    describe('alternative', () => {
      it('must narrow each member to the alternative at the index', () => {
        const { union: choosing, tree } = lone(
          build.choice(build.character(['a', 'z']), digit)
        );
        const narrowed = choosing.elements().alternative(1).optic(Slots.edit);

        expect(narrowed.preview(tree('5')).ok()).toBe(true);
        expect(narrowed.preview(tree('a')).ok()).toBe(false);
      });
    });

    describe('value', () => {
      it('must narrow each member to what its option holds', () => {
        const { union: holder, tree } = lone(digit.optional());
        const previewed = holder
          .elements()
          .value()
          .optic(Slots.edit)
          .preview(tree('5'));

        assert(previewed.ok());
        expect(String(previewed.value())).toBe('5');
      });
    });
  });

  describe('required', () => {
    it('must keep a union that leads somewhere', () => {
      const tree = new Choice(1, new Nonterminal(SECOND, character('b')));
      const previewed = among([first, second])
        .required([FIRST, SECOND], { [occurrences]: () => [] })
        .optic(Slots.edit)
        .preview(tree);

      assert(previewed.ok());
      expect(String(previewed.value())).toBe('b');
    });

    it('must refuse a union that leads nowhere, naming the targets', () => {
      expect(() =>
        among([]).required([FIRST], { [occurrences]: () => [] })
      ).toThrow(new RangeError('0 routes lead to first'));
    });
  });

  describe('removing', () => {
    it('must switch away from the member the tree takes', () => {
      const alternatives = [
        fallback(new Success(new Nonterminal(FIRST, character('a')))),
        fallback(new Success(new Nonterminal(NEXT, character('n')))),
      ];
      const reaching = Route.to(FIRST).after(
        Move.choice(
          0,
          alternatives[0] ?? fallback(new Failure(new Named('x'))),
          alternatives
        )
      );

      expect(
        new Union(
          new Junction([reaching]),
          Prism.fromPredicate(
            (node: Node): node is Node => node instanceof Nonterminal,
            () => undefined
          )
        ).removing(taken('a'), Slots.fill.keeping([]))
      ).toEqual(
        new Success(new Choice(1, new Nonterminal(NEXT, character('n'))))
      );
    });
  });

  describe('route', () => {
    it('must lead on from whichever member the tree takes', () => {
      const found = new Nonterminal(NEXT, character('n'));
      const tree = new Choice(1, new Nonterminal(SECOND, found));
      const previewed = among([first, second])
        [route](NEXT)
        .optic(Slots.edit)
        .preview(tree);

      assert(previewed.ok());
      expect(previewed.value()).toBe(found);
    });
  });

  describe('gaps', () => {
    it('must gather where each member can lack the targets, once', () => {
      expect(
        among([first, optional(FIRST), second])[gaps]({
          [members]: () => [NEXT],
        })
      ).toEqual(['/first', '/second']);
    });
  });

  describe('occurrences', () => {
    it('must find a target within each of its members', () => {
      expect(
        among([first, second])
          [occurrences](NEXT)
          .map(found => found.name())
      ).toEqual(['next', 'next']);
    });
  });

  describe('union', () => {
    it('must lead on to the targets from whichever member the tree takes', () => {
      const found = new Nonterminal(NEXT, character('n'));
      const tree = new Choice(0, new Nonterminal(FIRST, found));
      const previewed = among([first, second])
        [union]({
          [members]: () => [NEXT],
          optic: () =>
            Prism.fromPredicate(
              (node: Node): node is Node => node instanceof Nonterminal,
              () => undefined
            ),
        })
        .optic(Slots.edit)
        .preview(tree);

      assert(previewed.ok());
      expect(previewed.value()).toBe(found);
    });
  });
});
