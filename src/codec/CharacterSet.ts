import { Range, RangeSet } from '@fundamentry/range';
import { CodePoint } from '@fundamentry/scalar';

export namespace CharacterSet {
  export type CodePointLike = string | number | CodePoint;

  export type Bounds = readonly [from: CodePointLike, to: CodePointLike];

  export type Member = CodePointLike | Bounds | RangeSet<CodePoint>;
}

export class CharacterSet {
  readonly #ranges: RangeSet<CodePoint>;

  constructor(members: readonly CharacterSet.Member[]) {
    const point = (character: CharacterSet.CodePointLike) =>
      typeof character === 'number'
        ? CodePoint.of(character)
        : CodePoint.of(String(character));

    const bounded = (
      member: CharacterSet.CodePointLike | CharacterSet.Bounds
    ): member is CharacterSet.Bounds => Array.isArray(member);

    const closed = (
      member: CharacterSet.CodePointLike | CharacterSet.Bounds
    ) => {
      const [from, to] = bounded(member) ? member : [member, member];

      return Range.closed(point(from), point(to));
    };

    this.#ranges = RangeSet.from(
      members.flatMap(member =>
        member instanceof RangeSet ? member.asRanges() : [closed(member)]
      )
    );
  }

  ranges(): RangeSet<CodePoint> {
    return this.#ranges;
  }
}
