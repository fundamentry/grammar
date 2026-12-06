import { assert, describe, expect, it } from 'vitest';

import { Prism } from '@fundamentry/category';
import { Failure, Success } from '@fundamentry/coproduct';
import { CodePoint } from '@fundamentry/scalar';

import { Mismatch } from '#project/mismatch';
import {
  Character,
  Focus,
  type Node,
  Nonterminal,
  Repetition,
} from '#project/tree';

import { Codec } from './Codec.js';
import { preset } from './Defaults.js';
import { Junction } from './Junction.js';
import { gaps, route, union } from './Routing.js';
import { Slots } from './Slots.js';
import { members, Union } from './Union.js';
import { write } from './Writer.js';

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

const member = (name: string): Union.Member => ({
  name: () => name,
  is: () => false,
  parse: () => new Failure(new Mismatch(0, [], 'nothing')),
  [route]: () => new Junction([]),
  [gaps]: () => [],
  [preset]: () => new Map(),
  [union]: targets => new Union(new Junction([]), targets.optic()),
});

const HEAD = member('head');
const ELEMENT = member('element');

const head = Exposed.rule(HEAD, build.character(['a', 'z']));
const element = Exposed.rule(ELEMENT, build.character(['a', 'z']));

const SLASH = new Character(CodePoint.of('/'));

const items = () => element.many(build.literal('/'), head).items();

const node = (rule: Union.Member, text: string) =>
  new Nonterminal(rule, new Character(CodePoint.of(text)));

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

  describe('fitted', () => {
    it('must promote a first element to the head', () => {
      const list = new Repetition(
        [node(ELEMENT, 'b'), node(ELEMENT, 'c')],
        [SLASH]
      );
      const fitted = items().fitted(list);

      assert(fitted.ok());
      expect(fitted.value()).toEqual(
        new Repetition([node(HEAD, 'b'), node(ELEMENT, 'c')], [SLASH])
      );
    });

    it('must keep a list that starts with its head', () => {
      const list = new Repetition([node(HEAD, 'a')]);

      expect(items().fitted(list)).toEqual(new Success(list));
    });

    it('must keep an empty list', () => {
      const list = new Repetition([]);

      expect(items().fitted(list)).toEqual(new Success(list));
    });

    it('must refuse a first element the head does not accept', () => {
      const fitted = items().fitted(
        new Repetition([new Nonterminal(ELEMENT, new Repetition([]))])
      );

      assert(!fitted.ok());
      expect(String(fitted.error())).toBe('Expected head, got end of input');
    });
  });

  describe('preset', () => {
    it('must preset the text of the head and the element', () => {
      expect(items()[preset]('a').size).toBe(2);
    });
  });

  describe('route', () => {
    it('must route to a target within the head or the element', () => {
      const inner = member('inner');
      const within = element.many(
        build.literal('/'),
        Exposed.rule(HEAD, Exposed.rule(inner, build.character(['a', 'z'])))
      );

      expect(within.items()[route](inner).targets()).toEqual([inner]);
      expect(items()[route](inner).targets()).toEqual([]);
    });
  });

  describe('gaps', () => {
    it('must find the gaps of the head and the element', () => {
      const inner = member('inner');
      const within = Exposed.rule(
        ELEMENT,
        build.choice(
          build.character(['0', '9']),
          Exposed.rule(inner, build.character(['a', 'z']))
        )
      ).many(build.literal('/'), head);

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
