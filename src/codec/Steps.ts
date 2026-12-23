import {
  FallibleMorphism,
  Morphism,
  Optional,
  Prism,
} from '@fundamentry/category';
import {
  Failure,
  Option as Maybe,
  Present,
  type Result,
  Success,
} from '@fundamentry/coproduct';

import { type Expectation } from '#project/expectation';
import { type Mismatch } from '#project/mismatch';
import {
  Choice,
  type Node,
  Nonterminal,
  Option,
  Repetition,
  Sequence,
} from '#project/tree';

import { type Defaults } from './Defaults.js';

export namespace Steps {
  export type Step = Optional<Node, Node, unknown>;

  export interface Fallback {
    default(presets: Defaults.Presets): Result<Node, Expectation | Mismatch>;
  }
}

export class Steps {
  static elements(): Steps.Step {
    return Optional.of(
      FallibleMorphism.of(node =>
        node instanceof Nonterminal
          ? new Success(node.elements())
          : new Failure(undefined)
      ),
      Morphism.of(update =>
        Morphism.of(node =>
          node instanceof Nonterminal
            ? new Nonterminal(node.rule(), update.apply(node.elements()))
            : node
        )
      )
    );
  }

  static at(index: number): Steps.Step {
    const sequence = (node: Node) =>
      new Present(node).filter(candidate => candidate instanceof Sequence);

    const element = (target: Sequence<readonly Node[]>) =>
      Maybe.from(target.elements().at(index));

    return Optional.of(
      FallibleMorphism.of(node =>
        sequence(node).flatMap(element).orFail(undefined)
      ),
      Morphism.of(update =>
        Morphism.of(node =>
          sequence(node)
            .flatMap(target =>
              element(target).map(
                value =>
                  new Sequence(
                    target.elements().with(index, update.apply(value))
                  )
              )
            )
            .getOr(node)
        )
      )
    );
  }

  static element(index: number): Steps.Step {
    return Optional.id<Node>()
      .andThen(Steps.repetition())
      .andThen(Repetition.at(index));
  }

  static repetition(): Prism<Node, Repetition<Node, Node>, undefined> {
    return Prism.fromPredicate(
      (node: Node): node is Repetition<Node, Node> =>
        node instanceof Repetition,
      () => undefined
    );
  }

  static listed(): Steps.Step {
    const list = (option: Option<Node>) =>
      option.value().getOr(new Repetition([]));

    const optioned = (updated: Node) =>
      updated.children().length > 0 ? new Option(updated) : new Option();

    return Optional.of(
      FallibleMorphism.of(node =>
        node instanceof Option
          ? new Success(list(node))
          : new Failure(undefined)
      ),
      Morphism.of(update =>
        Morphism.of(node =>
          node instanceof Option ? optioned(update.apply(list(node))) : node
        )
      )
    );
  }

  static choose(index: number): Steps.Step {
    return Optional.of(
      FallibleMorphism.of(node =>
        node instanceof Choice
          ? new Success(node.value())
          : new Failure(undefined)
      ),
      Morphism.of(update =>
        Morphism.of(node =>
          node instanceof Choice
            ? new Choice(index, update.apply(node.value()))
            : node
        )
      )
    );
  }
}
