import { assert, describe, expect, expectTypeOf, it } from 'vitest';

import {
  Absent,
  Failure,
  type Option as Maybe,
  Present,
  type Result,
  Success,
} from '@fundamentry/coproduct';
import { UnicodeScalarValue } from '@fundamentry/scalar';

import { Character } from './Character.js';
import { Focus } from './Focus.js';
import { Loss } from './Loss.js';
import { Node } from './Node.js';
import { Nonterminal } from './Nonterminal.js';
import { Omission } from './Omission.js';
import { Option } from './Option.js';
import { Repetition } from './Repetition.js';
import { Sequence } from './Sequence.js';

const removed = <T>(result: Result<T, unknown>) => {
  assert(result.ok());

  return result.value();
};

const A = new Character(UnicodeScalarValue.of('a'));
const B = new Character(UnicodeScalarValue.of('b'));

const DIGIT = { name: (): 'DIGIT' => 'DIGIT' };

type Digit = Nonterminal<'DIGIT', Node>;

const isDigit = (node: Node): node is Digit =>
  node instanceof Nonterminal && node.rule() === DIGIT;

const digit = (elements: Node): Digit => new Nonterminal(DIGIT, elements);

const PAIR = { name: (): 'pair' => 'pair' };

type Pair = Nonterminal<'pair', Node>;

const isPair = (node: Node): node is Pair =>
  node instanceof Nonterminal && node.rule() === PAIR;

const pair = (elements: Node): Pair => new Nonterminal(PAIR, elements);

class Unexplored extends Node {
  override map(): Node {
    return this;
  }

  override children(): readonly Node[] {
    throw new Error('Children were explored');
  }

  override equals(other: unknown): boolean {
    return other === this;
  }

  override toString(): string {
    return '?';
  }
}

