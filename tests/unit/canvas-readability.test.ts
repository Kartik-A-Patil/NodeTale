import { describe, expect, it } from 'vitest';
import { focusSet, inverseZoom, zoomLevel, ZoomLevel } from '../../src/core/canvas/readability';

describe('zoom level', () => {
  const walk = (zooms: number[], from: ZoomLevel = 'full') => {
    let level = from;
    return zooms.map((z) => (level = zoomLevel(z, level)));
  };

  it('shows the full card close up, titles further out, only titles far out', () => {
    expect(walk([1, 0.5, 0.25])).toEqual(['full', 'mid', 'far']);
    expect(walk([0.25, 0.5, 1], 'far')).toEqual(['far', 'mid', 'full']);
  });

  it('does not flicker around either threshold', () => {
    expect(walk([0.61, 0.59, 0.61, 0.59])).toEqual(['full', 'full', 'full', 'full']);
    expect(walk([0.57, 0.61, 0.59])).toEqual(['mid', 'mid', 'mid']);
    expect(walk([0.31, 0.29, 0.31], 'mid')).toEqual(['mid', 'mid', 'mid']);
    expect(walk([0.27, 0.31, 0.29], 'mid')).toEqual(['far', 'far', 'far']);
  });

  it('jumps straight between close up and far out', () => {
    expect(walk([0.1, 2])).toEqual(['far', 'full']);
  });

  it('gives a stepped counter-scale that never makes text smaller than asked', () => {
    for (let z = 0.1; z < 1; z += 0.003) {
      expect(inverseZoom(z) * z).toBeGreaterThanOrEqual(1 - 1e-9);
      expect(inverseZoom(z) * z).toBeLessThan(1.13);
    }
    expect(inverseZoom(2)).toBe(1);
    // Stepped, so most zoom frames change nothing.
    expect(new Set(Array.from({ length: 200 }, (_, i) => inverseZoom(0.1 + i * 0.0025))).size).toBeLessThan(25);
  });
});

describe('what is in focus', () => {
  const edge = (id: string, source: string, target: string, selected = false) => ({ id, source, target, selected });
  const edges = [edge('ab', 'a', 'b'), edge('bc', 'b', 'c'), edge('cd', 'c', 'd')];
  const board = (selected: string[], extra: Record<string, object> = {}) =>
    ['a', 'b', 'c', 'd'].map((id) => ({ id, selected: selected.includes(id), ...extra[id] }));
  const ids = (set: Set<string>) => [...set].sort();

  it('is nothing when nothing is selected', () => {
    expect(focusSet(board([]), edges)).toBeNull();
  });

  it('is the selected node and its direct connections', () => {
    const f = focusSet(board(['b']), edges)!;
    expect(ids(f.nodes)).toEqual(['a', 'b', 'c']);
    expect(ids(f.edges)).toEqual(['ab', 'bc']);
  });

  it('covers every selected node', () => {
    const f = focusSet(board(['a', 'd']), edges)!;
    expect(ids(f.nodes)).toEqual(['a', 'b', 'c', 'd']);
    expect(ids(f.edges)).toEqual(['ab', 'cd']);
  });

  it('is a selected connection and its two ends', () => {
    const f = focusSet(board([]), [edges[0], edge('bc', 'b', 'c', true)])!;
    expect(ids(f.nodes)).toEqual(['b', 'c']);
    expect(ids(f.edges)).toEqual(['bc']);
  });

  it('holds steady while the selection is dragged, so nothing blinks', () => {
    expect(focusSet(board(['b'], { b: { dragging: true } }), edges)).toEqual(focusSet(board(['b']), edges));
  });

  it('includes what a selected section holds, and keeps the sections around focused nodes bright', () => {
    const nodes = [
      { id: 'sec', selected: true }, { id: 'in', parentNode: 'sec' },
      { id: 'other' }, { id: 'home' }, { id: 'next', parentNode: 'home' }, { id: 'far' },
    ];
    const f = focusSet(nodes, [edge('e', 'in', 'next')])!;
    expect(ids(f.nodes)).toEqual(['home', 'in', 'next', 'sec']);
  });
});
