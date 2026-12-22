import { assert, describe, expect, it } from 'vitest';

import { Absent } from '@fundamentry/coproduct';
import { Range } from '@fundamentry/range';
import { NonNegativeInteger } from '@fundamentry/scalar';

import { type Codec } from '#project/codec';
import { Rule } from '#project/rule';
import { type Node } from '#project/tree';

import { Edit } from './Edit.js';
import { Replacement } from './Replacement.js';

const HOST = new Rule('host', codec => codec.character(['a', 'z']).oneOrMore());

const ABEMPTY = new Rule('path-abempty', codec =>
  codec
    .sequence(codec.literal('/'), codec.character(['a', 'z']).oneOrMore())
    .many()
);

const ABSOLUTE = new Rule('path-absolute', codec =>
  codec.sequence(
    codec.literal('/'),
    codec.character(['a', 'z']).oneOrMore().optional()
  )
);

const ROOTLESS = new Rule('path-rootless', codec =>
  codec.character(['a', 'z']).oneOrMore()
);

const HIER = new Rule('hier', codec =>
  codec.choice(
    codec.sequence(codec.literal('//'), HOST, ABEMPTY),
    ABSOLUTE,
    ROOTLESS
  )
);

const URI = new Rule('uri', codec =>
  codec.sequence(codec.character(['a', 'z']), codec.literal(':'), HIER)
);

const PATHS = Rule.any(ABEMPTY, ABSOLUTE, ROOTLESS);

const parsed = <T extends Node>(codec: Codec<T>, input: string): T => {
  const result = codec.parse(input);

  assert(result.ok());

  return result.value();
};

const replaced = (input: string, text: string) => {
  const replacement = new Replacement(parsed(URI, input), PATHS, () => text);
  const [edit] = replacement.edits();

  assert(edit);

  return replacement.divergence(parsed(URI, edit.apply(input)));
};

describe('Replacement', () => {
  describe('edits', () => {
    it('must edit the text of each node of its rules', () => {
      expect(
        new Replacement(parsed(URI, 'x://h/a'), PATHS, text =>
          text.toUpperCase()
        ).edits()
      ).toEqual([
        new Edit(
          Range.closedOpen(NonNegativeInteger.of(5), NonNegativeInteger.of(7)),
          '/A'
        ),
      ]);
    });
  });

  describe('divergence', () => {
    it('must find nothing when the new text reads back as a node of its rules', () => {
      expect(replaced('x://h/a', '/b')).toEqual(new Absent());
    });

    it('must accept any of its rules, so that a path can change its form', () => {
      expect(replaced('x:a', '/b')).toEqual(new Absent());
    });

    it('must find new text that reads back as part of another rule', () => {
      expect(replaced('x:/a', '//b').map(String).getOr(undefined)).toBe(
        'Reads back as hier instead of path-absolute at [2..5)'
      );
    });

    it('must find new text that joins the text before it', () => {
      expect(replaced('x://h/a', 'b').map(String).getOr(undefined)).toBe(
        'Reads back as host instead of path-abempty at [5..6)'
      );
    });

    it('must place each replacement after the text the ones before it changed', () => {
      const PAIR = new Rule('pair', codec =>
        codec.sequence(HOST, codec.literal('='), HOST)
      );
      const replacement = new Replacement(parsed(PAIR, 'a=b'), HOST, text =>
        text.repeat(3)
      );

      expect(replacement.divergence(parsed(PAIR, 'aaa=bbb'))).toEqual(
        new Absent()
      );
    });
  });
});
