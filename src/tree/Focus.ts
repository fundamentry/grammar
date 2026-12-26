import { Morphism, type Optic, Optional } from '@fundamentry/category';
import {
  Absent,
  Failure,
  type Option as Maybe,
  type Result,
  Success,
} from '@fundamentry/coproduct';
import { UnicodeScalarValue } from '@fundamentry/scalar';

import { Character } from './Character.js';
import { Loss } from './Loss.js';
import { type Node } from './Node.js';
import { Omission } from './Omission.js';
import { Option } from './Option.js';
import { Repetition } from './Repetition.js';
import { Sequence } from './Sequence.js';
import { View } from './View.js';

export class Focus<T extends Node, A> extends View<A> {
  static readonly #settled = <E>(node: Node): Result<Node, E> =>
    new Success(node);

  static readonly #unrescued = <E>(): Result<Node, Maybe<E>> =>
    new Failure(new Absent());

  readonly #tree: T;

  readonly #modify: (update: Morphism<A, A>) => T;

  private constructor(
    tree: T,
    values: () => IteratorObject<A>,
    modify: (update: Morphism<A, A>) => T
  ) {
    super(values);

    this.#tree = tree;
    this.#modify = modify;
  }

  static of<T extends Node, F extends Node>(
    tree: T,
    is: (node: Node) => node is F
  ): Focus<T, F> {
    return Focus.#root(tree).within(is);
  }

  focus<B>(
    optic: Optic<Exclude<Optic.Kind, 'traversal'>, A, B, unknown>
  ): Focus<T, B> {
    const optional = Optional.id<A>().andThen(optic);

    return new Focus(
      this.#tree,
      () =>
        this.values().flatMap(value =>
          optional.preview(value).match<readonly B[]>({
            onSuccess: part => [part],
            onFailure: () => [],
          })
        ),
      update => this.#modify(optional.modify(update))
    );
  }

