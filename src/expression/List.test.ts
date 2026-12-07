import { describe, expect, it } from 'vitest';

import { PartialIso } from '@fundamentry/category';
import { Range } from '@fundamentry/range';
import { Integer } from '@fundamentry/scalar';

import { Named } from '#project/expectation';
import { type Character, type Node, Repetition } from '#project/tree';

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

  override collect(): Repetition<Node, Node> {
    return new Repetition([]);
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
    const bounds = Range.atLeast(Integer.of(0));
    const expansion = terminal('an expansion');
    const list = new Plain(element, separator, bounds, expansion);

    expect(list.element()).toBe(element);
    expect(list.separator()).toBe(separator);
    expect(list.bounds()).toBe(bounds);
    expect(list.expansion()).toBe(expansion);
  });

  it('must visit as a list with the input', () => {
    const element = terminal('an element');
    const list = new Plain(
      element,
      element,
      Range.atLeast(Integer.of(0)),
      element
    );

    expect(list.accept(visitor, 'input')).toEqual(['separated', list, 'input']);
  });
});
