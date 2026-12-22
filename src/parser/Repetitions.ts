import { AboveAll, type Range } from '@fundamentry/range';
import { NonNegativeInteger } from '@fundamentry/scalar';
import { type Point } from '@fundamentry/stream';

import { Cache } from '#project/cache';
import { type Node, type Repetition } from '#project/tree';

import { type Context } from './Context.js';
import { type Continuation } from './Continuation.js';
import { type Parser } from './Parser.js';
import { Spans } from './Spans.js';

export namespace Repetitions {
  export interface Path {
    push(node: Node): void;

    pop(): void;

    value(): Repetition<Node, Node>;
  }
}

export class Repetitions {
  readonly #bounds: Range<NonNegativeInteger>;

  constructor(bounds: Range<NonNegativeInteger>) {
    this.#bounds = bounds;
  }

  from<Token>(
    start: Point<Token>,
    context: Context<Token>,
    element: Parser.Parse<Token>,
    path: Repetitions.Path,
    continuation: Continuation<Token>
  ): void {
    const states = new Cache<number, Spans<Token>>(new Map());

    const state = (count: NonNegativeInteger, satisfied: boolean) =>
      satisfied && this.#bounds.upper() instanceof AboveAll
        ? Infinity
        : count.value();

    const frame = (
      rest: Point<Token>,
      count: NonNegativeInteger,
      satisfied = this.#bounds.contains(count)
    ): void => {
      const next = count.increment();
      const fits = this.#bounds.contains(next);
      const spans = states.get(state(next, fits), () => new Spans(start));

      context.schedule(() => {
        if (satisfied) continuation.succeed({ value: path.value(), rest });

        path.pop();
      });

      if (!satisfied || fits)
        element(
          rest,
          context,
          continuation.with<Node>(step => {
            if ((!satisfied || !step.rest.equals(rest)) && spans.visit(step)) {
              path.push(step.value);
              frame(step.rest, next, fits);
            }
          })
        );
    };

    frame(start, NonNegativeInteger.of(0));
  }
}
