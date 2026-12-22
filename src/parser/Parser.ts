import { Option as Maybe, type Result } from '@fundamentry/coproduct';
import { type Range } from '@fundamentry/range';
import { NonNegativeInteger } from '@fundamentry/scalar';
import { type Point } from '@fundamentry/stream';

import { Cache } from '#project/cache';
import { EndOfInput, type Expectation, Named } from '#project/expectation';
import { type Expression, Fallback, Productivity } from '#project/expression';
import { type Mismatch } from '#project/mismatch';
import {
  type Node,
  Nonterminal,
  Option,
  Repetition,
  Sequence,
} from '#project/tree';

import { Alternatives } from './Alternatives.js';
import { Chain } from './Chain.js';
import { type Column } from './Column.js';
import { Context } from './Context.js';
import { type Continuation } from './Continuation.js';
import { Elements } from './Elements.js';
import { Frontier } from './Frontier.js';
import { LeftCorners } from './LeftCorners.js';
import { Pairs } from './Pairs.js';
import { Repetitions } from './Repetitions.js';
import { Singles } from './Singles.js';
import { Spans } from './Spans.js';

export namespace Parser {
  export type Parse<in out Token> = (
    point: Point<Token>,
    context: Context<Token>,
    continuation: Continuation<Token>
  ) => void;

  export interface Compiled<in out Token> {
    readonly parse: Parse<Token>;
    readonly starts: (token?: Token) => boolean;
    readonly nullable: boolean;
    readonly expected: readonly Expectation[];
    readonly alternatives?: Alternatives<Token>;
  }

  export type Draft<Token> = Omit<Compiled<Token>, 'nullable'>;

  export type Parsed = Result<Node, Mismatch>;
}

export class Parser<in out Token> implements Expression.Composites<
  Token,
  undefined,
  Parser.Draft<Token>
