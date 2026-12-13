import { Codec, members, type Union } from '#project/codec';
import { type Node, type Nonterminal } from '#project/tree';

import { select, Selection } from './Selection.js';

export abstract class Production<
  const Name extends string,
  Elements extends Node,
> extends Codec<Nonterminal<Name, Elements>> {
  abstract name(): Name;

  in<T extends Node>(tree: T): Selection<T, Nonterminal<Name, Elements>> {
    return Selection[select](tree, this);
  }

  [members](): readonly Union.Member[] {
    return [this];
  }
}