describe('Focus', () => {
  describe('values', () => {
    it('must yield the outermost focused nodes in document order', () => {
      const first = digit(digit(A));
      const second = digit(B);

      expect(
        Focus.of(new Sequence([first, new Option(second)]), isDigit)
          .values()
          .toArray()
      ).toEqual([first, second]);
    });

    it('must yield nothing when no node is focused', () => {
      expect(
        Focus.of(new Sequence([A, B]), isDigit)
          .values()
          .toArray()
      ).toEqual([]);
    });

    it('must explore the tree only as far as the values pulled', () => {
      const first = digit(A);
      const values = Focus.of(
        new Sequence([first, new Unexplored()]),
        isDigit
      ).values();

      expect(values.next().value).toBe(first);
      expect(() => values.next()).toThrow('Children were explored');
    });
  });

  describe('iterator', () => {
    it('must iterate over the values', () => {
      const first = digit(A);
      const second = digit(B);

      expect([...Focus.of(new Sequence([first, A, second]), isDigit)]).toEqual([
        first,
        second,
      ]);
    });
  });

  describe('map', () => {
    it('must project each value', () => {
      expect(
        Focus.of(new Sequence([digit(A), digit(B)]), isDigit)
          .map(String)
          .values()
          .toArray()
      ).toEqual(['a', 'b']);
    });
  });

  describe('find', () => {
    it('must find the first focused node', () => {
      const first = digit(A);

      expect(Focus.of(new Sequence([first, digit(B)]), isDigit).find()).toEqual(
        new Present(first)
      );
    });

    it('must find nothing when no node is focused', () => {
      expect(Focus.of(new Sequence([A]), isDigit).find()).toEqual(new Absent());
    });
  });

  describe('set', () => {
    it('must replace every focused node', () => {
      const replacement = digit(B);

      expect(
        Focus.of(new Sequence([digit(A), A, digit(A)]), isDigit).set(
          replacement
        )
      ).toEqual(new Sequence([replacement, A, replacement]));
    });

    it('must replace the tree itself when it is focused', () => {
      const replacement = digit(B);

      expect(Focus.of(digit(A), isDigit).set(replacement)).toBe(replacement);
    });

    it('must leave the original tree as it was', () => {
      const tree = new Sequence([digit(A)]);

      Focus.of(tree, isDigit).set(digit(B));

      expect(tree).toEqual(new Sequence([digit(A)]));
    });

    it('must return a tree of the type it was given', () => {
      const tree = new Sequence([digit(A), A] as const);

      expectTypeOf(Focus.of(tree, isDigit).set(digit(B))).toEqualTypeOf<
        Sequence<readonly [Digit, Character]>
      >();
    });
  });

  describe('modify', () => {
    it('must hand each outermost focused node to the update as found', () => {
      const outer = digit(digit(A));
      const updated: Node[] = [];

      Focus.of(new Sequence([outer]), isDigit).modify(node => {
        updated.push(node);

        return node;
      });

      expect(updated).toEqual([outer]);
    });

    it('must keep what the update returns', () => {
      expect(
        Focus.of(new Sequence([digit(A)]), isDigit).modify(() => digit(B))
      ).toEqual(new Sequence([digit(B)]));
    });
  });

  describe('items', () => {
    it('must focus every element of the focused repetitions', () => {
      const tree = new Sequence([new Repetition([digit(A), digit(B)], [A])]);

      expect(
        Focus.of(tree, (node): node is Node => node instanceof Repetition)
          .items()
          .values()
          .toArray()
      ).toEqual([digit(A), digit(B)]);
    });

    it('must focus nothing of a node that is no repetition', () => {
      expect(
        Focus.of(digit(A), (node): node is Node => isDigit(node))
          .items()
          .values()
          .toArray()
      ).toEqual([]);
    });

    it('must modify every element and keep the separators', () => {
      const tree = new Repetition([digit(A), digit(B)], [A]);

      expect(
        Focus.of(tree, (node): node is Node => node instanceof Repetition)
          .items()
          .modify(() => digit(A))
      ).toEqual(new Repetition([digit(A), digit(A)], [A]));
    });

    it('must keep the separators before each element', () => {
      const tree = new Repetition([digit(A)], [B]);

      expect(
        Focus.of(tree, (node): node is Node => node instanceof Repetition)
          .items()
          .modify(() => digit(B))
      ).toEqual(new Repetition([digit(B)], [B]));
    });

    it('must leave a node that is no repetition as it is', () => {
      const tree = digit(A);

      expect(
        Focus.of(tree, (node): node is Node => isDigit(node))
          .items()
          .modify(() => digit(B))
      ).toBe(tree);
    });
  });

  describe('remove', () => {
    const isFirst = (node: Node): node is Digit =>
      isDigit(node) && node.equals(digit(A));

    it('must settle each node that held what it removed, the innermost first', () => {
      const tree = pair(
        new Sequence([new Repetition([digit(A), digit(B)], [A])])
      );
      const settled: string[] = [];

      removed(
        Focus.of(tree, isFirst).remove(node => {
          settled.push(String(node));

          return new Success(node);
        })
      );

      expect(settled).toEqual(['b', 'b', 'b']);
    });

    it('must keep the nodes that hold nothing it removes as they are', () => {
      const untouched = new Sequence([digit(B)]);
      const tree = new Sequence([
        new Repetition([digit(A), untouched], [A]),
        new Option(untouched),
      ]);
      const [repetition, option] = removed(
        Focus.of(tree, isFirst).remove()
      ).elements();

      expect(repetition?.children().at(0)).toBe(untouched);
      expect(option).toBe(tree.elements()[1]);
    });

    it('must take the node it settles to', () => {
      const tree = new Sequence([new Repetition([digit(A), digit(B)], [A])]);

      expect(
        removed(
          Focus.of(tree, isFirst).remove(
            node => new Success(node instanceof Sequence ? pair(node) : node)
          )
        )
      ).toEqual(pair(new Sequence([new Repetition([digit(B)], [])])));
    });

    it('must refuse a removal that leaves a node unsettled', () => {
      const tree = new Sequence([new Repetition([digit(A), digit(B)], [A])]);

      expect(
        Focus.of(tree, isFirst).remove(() => new Failure('unsettled'))
      ).toEqual(new Failure('unsettled'));
    });

    describe('a part it empties and cannot settle', () => {
      const unsettledPair = (node: Node) =>
        isPair(node) ? new Failure('unsettled') : new Success(node);

      it('must make the option that holds it absent', () => {
        const tree = new Sequence([
          A,
          new Option(pair(new Repetition([digit(A)], []))),
        ]);

        expect(removed(Focus.of(tree, isDigit).remove(unsettledPair))).toEqual(
          new Sequence([A, new Option()])
        );
      });

      it('must make the option absent along with the parts within it', () => {
        const tree = new Option(pair(pair(new Repetition([digit(A)], []))));

        expect(removed(Focus.of(tree, isDigit).remove(unsettledPair))).toEqual(
          new Option()
        );
      });

      it('must refuse it where no option holds it', () => {
        const tree = new Sequence([A, pair(new Repetition([digit(A)], []))]);

        expect(Focus.of(tree, isDigit).remove(unsettledPair)).toEqual(
          new Failure('unsettled')
        );
      });

      it('must refuse it as an element of a repetition', () => {
        const tree = new Repetition([
          pair(new Repetition([digit(A)], [])),
          pair(new Repetition([digit(B)], [])),
        ]);

        expect(Focus.of(tree, isFirst).remove(unsettledPair)).toEqual(
          new Failure('unsettled')
        );
      });

      it('must refuse what it cannot settle while it holds content', () => {
        const tree = new Option(
          pair(new Repetition([digit(A), digit(B)], [A]))
        );

        expect(Focus.of(tree, isFirst).remove(unsettledPair)).toEqual(
          new Failure('unsettled')
        );
      });
    });

    it('must not settle a node that held nothing it removed', () => {
      const tree = new Sequence([
        new Repetition([A], []),
        new Option(digit(B)),
      ]);
      const settled: Node[] = [];

      removed(
        Focus.of(tree, isDigit).remove(node => {
          settled.push(node);

          return new Success(node);
        })
      );

      expect(settled).toEqual([
        new Option(),
        new Sequence([new Repetition([A], []), new Option()]),
      ]);
    });

    it('must make absent the option that holds a focused node', () => {
      expect(
        removed(
          Focus.of(
            new Sequence([A, new Option(new Sequence([B, digit(A)]))]),
            isDigit
          ).remove()
        )
      ).toEqual(new Sequence([A, new Option()]));
    });

    it('must make absent a focused option itself', () => {
      expect(
        removed(
          Focus.of(new Sequence([digit(new Option(A))]), isDigit)
            .focus(Nonterminal.elements())
            .remove()
        )
      ).toEqual(new Sequence([digit(new Option())]));
    });

    it('must make absent only the innermost option', () => {
      expect(
        removed(
          Focus.of(
            new Option(new Sequence([A, new Option(digit(B))])),
            isDigit
          ).remove()
        )
      ).toEqual(new Option(new Sequence([A, new Option()])));
    });

    it('must remove the elements of a repetition that hold a focused node', () => {
      expect(
        removed(
          Focus.of(
            new Repetition([
              new Sequence([A, digit(A)]),
              new Sequence([A]),
              digit(B),
            ]),
            isDigit
          ).remove()
        )
      ).toEqual(new Repetition([new Sequence([A])]));
    });

    it('must remove the separator of an element it removes', () => {
      expect(
        removed(
          Focus.of(
            new Repetition([digit(A), B, digit(B)], [A, B]),
            isDigit
          ).remove()
        )
      ).toEqual(new Repetition([B], []));
    });

    it('must empty a focused repetition itself', () => {
      expect(
        removed(
          Focus.of(new Sequence([digit(new Repetition([A, B]))]), isDigit)
            .focus(Nonterminal.elements())
            .remove()
        )
      ).toEqual(new Sequence([digit(new Repetition([]))]));
    });

    it('must remove from the innermost of an option and a repetition', () => {
      expect(
        removed(
          Focus.of(new Option(new Repetition([digit(A), A])), isDigit).remove()
        )
      ).toEqual(new Option(new Repetition([A])));
      expect(
        removed(
          Focus.of(new Repetition([new Option(digit(A)), A]), isDigit).remove()
        )
      ).toEqual(new Repetition([new Option(), A]));
    });

    it('must refuse to remove a focused node no option holds', () => {
      const result = Focus.of(new Sequence([digit(A)]), isDigit).remove();

      assert(!result.ok());
      expect(result.error()).toEqual(new Omission([digit(A)]));
    });

    it('must refuse to remove any focused node when one of them cannot be omitted', () => {
      const result = Focus.of(
        new Sequence([digit(A), new Option(digit(B))]),
        isDigit
      ).remove();

      assert(!result.ok());
      expect(result.error()).toEqual(new Omission([digit(A)]));
    });

    it('must refuse to make absent an option that holds another part with content', () => {
      const rest = new Repetition([B]);
      const result = Focus.of(
        new Option(new Sequence([digit(A), rest])),
        isDigit
      ).remove();

      assert(!result.ok());
      expect(result.error()).toEqual(new Loss([rest]));
    });

    it('must make absent an option whose other parts are empty', () => {
      expect(
        removed(
          Focus.of(
            new Option(
              new Sequence([digit(A), new Repetition([]), new Option()])
            ),
            isDigit
          ).remove()
        )
      ).toEqual(new Option());
    });

    it('must keep an option whose content it rescues instead of losing another part', () => {
      const rest = new Repetition([B]);
      const rescued = new Sequence([rest]);
      const offered: Node[] = [];

      expect(
        removed(
          Focus.of(new Option(new Sequence([digit(A), rest])), isDigit).remove(
            undefined,
            node => {
              offered.push(node);

              return new Success(rescued);
            }
          )
        )
      ).toEqual(new Option(rescued));
      expect(offered).toEqual([new Sequence([digit(A), rest])]);
    });

    it('must keep an element of a repetition it rescues instead of losing another part', () => {
      const rest = new Option(B);
      const rescued = new Sequence([rest]);

      expect(
        removed(
          Focus.of(
            new Repetition([new Sequence([digit(A), rest]), digit(A)]),
            isDigit
          ).remove(undefined, () => new Success(rescued))
        )
      ).toEqual(new Repetition([rescued]));
    });

    it('must offer to rescue only what would lose another part', () => {
      const offered: Node[] = [];

      removed(
        Focus.of(new Option(new Sequence([digit(A)])), isDigit).remove(
          undefined,
          node => {
            offered.push(node);

            return new Failure(new Absent());
          }
        )
      );

      expect(offered).toEqual([]);
    });

    it('must refuse with why a rescue fails, over the part it would lose', () => {
      const rest = new Repetition([B]);
      const remove = (rescue: Maybe<string>) =>
        Focus.of(
          new Option(new Sequence([digit(A), rest])),
          isDigit
        ).remove<string>(undefined, () => new Failure(rescue));

      expect(remove(new Present('displaced'))).toEqual(
        new Failure('displaced')
      );
      expect(remove(new Absent())).toEqual(new Failure(new Loss([rest])));
    });

    it('must refuse to remove an element of a repetition that holds another part with content', () => {
      const rest = new Option(B);
      const result = Focus.of(
        new Repetition([new Sequence([digit(A), rest])]),
        isDigit
      ).remove();

      assert(!result.ok());
      expect(result.error()).toEqual(new Loss([rest]));
    });

    it('must not count the parts of a focused node as lost', () => {
      expect(
        removed(
          Focus.of(
            new Option(new Sequence([A, digit(new Repetition([B]))])),
            isDigit
          ).remove()
        )
      ).toEqual(new Option());
    });

    it('must leave options that hold no focused node as they are', () => {
      const tree = new Sequence([new Option(A), new Option(digit(B))]);

      expect(removed(Focus.of(tree, isDigit).remove())).toEqual(
        new Sequence([new Option(A), new Option()])
      );
    });
  });

  describe('splice', () => {
    const kept = (node: Node) => new Success(node);

    it('must put the text in place of each node it focuses', () => {
      const tree = pair(new Sequence([digit(A), B, digit(A)]));

      expect(String(removed(Focus.of(tree, isDigit).splice('ba', kept)))).toBe(
        'babba'
      );
    });

    it('must put the text each node it focuses is updated to', () => {
      const tree = pair(new Sequence([digit(A), B, digit(B)]));

      expect(
        String(
          removed(
            Focus.of(tree, isDigit).splice(text => `${text}${text}`, kept)
          )
        )
      ).toBe('aabbb');
    });

    it('must settle each node that holds one it focuses, innermost first', () => {
      const settled: string[] = [];
      const tree = pair(new Sequence([pair(digit(A)), B]));

      Focus.of(tree, isDigit).splice('', node => {
        settled.push(String(node));

        return new Success(node);
      });

      expect(settled).toEqual(['', 'b', 'b']);
    });

    it('must take what settling reads in place of a node', () => {
      const tree = pair(new Sequence([digit(A), B]));
      const read = pair(new Sequence([B, B]));

      expect(
        removed(
          Focus.of(tree, isDigit).splice(
            'b',
            node => new Success(isPair(node) ? read : node)
          )
        )
      ).toBe(read);
    });

    it('must leave alone the nodes that hold none it focuses', () => {
      const untouched = pair(B);
      const tree = new Sequence([digit(A), untouched]);
      const spliced = removed(Focus.of(tree, isDigit).splice('b', kept));

      expect(spliced.elements()[1]).toBe(untouched);
    });

    it('must refuse with the first node that does not settle', () => {
      const tree = pair(new Sequence([pair(digit(A)), B]));

      expect(
        Focus.of(tree, isDigit).splice('', node =>
          isPair(node) ? new Failure(String(node)) : new Success(node)
        )
      ).toEqual(new Failure(''));
    });
  });

  describe('prune', () => {
    const AMP = new Character(UnicodeScalarValue.of('&'));

    const isFirst = (node: Node): node is Digit =>
      isDigit(node) && node.equals(digit(A));

    it('must drop the list items it empties, with their separators', () => {
      const tree = new Repetition(
        [new Option(digit(A)), new Option(digit(B))],
        [AMP]
      );

      expect(removed(Focus.of(tree, isFirst).prune())).toEqual(
        new Repetition([new Option(digit(B))], [])
      );
    });

    it('must keep the list items that were empty already', () => {
      const empty = new Option();
      const tree = new Repetition(
        [new Option(digit(A)), empty, new Option(digit(B))],
        [AMP, AMP]
      );
      const pruned = removed(Focus.of(tree, isFirst).prune());

      expect(pruned).toEqual(
        new Repetition([empty, new Option(digit(B))], [AMP])
      );
      expect(pruned.elements()[0]).toBe(empty);
    });

    it('must keep the list items it leaves with content', () => {
      const tree = new Repetition(
        [new Option(new Repetition([digit(A), digit(B)], [AMP]))],
        []
      );

      expect(removed(Focus.of(tree, isFirst).prune())).toEqual(
        new Repetition([new Option(new Repetition([digit(B)], []))], [])
      );
    });

    it('must drop the list items that dropping emptied items empties', () => {
      const inner = new Repetition(
        [new Option(digit(A)), new Option(digit(A))],
        [AMP]
      );
      const tree = new Repetition(
        [new Option(inner), new Option(digit(B))],
        [AMP]
      );

      expect(removed(Focus.of(tree, isFirst).prune())).toEqual(
        new Repetition([new Option(digit(B))], [])
      );
    });

    it('must keep the empty item that settling a list adds back', () => {
      const tree = new Repetition([new Option(digit(A))], []);
      const least = (node: Node) =>
        new Success(
          node instanceof Repetition && node.elements().length === 0
            ? new Repetition([new Option()], [])
            : node
        );

      expect(String(removed(Focus.of(tree, isFirst).prune(least)))).toBe('');
    });

    it('must keep the empty items of a list that settling reads again', () => {
      const tree = new Sequence([
        new Repetition(
          [new Option(digit(A)), new Option(digit(B)), new Option()],
          [AMP, AMP]
        ),
      ]);
      const fresh = (node: Node) =>
        node instanceof Repetition
          ? new Repetition(
              node
                .elements()
                .map(element =>
                  String(element) === '' ? new Option() : element
                ),
              node.separators()
            )
          : node;
      const reread = (node: Node) =>
        new Success(
          node instanceof Sequence
            ? new Sequence(node.children().map(fresh))
            : node
        );

      expect(String(removed(Focus.of(tree, isFirst).prune(reread)))).toBe('b&');
    });

    it('must refuse to lose a part with content, as removal does', () => {
      const rest = new Repetition([B]);
      const tree = new Repetition(
        [new Option(new Sequence([digit(A), rest]))],
        []
      );

      expect(Focus.of(tree, isFirst).prune()).toEqual(
        new Failure(new Loss([rest]))
      );
    });

    it('must refuse what it cannot remove', () => {
      const tree = new Sequence([digit(A)]);

      expect(Focus.of(tree, isFirst).prune()).toEqual(
        Focus.of(tree, isFirst).remove()
      );
    });
  });

  describe('focus', () => {
    it('must narrow each focused node to a part of it', () => {
      expect(
        Focus.of(new Sequence([digit(A), digit(B)]), isDigit)
          .focus(Nonterminal.elements())
          .values()
          .toArray()
      ).toEqual([A, B]);
    });

    it('must skip the focused nodes the part is missing from', () => {
      const isOptional = (
        node: Node
      ): node is Nonterminal<'DIGIT', Option<Character>> =>
        isDigit(node) && node.elements() instanceof Option;

      expect(
        Focus.of(
          new Sequence([digit(new Option()), digit(new Option(B))]),
          isOptional
        )
          .focus(Nonterminal.elements())
          .focus(Option.value())
          .values()
          .toArray()
      ).toEqual([B]);
    });

    it('must set the part within every focused node', () => {
      expect(
        Focus.of(new Sequence([digit(A), A, digit(A)]), isDigit)
          .focus(Nonterminal.elements())
          .set(B)
      ).toEqual(new Sequence([digit(B), A, digit(B)]));
    });
  });

  describe('within', () => {
    it('must yield the outermost nodes within each focused node in document order', () => {
      const first = digit(digit(A));
      const second = digit(B);

      expect(
        Focus.of(
          new Sequence([pair(new Sequence([first, A])), pair(second)]),
          isPair
        )
          .within(isDigit)
          .values()
          .toArray()
      ).toEqual([first, second]);
    });

    it('must yield nothing outside the focused nodes', () => {
      expect(
        Focus.of(new Sequence([digit(A), pair(B)]), isPair)
          .within(isDigit)
          .values()
          .toArray()
      ).toEqual([]);
    });

    it('must yield a focused node that is itself a match', () => {
      const tree = pair(A);

      expect(Focus.of(tree, isPair).within(isPair).values().toArray()).toEqual([
        tree,
      ]);
    });

    it('must explore the focused nodes only as far as the values pulled', () => {
      const first = digit(A);
      const values = Focus.of(
        new Sequence([pair(first), pair(new Unexplored())]),
        isPair
      )
        .within(isDigit)
        .values();

      expect(values.next().value).toBe(first);
      expect(() => values.next()).toThrow('Children were explored');
    });

    it('must set only the nodes within the focused nodes', () => {
      expect(
        Focus.of(new Sequence([digit(A), pair(digit(A))]), isPair)
          .within(isDigit)
          .set(digit(B))
      ).toEqual(new Sequence([digit(A), pair(digit(B))]));
    });

    it('must hand each outermost node to the update as found', () => {
      const outer = digit(digit(A));
      const updated: Node[] = [];

      Focus.of(pair(outer), isPair)
        .within(isDigit)
        .modify(node => {
          updated.push(node);

          return node;
        });

      expect(updated).toEqual([outer]);
    });

    it('must remove the nodes within the focused nodes', () => {
      expect(
        removed(
          Focus.of(
            new Sequence([new Option(digit(A)), pair(new Option(digit(B)))]),
            isPair
          )
            .within(isDigit)
            .remove()
        )
      ).toEqual(new Sequence([new Option(digit(A)), pair(new Option())]));
    });

    it('must narrow the nodes within to a part of them', () => {
      expect(
        Focus.of(pair(new Sequence([digit(A), digit(B)])), isPair)
          .within(isDigit)
          .focus(Nonterminal.elements())
          .set(B)
      ).toEqual(pair(new Sequence([digit(B), digit(B)])));
    });

    it('must descend within the part of the focused nodes', () => {
      expect(
        Focus.of(new Sequence([digit(A), digit(digit(B))]), isDigit)
          .focus(Nonterminal.elements())
          .within(isDigit)
          .values()
          .toArray()
      ).toEqual([digit(B)]);
    });
  });
});
