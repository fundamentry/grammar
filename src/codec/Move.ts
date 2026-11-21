import { Present, type Result } from '@fundamentry/coproduct';

import { Data } from '#project/data';
import { type Node, Nonterminal } from '#project/tree';

import { Slot } from './Slot.js';
import { type Slots } from './Slots.js';
import { Steps } from './Steps.js';

export namespace Move {
  export interface Way {
    preview(node: Node): Result<Node, unknown>;

    step(slots: Slots): Steps.Step;
  }
}

export class Move extends Data {
  readonly #label: string;

  readonly #way: Move.Way;

  readonly #place?: Steps.Step;

  readonly #alternative: boolean;

  private constructor(
    label: string,
    way: Move.Way,
    place?: Steps.Step,
    alternative = false
  ) {
    super();

    this.#label = label;
    this.#way = way;
    this.#place = place;
    this.#alternative = alternative;
  }

  static rule(rule: Nonterminal.Rule<string>): Move {
    const elements = Steps.elements();

    return new Move(
      rule.name(),
      {
        preview: node =>
          new Present(node)
            .filter(
              owned => owned instanceof Nonterminal && owned.rule() === rule
            )
            .orFail(undefined)
            .flatMap(owned => elements.preview(owned)),
        step: () => elements,
      },
      elements
    );
  }

  static sequence(index: number): Move {
    return new Move(
      `sequence[${String(index)}]`,
      Move.#through(Steps.at(index))
    );
  }

  static choice(index: number, fallback: Steps.Fallback): Move {
    return new Move(
      `choice[${String(index)}]`,
      Slot.alternative(index, fallback),
      Steps.choose(index),
      true
    );
  }

  static option(fallback: Steps.Fallback): Move {
    return new Move('option', Slot.value(fallback));
  }

  preview(node: Node): Result<Node, unknown> {
    return this.#way.preview(node);
  }

  step(slots: Slots): Steps.Step {
    return this.#way.step(slots);
  }

  choose(slots: Slots): Steps.Step {
    return this.#place ?? this.#way.step(slots);
  }

  blocks(node: Node): boolean {
    return (
      !this.#way.preview(node).ok() && Boolean(this.#place?.preview(node).ok())
    );
  }

  switches(node: Node): boolean {
    return this.#alternative && this.blocks(node);
  }

  excludes(other: unknown): boolean {
    return (
      other instanceof Move &&
      this.#alternative &&
      other.#alternative &&
      !this.equals(other)
    );
  }

  static #through(step: Steps.Step): Move.Way {
    return { preview: node => step.preview(node), step: () => step };
  }

  override equals(other: unknown): boolean {
    return other instanceof Move && this.#label === other.#label;
  }

  override toString(): string {
    return this.#label;
  }
}
