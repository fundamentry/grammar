import { assert, describe, expect, it } from 'vitest';

import { Range } from '@fundamentry/range';
import { NonNegativeInteger } from '@fundamentry/scalar';

import { type Codec } from '#project/codec';
import { Rule } from '#project/rule';
import { type Node, Repetition } from '#project/tree';

import { Layout } from './Layout.js';

const DIGIT = new Rule('DIGIT', codec => codec.character(['0', '9']));

const span = (lower: number, upper: number) =>
  Range.closedOpen(NonNegativeInteger.of(lower), NonNegativeInteger.of(upper));

const parsed = <T extends Node>(codec: Codec<T>, input: string): T => {
  const result = codec.parse(input);

  assert(result.ok());

  return result.value();
};

describe('Layout', () => {
  describe('range', () => {
    it('must place the tree over its whole text', () => {
      const tree = parsed(new Rule('number', () => DIGIT.oneOrMore()), '42');

      expect(new Layout(tree).range(tree)).toEqual(span(0, 2));
    });

    it('must place each node where its text lies', () => {
      const tree = parsed(new Rule('number', () => DIGIT.oneOrMore()), '421');
      const layout = new Layout(tree);

      expect(
        DIGIT.in(tree)
          .values()
          .map(digit => layout.range(digit))
          .toArray()
      ).toEqual([span(0, 1), span(1, 2), span(2, 3)]);
    });

    it('must count code points rather than code units', () => {
      const CHARACTER = new Rule('character', codec =>
        codec.character([0x20, 0x10ffff])
      );
      const tree = parsed(new Rule('text', () => CHARACTER.oneOrMore()), '😀a');
      const layout = new Layout(tree);

      expect(
        CHARACTER.in(tree)
          .values()
          .map(character => layout.range(character))
          .toArray()
      ).toEqual([span(0, 1), span(1, 2)]);
    });

    it('must place a node without text where it would start', () => {
      const tree = parsed(
        new Rule('port', codec =>
          codec.sequence(codec.literal('h'), DIGIT.many())
        ),
        'h'
      );
      const [, digits] = tree.elements().elements();

      expect(new Layout(tree).range(digits)).toEqual(span(1, 1));
    });

    it('must refuse a node that is not in its tree', () => {
      const tree = parsed(new Rule('number', () => DIGIT.oneOrMore()), '42');

      expect(() => new Layout(tree).range(new Repetition([]))).toThrow(
        'The node is not in the tree'
      );
    });
  });
});
