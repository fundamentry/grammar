import { assert, describe, expect, it } from 'vitest';

import { Absent, Present } from '@fundamentry/coproduct';
import { Range } from '@fundamentry/range';
import { NonNegativeInteger } from '@fundamentry/scalar';

import { type Codec } from '#project/codec';
import { Rule } from '#project/rule';
import { Choice, type Node } from '#project/tree';

import { Divergence } from './Divergence.js';

const DIGIT = new Rule('DIGIT', codec => codec.character(['0', '9']));

const LETTER = new Rule('LETTER', codec => codec.character(['a', 'z']));

const NUMBER = new Rule('number', () => DIGIT.oneOrMore());

const NAME = new Rule('name', codec => codec.choice(DIGIT, LETTER).oneOrMore());

const HOST = new Rule('host', codec => codec.choice(NUMBER, NAME));

const parsed = <T extends Node>(codec: Codec<T>, input: string): T => {
  const result = codec.parse(input);

  assert(result.ok());

  return result.value();
};

describe('Divergence', () => {
  describe('between', () => {
    it('must find nothing between trees of the same shape', () => {
      expect(
        Divergence.between(parsed(HOST, '12'), parsed(HOST, '12'))
      ).toEqual(new Absent());
    });

    it('must name the rules where the trees part', () => {
      const written = HOST.node(new Choice(1, parsed(NAME, '12')));

      expect(
        String(Divergence.between(written, parsed(HOST, '12')).getOr(undefined))
      ).toBe('Reads back as number instead of name at [0..2)');
    });

    it('must place where the trees part within the text', () => {
      const PAIR = new Rule('pair', codec =>
        codec.sequence(LETTER, codec.literal('='), HOST)
      );
      const read = parsed(PAIR, 'a=12');
      const written = PAIR.in(read)
        .to(HOST)
        .set(HOST.node(new Choice(1, parsed(NAME, '12'))));

      expect(String(Divergence.between(written, read).getOr(undefined))).toBe(
        'Reads back as number instead of name at [2..4)'
      );
    });

    it('must say only where when no rule tells the trees apart', () => {
      const TWIN = new Rule('twin', codec =>
        codec.choice(codec.literal('a'), codec.literal('a'))
      );
      const read = parsed(TWIN, 'a');
      const written = TWIN.node(new Choice(1, read.elements().value()));

      expect(String(Divergence.between(written, read).getOr(undefined))).toBe(
        'Reads back differently at [0..1)'
      );
    });
  });

  describe('within', () => {
    it('must name the deepest rule that holds the range in the tree read back', () => {
      const PAIR = new Rule('pair', codec =>
        codec.sequence(LETTER, codec.literal('='), HOST)
      );

      expect(
        String(
          Divergence.within(
            parsed(NAME, '12'),
            parsed(PAIR, 'a=12'),
            Range.closedOpen(NonNegativeInteger.of(3), NonNegativeInteger.of(4))
          )
        )
      ).toBe('Reads back as DIGIT instead of name at [3..4)');
    });

    it('must say only where when no rule holds the range', () => {
      expect(
        String(
          Divergence.within(
            parsed(NAME, '12'),
            parsed(HOST, '12'),
            Range.closedOpen(NonNegativeInteger.of(0), NonNegativeInteger.of(5))
          )
        )
      ).toBe('Reads back differently at [0..5)');
    });
  });

  describe('range', () => {
    it('must give where the trees part in the text read back', () => {
      expect(
        Divergence.between(
          HOST.node(new Choice(1, parsed(NAME, '12'))),
          parsed(HOST, '12')
        ).map(divergence => divergence.range())
      ).toEqual(
        new Present(
          Range.closedOpen(NonNegativeInteger.of(0), NonNegativeInteger.of(2))
        )
      );
    });
  });

  describe('written', () => {
    it('must name the rule that was written', () => {
      expect(
        Divergence.between(
          HOST.node(new Choice(1, parsed(NAME, '12'))),
          parsed(HOST, '12')
        ).flatMap(divergence => divergence.written())
      ).toEqual(new Present('name'));
    });

    it('must have no name when no rule was written there', () => {
      const TWIN = new Rule('twin', codec =>
        codec.choice(codec.literal('a'), codec.literal('a'))
      );
      const read = parsed(TWIN, 'a');

      expect(
        Divergence.between(
          TWIN.node(new Choice(1, read.elements().value())),
          read
        ).flatMap(divergence => divergence.written())
      ).toEqual(new Absent());
    });
  });

  describe('read', () => {
    it('must name the rule that was read back', () => {
      expect(
        Divergence.between(
          HOST.node(new Choice(1, parsed(NAME, '12'))),
          parsed(HOST, '12')
        ).flatMap(divergence => divergence.read())
      ).toEqual(new Present('number'));
    });

    it('must have no name when no rule holds the range read back', () => {
      expect(
        Divergence.within(
          parsed(NAME, '12'),
          parsed(HOST, '12'),
          Range.closedOpen(NonNegativeInteger.of(0), NonNegativeInteger.of(5))
        ).read()
      ).toEqual(new Absent());
    });
  });

  describe('equals', () => {
    const divergence = () =>
      Divergence.between(
        HOST.node(new Choice(1, parsed(NAME, '12'))),
        parsed(HOST, '12')
      ).getOr(undefined);

    it('must equal a divergence at the same place between the same rules', () => {
      expect(divergence()?.equals(divergence())).toBe(true);
    });

    it('must not equal a value that is not a divergence', () => {
      expect(divergence()?.equals(String(divergence()))).toBe(false);
    });
  });
});
