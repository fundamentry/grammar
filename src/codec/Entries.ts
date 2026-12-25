import { Present, type Result, Success } from '@fundamentry/coproduct';
import { type UnicodeScalarValue } from '@fundamentry/scalar';

import { type Expression } from '#project/expression';
import { type Node, type Nonterminal, type Repetition } from '#project/tree';

import { Emptiable } from './Emptiable.js';
import { type Insertion, insertion } from './Insertion.js';
import { Move } from './Move.js';
import { Parts } from './Parts.js';
import { type Slots } from './Slots.js';
import { type Steps } from './Steps.js';

export const entry: unique symbol = Symbol('entry');

export const narrow: unique symbol = Symbol('narrow');

export namespace Entries {
  export interface Fallback extends Steps.Fallback {
    [insertion](index: number): Insertion;
  }

  export type Fallbacks = (
    expression: Expression<UnicodeScalarValue>
  ) => Fallback;

  export type Entry = readonly [
    Move,
    Expression<UnicodeScalarValue>,
    (readonly Expression<UnicodeScalarValue>[])?,
  ];

  export type Way = (
    entries: Entries,
    expression: Expression<UnicodeScalarValue>
  ) => Entry;

  export interface Narrowed<H> {
    readonly step: (slots: Slots) => Steps.Step;

    readonly grammar: H;
  }
}

export class Entries implements Expression.Visitor<
  UnicodeScalarValue,
  undefined,
  readonly Entries.Entry[]
> {
  readonly #fallbacks: Entries.Fallbacks;

  constructor(fallbacks: Entries.Fallbacks) {
    this.#fallbacks = fallbacks;
  }

  static part(index: number): Entries.Way {
    return (entries, expression) => entries.at(expression, index);
  }

  static item(index: number): Entries.Way {
    return (entries, expression) => entries.item(expression, index);
  }

  static list(): Entries.Way {
    return (entries, expression) => entries.listed(expression);
  }

  from(expression: Expression<UnicodeScalarValue>): readonly Entries.Entry[] {
    return expression.accept(this, undefined);
  }

  at(expression: Expression<UnicodeScalarValue>, index: number): Entries.Entry {
    const found = this.from(expression)[index];

    if (!found) throw new RangeError(`No entry at ${String(index)}`);

    return found;
  }

  item(
    expression: Expression<UnicodeScalarValue>,
    index: number
  ): Entries.Entry {
    const parts = new Parts(expression);
    const [head] = parts.from(2);
    const heads = head ? [head] : [];

    const grow = this.#growing(expression, index);

    return index === 0 && head
      ? [Move.element(index, grow), head]
      : [Move.element(index, grow), parts.at(0), heads.filter(() => index < 0)];
  }

  #growing(
    expression: Expression<UnicodeScalarValue>,
    index: number
  ): Move.Growth {
    return (list, slots) =>
      new Present(list)
        .filter(() => [-1, list.elements().length].includes(index))
        .match<Result<Repetition<Node, Node>, Slots.Reason>>({
          onPresent: () =>
            slots.default({
              default: presets =>
                this.#fallbacks(expression)
                  [insertion](Infinity)
                  .default(list, presets),
            }),
          onAbsent: () => new Success(list),
        });
  }

  listed(expression: Expression<UnicodeScalarValue>): Entries.Entry {
    return [
      Move.listed(),
      new Parts(expression).at(0).accept(new Emptiable(), undefined),
    ];
  }

  terminal(): readonly Entries.Entry[] {
    return [];
  }

  concatenation(
    elements: readonly Expression<UnicodeScalarValue>[]
  ): readonly Entries.Entry[] {
    return elements.map((element, index) => [Move.sequence(index), element]);
  }

  alternation(
    alternatives: Expression.Alternatives<UnicodeScalarValue>
  ): readonly Entries.Entry[] {
    const fallbacks = alternatives.map(other => this.#fallbacks(other));

    return alternatives.map((alternative, index) => [
      Move.choice(index, this.#fallbacks(alternative), fallbacks),
      alternative,
    ]);
  }

  optional(element: Expression<UnicodeScalarValue>): readonly Entries.Entry[] {
    return [[Move.option(this.#fallbacks(element)), element]];
  }

  repetition(): readonly Entries.Entry[] {
    return [];
  }

  separated(): readonly Entries.Entry[] {
    return [];
  }

  label(element: Expression<UnicodeScalarValue>): readonly Entries.Entry[] {
    return this.from(element);
  }

  rule(
    element: Expression<UnicodeScalarValue>,
    rule: Nonterminal.Rule<string>
  ): readonly Entries.Entry[] {
    return [[Move.rule(rule), element]];
  }

  reference(
    target: () => Expression<UnicodeScalarValue>
  ): readonly Entries.Entry[] {
    return this.from(target());
  }
}