> {
  readonly #compiled = new Cache<Expression<Token>, Parser.Compiled<Token>>(
    new Map()
  );

  readonly #rules = new Cache<Expression<Token>, Column.Rule<Token>>(new Map());

  readonly #visitor = new Fallback(new Singles<Token>(), Parser.#single, this);

  readonly #corners: LeftCorners<Token>;

  readonly #productivity: Productivity<Token>;

  readonly #root: Parser.Compiled<Token>;

  constructor(expression: Expression<Token>) {
    this.#corners = new LeftCorners(expression);
    this.#productivity = new Productivity(expression);
    this.#root = this.#compile(expression);
  }

  parse(start: Point<Token>): Parser.Parsed {
    return Context.run(start, (point, context, continuation) =>
      this.#root.parse(
        point,
        context,
        continuation.with(step => {
          if (step.rest.isAtEnd()) continuation.succeed(step);
          else context.fail(Frontier.expected(step.rest, new EndOfInput()));
        })
      )
    );
  }

  concatenation(elements: readonly Expression<Token>[]): Parser.Draft<Token> {
    const compiled = elements.map(element => this.#compile(element));

    const boundary = compiled.findIndex(({ nullable }) => !nullable);
    const leading =
      boundary === -1 ? compiled : compiled.slice(0, boundary + 1);

    return {
      parse: Parser.#preferred((point, context, continuation) => {
        const proceed = (
          index: number,
          prefix: Chain<Node>,
          rest: Point<Token>
        ): void => {
          const element = compiled[index];

          if (element)
            element.parse(
              rest,
              context,
              continuation.with(step =>
                proceed(index + 1, prefix.append(step.value), step.rest)
              )
            );
          else
            context.succeed(continuation, [
              {
                value: new Sequence(prefix.toArray()),
                rest,
              },
            ]);
        };

        proceed(0, Chain.empty(), point);
      }),
      starts: token => leading.some(element => element.starts(token)),
      expected: leading.flatMap(({ expected }) => expected),
    };
  }

  alternation(
    alternatives: Expression.Alternatives<Token>
  ): Parser.Draft<Token> {
    const compiled = Alternatives.of(
      alternatives.map(alternative => this.#compile(alternative))
    );

    return {
      parse: Parser.#preferred((point, context, continuation) =>
        compiled.from(point, context, continuation)
      ),
      starts: token => compiled.starts(token),
      expected: compiled.expected(),
      alternatives: compiled,
    };
  }

  optional(element: Expression<Token>): Parser.Draft<Token> {
    const { parse, starts, expected } = this.#compile(element);

    return {
      parse: Parser.#preferred((point, context, continuation) => {
        context.succeed(continuation, [{ value: new Option(), rest: point }]);
        parse(
          point,
          context,
          continuation.map((value: Node) => new Option(value))
        );
      }),
      starts,
      expected,
    };
  }

  repetition(
    element: Expression<Token>,
    bounds: Range<NonNegativeInteger>
  ): Parser.Draft<Token> {
    const { parse, starts, expected } = this.#compile(element);

    const repetitions = new Repetitions(bounds);
    const iterates =
      !bounds.contains(NonNegativeInteger.of(0)) ||
      bounds.contains(NonNegativeInteger.of(1));

    return {
      parse: Parser.#preferred((point, context, continuation) =>
        repetitions.from(point, context, parse, new Elements(), continuation)
      ),
      starts: token => iterates && starts(token),
      expected: iterates ? expected : [],
    };
  }

  separated(list: Expression.List<Token>): Parser.Draft<Token> {
    const { starts, expected } = this.#compile(list.expansion());
    const opening = this.#compile(list.opening());
    const pair = this.#compile(list.pair());
    const repetitions = new Repetitions(list.pairs());
    const empty = [new Repetition([])].filter(() =>
      list.bounds().contains(NonNegativeInteger.of(0))
    );

    return {
      parse: Parser.#preferred((point, context, continuation) => {
        context.succeed(
          continuation,
          empty.map(value => ({ value, rest: point }))
        );
        opening.parse(
          point,
          context,
          continuation.with(({ value, rest }) =>
            repetitions.from(
              rest,
              context,
              pair.parse,
              new Pairs(value.children()),
              continuation
            )
          )
        );
      }),
      starts,
      expected,
    };
  }

  label(
    element: Expression<Token>,
    expectation: Expectation
  ): Parser.Draft<Token> {
    const { parse, starts } = this.#compile(element);

    return {
      parse: Parser.#preferred((point, context, continuation) =>
        parse(point, context, continuation.labelled(point, expectation))
      ),
      starts,
      expected: this.#expected(element, expectation),
    };
  }

  rule(
    element: Expression<Token>,
    rule: Nonterminal.Rule<string>
  ): Parser.Draft<Token> {
    const { parse, starts } = this.#compile(element);
    const expectation = new Named(rule.name());

    return {
      parse: (point, context, continuation) =>
        parse(
          point,
          context,
          continuation
            .labelled(point, expectation)
            .map((value: Node) => new Nonterminal(rule, value))
        ),
      starts,
      expected: this.#expected(element, expectation),
    };
  }

  reference(target: () => Expression<Token>): Parser.Draft<Token> {
    const rule = () =>
      this.#rules.get(target(), expression => ({
        expression,
        parse: (point, context, continuation) =>
          this.#compile(expression).parse(point, context, continuation),
        corners: this.#corners.of(expression).corners,
      }));

    return {
      parse: (point, context: Context<Token>, continuation) =>
        context.recall(rule(), point, continuation),
      starts: () => true,
      expected: [],
    };
  }

  #compile(expression: Expression<Token>): Parser.Compiled<Token> {
    return this.#compiled.get(expression, () => ({
      ...expression.accept(this.#visitor, undefined),
      nullable: this.#corners.of(expression).nullable,
    }));
  }

  #expected(
    element: Expression<Token>,
    expectation: Expectation
  ): readonly Expectation[] {
    return [expectation].filter(() => this.#productivity.holds(element));
  }

  static #single<Token>({
    match,
    expected,
  }: Singles.Single<Token>): Parser.Draft<Token> {
    return {
      parse: (point, context, continuation) =>
        Maybe.from(point.step())
          .flatMap(({ value, rest }) =>
            match(value).map(node => ({ value: node, rest }))
          )
          .match({
            onPresent: step => context.succeed(continuation, [step]),
            onAbsent: () =>
              context.fail(
                continuation.relabel(Frontier.expected(point, ...expected))
              ),
          }),
      starts: token => Maybe.from(token).flatMap(match).present(),
      expected,
    };
  }

  static #preferred<Token>(parse: Parser.Parse<Token>): Parser.Parse<Token> {
    return (point, context, continuation) => {
      const spans = new Spans(point);

      parse(
        point,
        context,
        continuation.with(step => {
          if (spans.visit(step)) continuation.succeed(step);
        })
      );
    };
  }
}