  within<N extends Node, F extends Node>(
    this: Focus<T, N>,
    is: (node: Node) => node is F
  ): Focus<T, F> {
    return new Focus(
      this.#tree,
      () => this.values().flatMap(value => value.outermost(is)),
      update =>
        this.#modify(
          Morphism.of(value =>
            Focus.#rewrite(value, (node, rewrite) =>
              is(node) ? update.apply(node) : node.map(rewrite)
            )
          )
        )
    );
  }

  items(this: Focus<T, Node>): Focus<T, Node> {
    return new Focus(
      this.#tree,
      () =>
        this.values().flatMap(value =>
          value instanceof Repetition ? value.elements() : []
        ),
      update =>
        this.#modify(
          Morphism.of(value =>
            value instanceof Repetition
              ? Repetition.elements<Node, Node>()
                  .modify(
                    Morphism.of(elements =>
                      elements.map(element => update.apply(element))
                    )
                  )
                  .apply(value)
              : value
          )
        )
    );
  }

  set(value: A): T {
    return this.modify(() => value);
  }

  modify(update: (value: A) => A): T {
    return this.#modify(Morphism.of(update));
  }

  remove<E = never>(
    settle: (node: Node) => Result<Node, E> = Focus.#settled,
    rescue: (node: Node) => Result<Node, Maybe<E>> = Focus.#unrescued
  ): Result<T, Omission | Loss | E> {
    const targets = new Set<unknown>(this.values());
    const lost: Node[] = [];
    const misfits: Failure<E>[] = [];
    const unsettled = new Map<Node, Failure<E>>();

    const unremovable = (node: Node): readonly Node[] => {
      if (node instanceof Option || node instanceof Repetition) return [];

      return targets.has(node) ? [node] : node.children().flatMap(unremovable);
    };

    const omitted = unremovable(this.#tree);

    if (omitted.length > 0) return new Failure(new Omission(omitted));

    const holds = (node: Node): boolean =>
      targets.has(node) ||
      (!(node instanceof Option || node instanceof Repetition) &&
        node.children().some(holds));

    const loose = (node: Node): readonly Node[] => {
      if (targets.has(node)) return [];

      return node instanceof Option || node instanceof Repetition
        ? [node].filter(part => part.children().length > 0)
        : node.children().flatMap(loose);
    };

    const rescued = new Map<Node, Node>();

    const rescues = (node: Node): boolean => {
      const loss = loose(node);

      if (loss.length === 0) return false;

      return rescue(node).match({
        onSuccess: replacement => {
          rescued.set(node, replacement);

          return true;
        },
        onFailure: reason => {
          reason.match({
            onPresent: misfit => misfits.push(new Failure(misfit)),
            onAbsent: () => lost.push(...loss),
          });

          return false;
        },
      });
    };

    const vanished = (node: Node) => {
      const empty = String(node) === '' && unsettled.has(node);

      if (empty) for (const inner of node.nodes()) unsettled.delete(inner);

      return empty;
    };

    const emptied = (node: Option<Node>) =>
      node.value().map(vanished).getOr(false) ? new Option() : node;

    const option = (node: Option<Node>, rewrite: Node.Transform) => {
      if (targets.has(node)) return new Option();

      return node.children().some(holds) && !node.children().some(rescues)
        ? new Option()
        : emptied(node.map(rewrite));
    };

    const kept = (element: Node) => !holds(element) || rescues(element);

    const repetition = (
      node: Repetition<Node, Node>,
      rewrite: Node.Transform
    ) =>
      targets.has(node)
        ? node.filter(() => false)
        : node.filter(kept).map(rewrite);

    const removed = (node: Node, rewrite: Node.Transform) => {
      if (node instanceof Option) return option(node, rewrite);

      return node instanceof Repetition
        ? repetition(node, rewrite)
        : node.map(rewrite);
    };

    const containing = this.#holders();

    const settled = (node: Node) =>
      settle(node).match({
        onSuccess: read => read,
        onFailure: misfit => {
          unsettled.set(node, new Failure(misfit));

          return node;
        },
      });

    const rewritten = (node: Node, rewrite: Node.Transform) => {
      if (containing.has(node)) return settled(removed(node, rewrite));

      return targets.has(node) ? removed(node, rewrite) : node;
    };

    const tree = Focus.#rewrite(
      this.#tree,
      (node, rewrite) => rescued.get(node) ?? rewritten(node, rewrite)
    );

    const [misfit] = [...misfits, ...unsettled.values()];

    if (lost.length > 0) return new Failure(new Loss(lost));

    return misfit ?? new Success(tree);
  }

  prune<E = never>(
    settle: (node: Node) => Result<Node, E> = Focus.#settled,
    rescue: (node: Node) => Result<Node, Maybe<E>> = Focus.#unrescued
  ): Result<T, Omission | Loss | E> {
    const original = new Set(this.#tree.nodes());

    const emptied = (element: Node) =>
      String(element) === '' && !original.has(element);

    return this.remove(
      node =>
        settle(
          node instanceof Repetition
            ? node.filter(element => !emptied(element))
            : node
        ),
      rescue
    );
  }

  splice<E = never>(
    text: string | ((text: string) => string),
    settle: (node: Node) => Result<Node, E>
  ): Result<T, E> {
    const targets = new Set<unknown>(this.values());
    const update = typeof text === 'string' ? () => text : text;
    const raw = (node: Node) =>
      new Sequence(
        Array.from(
          update(String(node)),
          character => new Character(UnicodeScalarValue.of(character))
        )
      );
    const failures: Failure<E>[] = [];
    const containing = this.#holders();

    const tree = Focus.#rewrite(this.#tree, (node, rewrite) => {
      if (targets.has(node)) return raw(node);

      return containing.has(node)
        ? settle(node.map(rewrite)).match({
            onSuccess: read => read,
            onFailure: reason => {
              failures.push(new Failure(reason));

              return node;
            },
          })
        : node;
    });

    const [failure] = failures;

    return failure ?? new Success(tree);
  }

  #holders(): ReadonlySet<Node> {
    const targets = new Set<unknown>(this.values());

    return new Set(
      this.#tree.nodes().filter(node =>
        node
          .nodes()
          .drop(1)
          .some(inner => targets.has(inner))
      )
    );
  }

  static #root<T extends Node>(tree: T): Focus<T, Node> {
    return new Focus<T, Node>(
      tree,
      () => [tree].values(),
      update => Focus.#rewrite(tree, node => update.apply(node))
    );
  }

  static #rewrite<T extends Node>(
    tree: T,
    step: (node: Node, rewrite: Node.Transform) => Node
  ): T {
    function rewrite<N extends Node>(node: N): N;

    function rewrite(node: Node): Node {
      return step(node, rewrite);
    }

    return rewrite(tree);
  }
}
