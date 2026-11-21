import { describe, expect, it } from 'vitest';

import { Named } from '#project/expectation';
import { Mismatch } from '#project/mismatch';

import { Unbuilt } from './Unbuilt.js';

describe('Unbuilt', () => {
  it('must keep the mismatch that kept a place from being built', () => {
    const mismatch = new Mismatch(1, [new Named('digit')], "'x'");
    const unbuilt = new Unbuilt(mismatch);

    expect(unbuilt.mismatch()).toBe(mismatch);
    expect(unbuilt.message).toBe(
      "Cannot build a missing place: Expected digit, got 'x'"
    );
  });

  it('must expect what has no default, having found nothing', () => {
    const unbuilt = new Unbuilt(new Named('digit'));

    expect(unbuilt.mismatch()).toEqual(
      new Mismatch(0, [new Named('digit')], 'nothing')
    );
    expect(unbuilt).toBeInstanceOf(RangeError);
  });
});
