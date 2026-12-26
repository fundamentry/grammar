import { assert, describe, expect, it } from 'vitest';

import { Failure, Success } from '@fundamentry/coproduct';
import { UnicodeScalarValue } from '@fundamentry/scalar';

import {
  Character,
  type Node,
  Nonterminal,
  Option,
  Sequence,
} from '#project/tree';

import { Codec } from './Codec.js';
import { preset } from './Defaults.js';
import { Displacement } from './Displacement.js';
import { type Kept } from './Kept.js';
import { Settlement } from './Settlement.js';

class Named<const Name extends string, Elements extends Node> extends Codec<
  Nonterminal<Name, Elements>
> {
  readonly #name: Name;

  constructor(
    name: Name,
    body: (codec: typeof Codec.builder) => Codec<Elements>
  ) {
    super(
      Codec.named(
        () => this,
        () => body(Codec.builder)
      )
    );

    this.#name = name;
  }

  name(): Name {
    return this.#name;
  }

  is(node: Node): node is Nonterminal<Name, Elements> {
    return node instanceof Nonterminal && node.rule() === this;
  }
}

const parsed = <T extends Node>(codec: Codec<T>, input: string) => {
  const result = codec.parse(input);

  assert(result.ok());

  return result.value();
};

const character = (value: string) =>
  new Character(UnicodeScalarValue.of(value));

const LETTERS = new Named('letters', codec =>
  codec.character(['a', 'z']).oneOrMore()
);

const DIGITS = new Named('digits', codec =>
  codec.character(['0', '9']).oneOrMore()
);

const WORD = new Named('word', codec => codec.choice(LETTERS, DIGITS));

const part = (codec: Omit<Kept.Part, typeof preset>): Kept.Part => ({
  name: () => codec.name(),
  is: node => codec.is(node),
  [preset]: () => new Map(),
});

const SOME = new Named('some', () => LETTERS.optional());

const NONE = new Named('none', codec => codec.character(['a', 'z']).times(0));

const BLANK = new Named('blank', codec => codec.choice(LETTERS, NONE));

const emptied = new Nonterminal(LETTERS, new Sequence([]));

describe('Settlement', () => {
  it('must take a node its rule still prints', () => {
    const node = parsed(LETTERS, 'ab');

    expect(new Settlement().settle(node)).toEqual(new Success(node));
  });

  it('must take a node that is not a rule', () => {
    const node = character('a');

    expect(new Settlement().settle(node)).toEqual(new Success(node));
  });

  it('must read a node its rule no longer prints', () => {
    const node = new Nonterminal(LETTERS, new Sequence([character('a')]));

    const read = new Settlement().settle(node);

    assert(read.ok());
    expect(read.value()).toEqual(parsed(LETTERS, 'a'));
  });

  it('must refuse a node its rule cannot read', () => {
    expect(new Settlement().settle(emptied).ok()).toBe(false);
  });

  it('must refuse a node of a part it does not keep', () => {
    expect(new Settlement([part(DIGITS)]).settle(emptied).ok()).toBe(false);
  });

  it('must leave a node of a part it keeps to the node that holds it', () => {
    expect(new Settlement([part(LETTERS)]).settle(emptied)).toEqual(
      new Success(emptied)
    );
  });

  it('must take what holds a left node when a kept part reads its text', () => {
    const settlement = new Settlement([part(LETTERS), part(DIGITS)]);
    const node = new Nonterminal(
      LETTERS,
      new Sequence([character('1'), character('2')])
    );

    settlement.settle(node);

    const read = settlement.settle(new Nonterminal(WORD, node));

    assert(read.ok());
    expect(
      read
        .value()
        .nodes()
        .some(held => DIGITS.is(held))
    ).toBe(true);
  });

  it('must refuse what holds a left node when no kept part reads its text', () => {
    const settlement = new Settlement([part(LETTERS)]);
    const node = new Nonterminal(
      LETTERS,
      new Sequence([character('1'), character('2')])
    );

    settlement.settle(node);

    expect(settlement.settle(new Nonterminal(WORD, node))).toEqual(
      new Failure(new Displacement('letters', '12'))
    );
  });

  it('must take what holds an emptied node when no part reads its place', () => {
    const settlement = new Settlement([part(LETTERS)]);

    settlement.settle(emptied);

    expect(
      settlement.settle(new Nonterminal(SOME, new Option(emptied)))
    ).toEqual(new Success(parsed(SOME, '')));
  });

  it('must refuse what holds an emptied node when a part it does not keep reads its place', () => {
    const settlement = new Settlement([part(LETTERS)]);

    settlement.settle(emptied);

    expect(settlement.settle(new Nonterminal(BLANK, emptied))).toEqual(
      new Failure(new Displacement('letters', ''))
    );
  });

  it('must take what holds an emptied node when a kept part reads its place', () => {
    const settlement = new Settlement([part(LETTERS), part(NONE)]);

    settlement.settle(emptied);

    expect(settlement.settle(new Nonterminal(BLANK, emptied))).toEqual(
      new Success(parsed(BLANK, ''))
    );
  });

  describe('settled', () => {
    it('must take a tree when no node is left', () => {
      const tree = parsed(WORD, 'ab');

      expect(new Settlement().settled(tree)).toEqual(new Success(tree));
    });

    it('must take a tree once what holds a left node reads it', () => {
      const settlement = new Settlement([part(LETTERS), part(DIGITS)]);
      const node = new Nonterminal(
        LETTERS,
        new Sequence([character('1'), character('2')])
      );

      settlement.settle(node);

      const read = settlement.settle(new Nonterminal(WORD, node));

      assert(read.ok());
      expect(settlement.settled(read.value())).toEqual(read);
    });

    it('must refuse a tree while a node is left for what holds it', () => {
      const settlement = new Settlement([part(LETTERS)]);
      const mismatch = LETTERS.parse('');

      settlement.settle(emptied);

      assert(!mismatch.ok());
      expect(settlement.settled(emptied)).toEqual(
        new Failure(mismatch.error())
      );
    });

    it('must refuse a tree with the mismatch of the outermost node left', () => {
      const settlement = new Settlement([part(LETTERS), part(WORD)]);
      const word = new Nonterminal(WORD, emptied);
      const mismatch = WORD.parse('');

      settlement.settle(emptied);
      settlement.settle(word);

      assert(!mismatch.ok());
      expect(settlement.settled(word)).toEqual(new Failure(mismatch.error()));
    });
  });
});
