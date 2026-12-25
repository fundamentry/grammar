import { assert, describe, expect, it } from 'vitest';

import { Morphism, Prism } from '@fundamentry/category';
import { Failure } from '@fundamentry/coproduct';
import { Range, RangeSet } from '@fundamentry/range';
import { UnicodeScalarValue } from '@fundamentry/scalar';

import { Mismatch } from '#project/mismatch';
import {
  Character,
  Focus,
  type Node,
  Nonterminal,
  Repetition,
  Sequence,
} from '#project/tree';

import { Codec } from './Codec.js';
import { preset } from './Defaults.js';
import { Entries, entry, narrow } from './Entries.js';
import { type Insertion, insert, insertion } from './Insertion.js';
import { Items } from './Items.js';
import { Junction } from './Junction.js';
import { gaps, occurrences, route, union } from './Routing.js';
import { Slots } from './Slots.js';
import { members, Union } from './Union.js';
import { write, Writer } from './Writer.js';

class Exposed extends Codec<never> {
  static readonly build = Codec.builder;

  static rule<Value extends Node>(
    target: Union.Member,
    body: Codec<Value>
  ): Codec<never> {
    return new Exposed(
      Codec.named(
        () => target,
        () => body
      )
    );
  }
}

const { build } = Exposed;

const member = (name: string): Union.Member => {
  const target: Union.Member = {
    name: () => name,
    characters: () => RangeSet.empty(),
    rule: () => target,
    restricting: grammar => grammar,
    is: () => false,
    parse: () => new Failure(new Mismatch(0, [], 'nothing')),
    [route]: () => new Junction([]),
    [gaps]: () => [],
    [preset]: () => new Map(),
    [union]: targets => new Union(new Junction([]), targets.optic()),
    [occurrences]: () => [],
    [entry]: way =>
      Exposed.rule(target, build.character(['a', 'z']))[entry](way),
    [insertion]: index =>
      Exposed.rule(target, build.character(['a', 'z']))[insertion](index),
  };

  return target;
};

const HEAD = member('head');
const ELEMENT = member('element');

const head = Exposed.rule(HEAD, build.character(['a', 'z']));
const element = Exposed.rule(ELEMENT, build.character(['a', 'z']));

const SLASH = new Character(UnicodeScalarValue.of('/'));

const items = () =>
  build.list(head, build.literal('/'), element).many().items();

const node = (rule: Union.Member, text: string) =>
  new Nonterminal(rule, new Character(UnicodeScalarValue.of(text)));

