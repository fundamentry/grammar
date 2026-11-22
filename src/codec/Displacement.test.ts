import { describe, expect, it } from 'vitest';

import { Displacement } from './Displacement.js';

describe('Displacement', () => {
  it('must name the part it cannot keep and its text', () => {
    const displacement = new Displacement('path', '//x');

    expect(displacement.part()).toBe('path');
    expect(displacement.text()).toBe('//x');
    expect(String(displacement)).toBe("Cannot keep path '//x'");
  });

  it('must equal a displacement of the same part and text', () => {
    expect(
      new Displacement('path', 'b').equals(new Displacement('path', 'b'))
    ).toBe(true);
    expect(
      new Displacement('path', 'b').equals(new Displacement('path', 'c'))
    ).toBe(false);
    expect(
      new Displacement('path', 'b').equals(new Displacement('query', 'b'))
    ).toBe(false);
    expect(new Displacement('path', 'b').equals('path')).toBe(false);
  });
});
