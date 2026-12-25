import { describe, expect, it } from 'vitest';

import { Absent, Present } from '@fundamentry/coproduct';
import { UnicodeScalarValue } from '@fundamentry/scalar';

import { type Expression, Reference } from '#project/expression';
import { Character, type Node, Nonterminal, Sequence } from '#project/tree';

import { preset } from './Defaults.js';
import { Displacement } from './Displacement.js';
import { Kept } from './Kept.js';

const character = (text: string) => new Character(UnicodeScalarValue.of(text));

const PATH = { name: () => 'path' };

const expression: Expression<UnicodeScalarValue> = new Reference(
  () => expression
);

const path: Kept.Part = {
  name: () => 'path',
  is: (node: Node) => node instanceof Nonterminal && node.rule() === PATH,
  [preset]: text => new Map([[expression, { text }]]),
};

const holding = (...texts: readonly string[]) =>
  new Sequence(
    texts.map(
      text => new Nonterminal(PATH, new Sequence(Array.from(text, character)))
    )
  );

describe('Kept', () => {
  describe('presets', () => {
    it('must preset each part to its text in the holder', () => {
      expect(new Kept([path], holding('/p')).presets()).toEqual(
        new Map([[expression, { text: '/p' }]])
      );
    });

    it('must keep the first node of a part', () => {
      expect(new Kept([path], holding('/p', '/q')).presets()).toEqual(
        new Map([[expression, { text: '/p' }]])
      );
    });

    it('must preset nothing for a part the holder lacks', () => {
      expect(new Kept([path], holding()).presets()).toEqual(new Map());
    });
  });

  describe('lost', () => {
    it('must lose nothing when each part reads back with its text', () => {
      expect(new Kept([path], holding('/p')).lost(holding('/p'))).toEqual(
        new Absent()
      );
    });

    it('must name a part that reads back with other text', () => {
      expect(new Kept([path], holding('/p')).lost(holding('/q'))).toEqual(
        new Present(new Displacement('path', '/p'))
      );
    });

    it('must name a part that no longer reads back', () => {
      expect(new Kept([path], holding('/p')).lost(holding())).toEqual(
        new Present(new Displacement('path', '/p'))
      );
    });

    it('must lose nothing of a part it never kept', () => {
      expect(new Kept([path], holding()).lost(holding())).toEqual(new Absent());
    });
  });
});
