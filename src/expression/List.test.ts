import { describe, expect, it } from 'vitest';

import { PartialIso } from '@fundamentry/category';
import { Range } from '@fundamentry/range';
import { NonNegativeInteger } from '@fundamentry/scalar';

import { Named } from '#project/expectation';
import { type Character, type Node, type Repetition } from '#project/tree';

import { type Expression } from './Expression.js';
import { List } from './List.js';
import { Terminal } from './Terminal.js';

const terminal = (name: string) =>
  new Terminal(PartialIso.id<Character>(), new Named(name));

class Plain extends List<Character> {
  override head(): Expression<Character> {
    return this.element();
  }

  override separators(count: number): number {
    return count;
  }

  override opening(): Expression<Character> {
    return this.element();
  }

  override pairs(): Range<NonNegativeInteger> {
    return this.bounds();
  }

  override spread(list: Repetition<Node, Node>): Node {
    return list;
  }

  override bounded(): List<Character> {
    return this;
  }

  override rewrite(): List<Character> {
    return this;
  }
}

const visitor = new Proxy(
  {} as Expression.Visitor<Character, string, readonly unknown[]>,
  {
    get:
      (_, method) =>
      (...args: unknown[]) => [method, ...args],
  }
);

describe('List', () => {
  it('must have the element, separator, bounds and expansion it is given', () => {
    const element = terminal('an element');
    const separator = terminal('a separator');
    const bounds = Range.atLeast(NonNegativeInteger.of(0));
    const expansion = terminal('an expansion');
    const list = new Plain(element, separator, bounds, expansion);

    expect(list.element()).toBe(element);
    expect(list.separator()).toBe(separator);
    expect(list.bounds()).toBe(bounds);
    expect(list.expansion()).toBe(expansion);
  });

  it('must pair the separator with the element', () => {
    const element = terminal('an element');
    const separator = terminal('a separator');
    const list = new Plain(
      element,
      separator,
      Range.atLeast(NonNegativeInteger.of(0)),
      element
    );

    expect(list.pair()).toBe(list.pair());
    expect(list.pair().accept(visitor, 'input')).toEqual([
      'concatenation',
      [separator, element],
      'input',
    ]);
  });

  it('must visit as a list with the input', () => {
    const element = terminal('an element');
    const list = new Plain(
      element,
      element,
      Range.atLeast(NonNegativeInteger.of(0)),
      element
    );

    expect(list.accept(visitor, 'input')).toEqual(['separated', list, 'input']);
  });
});