describe('Items', () => {
  describe('is', () => {
    it('must accept a head and an element', () => {
      expect(items().is(node(HEAD, 'a'))).toBe(true);
      expect(items().is(node(ELEMENT, 'a'))).toBe(true);
    });

    it('must refuse what is neither', () => {
      expect(items().is(node(member('other'), 'a'))).toBe(false);
    });
  });

  describe('optic', () => {
    it('must preview an item', () => {
      expect(items().optic().preview(node(ELEMENT, 'a')).ok()).toBe(true);
      expect(
        items()
          .optic()
          .preview(node(member('other'), 'a'))
          .ok()
      ).toBe(false);
    });
  });

  describe('narrow', () => {
    it('must step into the head and the elements by their own grammars', () => {
      const step = items()[narrow](Entries.part(0)).step(Slots.edit);
      const first = step.preview(node(HEAD, 'a'));
      const next = step.preview(node(ELEMENT, 'b'));

      assert(first.ok());
      assert(next.ok());
      expect(String(first.value())).toBe('a');
      expect(String(next.value())).toBe('b');
    });

    it('must set within the head and the elements by their own grammars', () => {
      const C = new Character(UnicodeScalarValue.of('c'));
      const step = items()[narrow](Entries.part(0)).step(Slots.edit);

      expect(
        step.modify(Morphism.of(() => C)).apply(node(ELEMENT, 'b'))
      ).toEqual(new Nonterminal(ELEMENT, C));
      expect(step.modify(Morphism.of(() => C)).apply(node(HEAD, 'a'))).toEqual(
        new Nonterminal(HEAD, C)
      );
    });

    it('must narrow to the parts of the head and the elements', () => {
      const C = new Character(UnicodeScalarValue.of('c'));

      expect(items()[narrow](Entries.part(0)).grammar.is(C)).toBe(true);
    });
  });

  describe('insert', () => {
    it('must insert into the head and the elements by their own grammars', () => {
      const letters = build
        .list(
          build.character(['a', 'z']),
          build.literal(','),
          build.character(['a', 'z'])
        )
        .many();
      const digits = build
        .list(
          build.character(['0', '9']),
          build.literal(','),
          build.character(['0', '9'])
        )
        .many();
      const first = letters.parse('a');
      const next = digits.parse('1');

      assert(first.ok());
      assert(next.ok());

      const tree = new Sequence([first.value(), next.value()]);
      const inserted = (text: (list: Node) => string) =>
        new Writer<Insertion.Site>(site =>
          site.insertion
            .text(site.list, text(site.list))
            .map(list => ({ ...site, list }))
        ).write(
          new Items(letters, digits)[insert](
            Focus.of(tree, (held): held is Node => held instanceof Repetition),
            Infinity
          )
        );
      const written = inserted(list => (letters.is(list) ? 'b' : '2'));

      assert(written.ok());
      expect(String(written.value())).toBe('a,b1,2');
      expect(inserted(() => 'b').ok()).toBe(false);
    });

    it('must refuse to insert into items that are not lists', () => {
      const letter = build.character(['a', 'z']);
      const tree = new Sequence([]);

      expect(() =>
        new Items(letter, letter)[insert](
          Focus.of(tree, (held): held is Node => held === tree),
          0
        )
      ).toThrow(new RangeError('Cannot insert into what is not a list'));
    });
  });

  describe('characters', () => {
    it('must join the characters of the head and the element', () => {
      const characters = build
        .list(
          Exposed.rule(HEAD, build.character(['a', 'f'])),
          build.literal('/'),
          Exposed.rule(ELEMENT, build.character(['x', 'z']))
        )
        .many()
        .items()
        .characters();

      expect(characters).toEqual(
        RangeSet.of(
          Range.closed(UnicodeScalarValue.of('a'), UnicodeScalarValue.of('f')),
          Range.closed(UnicodeScalarValue.of('x'), UnicodeScalarValue.of('z'))
        )
      );
    });
  });

  describe('preset', () => {
    it('must preset the text of the head and the element as one place', () => {
      const presets = items()[preset]('a');
      const [ofHead, ofElement] = presets.values();

      expect(presets.size).toBe(2);
      expect(ofHead).toEqual({ text: 'a' });
      expect(ofElement).toBe(ofHead);
    });
  });

  describe('route', () => {
    it('must route to a target within the head or the element', () => {
      const inner = member('inner');
      const within = build
        .list(
          Exposed.rule(HEAD, Exposed.rule(inner, build.character(['a', 'z']))),
          build.literal('/'),
          element
        )
        .many();

      expect(
        within
          .items()
          [route](inner)
          .targets()
          .map(target => target.name())
      ).toEqual(['inner']);
      expect(items()[route](inner).targets()).toEqual([]);
    });
  });

  describe('occurrences', () => {
    it('must find a target within the head and the element', () => {
      const inner = member('inner');
      const within = build
        .list(
          Exposed.rule(HEAD, Exposed.rule(inner, build.character(['a', 'z']))),
          build.literal('/'),
          Exposed.rule(
            ELEMENT,
            Exposed.rule(inner, build.character(['0', '9']))
          )
        )
        .many();

      expect(
        within
          .items()
          [occurrences](inner)
          .map(found => found.grammar().parse('7').ok())
      ).toEqual([false, true]);
    });
  });

  describe('gaps', () => {
    it('must find the gaps of the head and the element', () => {
      const inner = member('inner');
      const within = build
        .list(
          head,
          build.literal('/'),
          Exposed.rule(
            ELEMENT,
            build.choice(
              build.character(['0', '9']),
              Exposed.rule(inner, build.character(['a', 'z']))
            )
          )
        )
        .many();

      expect(within.items()[gaps]({ [members]: () => [inner] })).toEqual([
        '/head',
        '/element/choice[0]',
      ]);
    });
  });

  describe('union', () => {
    it('must take the members within the head or the element', () => {
      const tree = node(ELEMENT, 'a');
      const targets = {
        [members]: () => [ELEMENT],
        optic: () =>
          Prism.fromPredicate(
            (value: Node): value is Node => value instanceof Nonterminal,
            () => undefined
          ),
      };

      expect(items()[union](targets).optic(Slots.edit).preview(tree).ok()).toBe(
        true
      );
    });
  });

  describe('write', () => {
    it('must write the head with the head and an element with the element', () => {
      const tree = new Repetition(
        [node(HEAD, 'a'), node(ELEMENT, 'b')],
        [SLASH]
      );

      const written = items()[write](
        Focus.of(tree, (value): value is Node => value instanceof Nonterminal),
        text => (text === 'a' ? 'x' : 'y')
      );

      assert(written.ok());
      expect(written.value()).toEqual(
        new Repetition([node(HEAD, 'x'), node(ELEMENT, 'y')], [SLASH])
      );
    });
  });
});
