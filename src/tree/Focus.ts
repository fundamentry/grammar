import { Morphism, type Optic, Optional } from '@fundamentry/category';
import {
  Absent,
  Failure,
  type Option as Maybe,
  type Result,
  Success,
} from '@fundamentry/coproduct';

import { Loss } from './Loss.js';
import { type Node } from './Node.js';
import { Omission } from './Omission.js';
import { Option } from './Option.js';
import { Repetition } from './Repetition.js';
import { View } from './View.js';

export class Focus<T extends Node, A> extends View<A> {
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
    settle: (node: Node) => Result<Node, E> = node => new Success(node),
    rescue: (node: Node) => Result<Node, Maybe<E>> = () =>
      new Failure(new Absent())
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

    const containing = new Set<Node>();

    const contains = (node: Node): boolean => {
      const inside = node.children().map(contains).includes(true);

      if (inside) containing.add(node);

      return inside || targets.has(node);
    };

    contains(this.#tree);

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
    settle?: (node: Node) => Result<Node, E>,
    rescue?: (node: Node) => Result<Node, Maybe<E>>
  ): Result<T, Omission | Loss | E> {
    const nodes = (node: Node): readonly Node[] => [
      node,
      ...node.children().flatMap(nodes),
    ];

    const original = new Set(nodes(this.#tree));

    const emptied = (node: Node): readonly Node[] => [
      ...(node instanceof Repetition ? node.elements() : []).filter(
        element => !original.has(element) && String(element) === ''
      ),
      ...node.children().flatMap(emptied),
    ];

    const sweep = (tree: T): Result<T, Omission | Loss | E> => {
      const items = new Set(emptied(tree));

      return items.size > 0
        ? Focus.of(tree, (node): node is Node => items.has(node))
            .remove(settle, rescue)
            .flatMap(swept =>
              String(swept) === String(tree) ? new Success(tree) : sweep(swept)
            )
        : new Success(tree);
    };

    return this.remove(settle, rescue).flatMap(sweep);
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
