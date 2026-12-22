import { Range, RangeSet } from '@fundamentry/range';
import { UnicodeScalarValue } from '@fundamentry/scalar';

export const alphabet: unique symbol = Symbol('alphabet');

export namespace CharacterSet {
  export type CodePointLike = string | number | UnicodeScalarValue;

  export type Bounds = readonly [from: CodePointLike, to: CodePointLike];

  export interface Class {
    [alphabet](): RangeSet<UnicodeScalarValue>;
  }

  export type Member =
    CodePointLike | Bounds | RangeSet<UnicodeScalarValue> | Class;
}

export class CharacterSet {
  readonly #ranges: RangeSet<UnicodeScalarValue>;

  constructor(members: readonly CharacterSet.Member[]) {
    const point = (character: CharacterSet.CodePointLike) =>
      typeof character === 'number'
        ? UnicodeScalarValue.of(character)
        : UnicodeScalarValue.of(String(character));

    const bounded = (
      member: CharacterSet.CodePointLike | CharacterSet.Bounds
    ): member is CharacterSet.Bounds => Array.isArray(member);

    const closed = (
      member: CharacterSet.CodePointLike | CharacterSet.Bounds
    ) => {
      const [from, to] = bounded(member) ? member : [member, member];

      return RangeSet.of(Range.closed(point(from), point(to)));
    };

    const classed = (
      member: CharacterSet.Member
    ): member is CharacterSet.Class =>
      typeof member === 'object' && alphabet in member;

    const ranges = (
      member: CharacterSet.Member
    ): RangeSet<UnicodeScalarValue> => {
      if (member instanceof RangeSet) return member;

      return classed(member) ? member[alphabet]() : closed(member);
    };

    this.#ranges = RangeSet.from(
      members.flatMap(member => ranges(member).asRanges())
    );
  }

  ranges(): RangeSet<UnicodeScalarValue> {
    return this.#ranges;
  }
}
