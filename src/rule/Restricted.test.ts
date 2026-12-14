import { assert, describe, expect, expectTypeOf, it } from 'vitest';

import { Success } from '@fundamentry/coproduct';

import { CharacterSet, type Codec, members } from '#project/codec';
import { type Node } from '#project/tree';

import { Rule } from './Rule.js';

const LETTER = new Rule('letter', codec =>
  codec.character(['a', 'z'], [0xe0, 0xff])
);

const NAME = new Rule('name', () => LETTER.oneOrMore());

const HOST = new Rule('host', codec =>
  codec.sequence(codec.literal('@'), NAME)
);

const USER = new Rule('user', codec => codec.sequence(NAME, HOST.optional()));

const ASCII = [0x01, 0x7f] as const;

const parsed = <T extends Node>(codec: Codec<T>, input: string): T => {
  const result = codec.parse(input);

  assert(result.ok());

  return result.value();
};

describe('Restricted', () => {
  describe('name', () => {
    it('must be the name of the rule it restricts', () => {
      expect(USER.restricted(ASCII).name()).toBe('user');
    });
  });

  describe('rule', () => {
    it('must stand for the rule it restricts', () => {
      expect(USER.restricted(ASCII).rule()).toBe(USER);
    });
  });

  describe('restricting', () => {
    it('must restrict a grammar to its characters', () => {
      const restricting = NAME.restricted(ASCII).restricted(['@', 'm']);

      expect(restricting.restricting(USER).parse('bea@him').ok()).toBe(true);
      expect(restricting.restricting(USER).parse('bea@work').ok()).toBe(false);
      expect(restricting.restricting(USER).parse('bé').ok()).toBe(false);
    });
  });

  describe('parse', () => {
    it('must parse into nodes of the rule it restricts', () => {
      const user = parsed(USER.restricted(ASCII), 'bob@home');

      expect(USER.is(user)).toBe(true);
    });

    it('must refuse the characters it does not keep', () => {
      expect(USER.restricted(ASCII).parse('bé').ok()).toBe(false);
    });
  });

  describe('is', () => {
    it('must hold only for nodes of the rule within its characters', () => {
      const restricted = USER.restricted(ASCII);

      expect(restricted.is(parsed(USER, 'bob'))).toBe(true);
      expect(restricted.is(parsed(USER, 'bé'))).toBe(false);
      expect(restricted.is(parsed(NAME, 'bob'))).toBe(false);
    });
  });

  describe('characters', () => {
    it('must hold only the characters it keeps', () => {
      expect(USER.restricted(ASCII).characters()).toEqual(
        new CharacterSet(['@', ['a', 'z']]).ranges()
      );
    });
  });

  describe('restricted', () => {
    it('must keep only the characters both restrictions keep', () => {
      const restricted = USER.restricted(ASCII).restricted(['a', 'm']);

      expectTypeOf<Rule.Selected<typeof restricted>>().toEqualTypeOf<
        Rule.Selected<typeof USER>
      >();
      expect(restricted.parse('bad').ok()).toBe(true);
      expect(restricted.parse('bob').ok()).toBe(false);
    });
  });

  describe('members', () => {
    it('must be a member of itself', () => {
      const restricted = USER.restricted(ASCII);

      expect(restricted[members]()).toEqual([restricted]);
    });
  });

  describe('in', () => {
    it('must select within its characters', () => {
      const tree = parsed(USER, 'bob@him');
      const host = USER.restricted(ASCII).in(tree).to(HOST);

      expect(host.set('@work')).toEqual(new Success(parsed(USER, 'bob@work')));
      expect(host.set('@été').ok()).toBe(false);
    });

    it('must refuse a node outside its characters', () => {
      const tree = parsed(USER, 'bob@home');

      expect(() =>
        USER.restricted(ASCII).in(tree).to(HOST).set(parsed(HOST, '@été'))
      ).toThrow(
        new RangeError(
          "'@été' cannot take the place of /user/sequence[1]/option/host"
        )
      );
    });

    it('must insert and edit within its characters', () => {
      const tree = parsed(USER, 'bob@home');
      const letters = USER.restricted(ASCII)
        .in(tree)
        .to(HOST)
        .to(NAME)
        .elements();

      expect(letters.insert(0, 'w').map(String)).toEqual(
        new Success('bob@whome')
      );
      expect(letters.insert(0, 'é').ok()).toBe(false);
      expect(
        USER.restricted(ASCII)
          .in(tree)
          .to(HOST)
          .to(NAME)
          .edit(text => `${text}é`)
          .ok()
      ).toBe(false);
    });
  });

  describe('within', () => {
    const LIST = new Rule('list', codec =>
      codec.sequence(codec.literal('['), USER.many(), codec.literal(']'))
    );

    it('must keep the nodes it selects within its characters', () => {
      const tree = parsed(USER, 'bob@home');
      const host = USER.restricted(ASCII).in(tree).within(HOST);

      expect(host.set('@work').map(String)).toEqual(new Success('bob@work'));
      expect(host.set('@été').ok()).toBe(false);
    });

    it('must keep the nodes of a repetition within its characters', () => {
      const tree = parsed(LIST, '[bob@home]');
      const user = LIST.restricted(ASCII).in(tree).within(USER);

      expect(user.set('amy').map(String)).toEqual(new Success('[amy]'));
      expect(user.set('zoé').ok()).toBe(false);
    });

    it('must keep the nodes it selects within the characters of a restricted rule', () => {
      const tree = parsed(USER, 'bob@home');
      const host = USER.in(tree).within(HOST.restricted(ASCII));

      expect(host.set('@work').map(String)).toEqual(new Success('bob@work'));
      expect(host.set('@été').ok()).toBe(false);
    });
  });

  describe('reach', () => {
    it('must keep the place it reaches within its characters', () => {
      const tree = parsed(USER, 'bob@home');
      const host = USER.in(tree).to(HOST.restricted(ASCII));

      expect(host.set('@work').map(String)).toEqual(new Success('bob@work'));
      expect(host.set('@été').ok()).toBe(false);
      expect(() => host.set(parsed(HOST, '@été'))).toThrow(RangeError);
    });

    it('must keep the place it reaches within the characters both keep', () => {
      const tree = parsed(USER, 'bob@him');
      const host = USER.restricted(ASCII)
        .in(tree)
        .to(HOST.restricted(['@', 'm']));

      expect(host.set('@kim').map(String)).toEqual(new Success('bob@kim'));
      expect(host.set('@zoe').ok()).toBe(false);
      expect(host.set('@é').ok()).toBe(false);
    });

    it('must switch away from the place it reaches, keeping the parts', () => {
      const PATH = new Rule('path', codec =>
        codec.sequence(codec.literal('/'), LETTER.many())
      );
      const ADDRESS = new Rule('address', codec =>
        codec.choice(codec.sequence(codec.literal('//'), NAME, PATH), PATH)
      );

      const removed = ADDRESS.in(parsed(ADDRESS, '//h/p'))
        .to(NAME.restricted(ASCII))
        .keeping(PATH)
        .remove();

      assert(removed.ok());
      expect(String(removed.value())).toBe('/p');
    });

    it('must keep the parts it re-reads within its characters', () => {
      const SEGMENT = new Rule('segment', codec =>
        codec.character(['a', 'z']).many()
      );
      const ABEMPTY = new Rule('path-abempty', codec =>
        codec.sequence(codec.literal('/'), SEGMENT).many()
      );
      const ABSOLUTE = new Rule('path-absolute', codec =>
        codec.sequence(codec.literal('/'), SEGMENT)
      );
      const AUTHORITY = new Rule('authority', codec =>
        codec.character(['a', 'z']).many()
      );
      const IRI = new Rule('iri', codec =>
        codec.sequence(
          codec.literal('a:'),
          codec.choice(
            codec.sequence(codec.literal('//'), AUTHORITY, ABEMPTY),
            ABSOLUTE
          )
        )
      );

      const set = IRI.restricted(ASCII)
        .in(parsed(IRI, 'a:/b'))
        .to(AUTHORITY)
        .keeping(Rule.any(ABEMPTY, ABSOLUTE))
        .set('x');

      expect(set.map(String)).toEqual(new Success('a://x/b'));
    });

    it('must remove the place it reaches', () => {
      const tree = parsed(USER, 'bob@home');
      const removed = USER.in(tree).to(HOST.restricted(ASCII)).remove();

      assert(removed.ok());
      expect(String(removed.value())).toBe('bob');
    });
  });
});
