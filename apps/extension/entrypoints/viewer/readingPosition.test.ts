import { describe, expect, it } from 'vitest';
import { relativeReadingPosition, scrollTopForReadingPosition } from './readingPosition';

describe('reading position navigation', () => {
  it('restores the same relative position after the viewer height changes', () => {
    const position = relativeReadingPosition(4_500, 10_000, 1_000);

    expect(position).toBe(0.5);
    expect(scrollTopForReadingPosition(position, 20_000, 2_000)).toBe(9_000);
  });

  it('clamps positions and handles a non-scrollable viewer', () => {
    expect(relativeReadingPosition(-10, 1_000, 500)).toBe(0);
    expect(relativeReadingPosition(1_000, 1_000, 500)).toBe(1);
    expect(relativeReadingPosition(20, 500, 500)).toBe(0);
    expect(scrollTopForReadingPosition(2, 1_000, 500)).toBe(500);
  });
});
