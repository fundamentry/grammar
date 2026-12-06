import { type PartialIso } from '@fundamentry/category';
import { type Option, type Present } from '@fundamentry/coproduct';
import { type Range } from '@fundamentry/range';
import { type Integer } from '@fundamentry/scalar';

import { type Expectation } from '#project/expectation';
import { type Node, type Nonterminal } from '#project/tree';

import { type Expression } from './Expression.js';

export namespace Fallback {
  export interface Preferred<Token, Input, Output> extends Expression.Visitor<
    Token,
    Input,
    Option<Output>
  > {
    terminal<Value extends Node>(
      conversion: PartialIso<Token, Value, unknown, string>,
      expectation: Expectation,
      input: Input
    ): Present<Output>;
  }
}

export class Fallback<
  Token,
  Input,
  Preferred,
  Output,
> implements Expression.Visitor<Token, Input, Output> {
  readonly #preferred: Fallback.Preferred<Token, Input, Preferred>;

  readonly #lift: (preferred: Preferred) => Output;

  readonly #otherwise: Expression.Composites<Token, Input, Output>;

  constructor(
    preferred: Fallback.Preferred<Token, Input, Preferred>,
    lift: (preferred: Preferred) => Output,
    otherwise: Expression.Composites<Token, Input, Output>
  ) {
    this.#preferred = preferred;
    this.#lift = lift;
    this.#otherwise = otherwise;
  }

  terminal<Value extends Node>(
    conversion: PartialIso<Token, Value, unknown, string>,
    expectation: Expectation,
    input: Input
  ): Output {
    return this.#lift(
      this.#preferred.terminal(conversion, expectation, input).value()
    );
  }

  concatenation(elements: readonly Expression<Token>[], input: Input): Output {
    return this.#prefer(this.#preferred.concatenation(elements, input), () =>
      this.#otherwise.concatenation(elements, input)
    );
  }

  alternation(
    alternatives: Expression.Alternatives<Token>,
    input: Input
  ): Output {
    return this.#prefer(this.#preferred.alternation(alternatives, input), () =>
      this.#otherwise.alternation(alternatives, input)
    );
  }

  optional(element: Expression<Token>, input: Input): Output {
    return this.#prefer(this.#preferred.optional(element, input), () =>
      this.#otherwise.optional(element, input)
    );
  }

  repetition(
    element: Expression<Token>,
    bounds: Range<Integer>,
    input: Input
  ): Output {
    return this.#prefer(
      this.#preferred.repetition(element, bounds, input),
      () => this.#otherwise.repetition(element, bounds, input)
    );
  }

  separated(
    element: Expression<Token>,
    separator: Expression<Token>,
    bounds: Range<Integer>,
    head: Expression<Token>,
    expansion: Expression<Token>,
    input: Input
  ): Output {
    return this.#prefer(
      this.#preferred.separated(
        element,
        separator,
        bounds,
        head,
        expansion,
        input
      ),
      () =>
        this.#otherwise.separated(
          element,
          separator,
          bounds,
          head,
          expansion,
          input
        )
    );
  }

  label(
    element: Expression<Token>,
    expectation: Expectation,
    input: Input
  ): Output {
    return this.#prefer(
      this.#preferred.label(element, expectation, input),
      () => this.#otherwise.label(element, expectation, input)
    );
  }

  rule(
    element: Expression<Token>,
    rule: Nonterminal.Rule<string>,
    input: Input
  ): Output {
    return this.#prefer(this.#preferred.rule(element, rule, input), () =>
      this.#otherwise.rule(element, rule, input)
    );
  }

  reference(target: () => Expression<Token>, input: Input): Output {
    return this.#prefer(this.#preferred.reference(target, input), () =>
      this.#otherwise.reference(target, input)
    );
  }

  #prefer(preferred: Option<Preferred>, otherwise: () => Output): Output {
    return preferred.match({ onPresent: this.#lift, onAbsent: otherwise });
  }
}
