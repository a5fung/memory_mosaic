/**
 * Unit tests for VoronoiLayout.ts
 *
 * Run with: npx jest src/canvas/__tests__/VoronoiLayout.test.ts
 * (requires jest + ts-jest configured in the project)
 */
import { computeVoronoiLayout, gpsToCanvas, normalizeSeeds } from '../VoronoiLayout';
import type { VoronoiSeed } from '../../types';

const SEEDS_5: VoronoiSeed[] = [
  { id: 'a', seed: [100, 100], weight: 1 },
  { id: 'b', seed: [700, 100], weight: 1 },
  { id: 'c', seed: [400, 400], weight: 1 },
  { id: 'd', seed: [100, 700], weight: 1 },
  { id: 'e', seed: [700, 700], weight: 1 },
];

const SEEDS_10: VoronoiSeed[] = Array.from({ length: 10 }, (_, i) => ({
  id: String(i),
  seed: [50 + (i % 4) * 200, 50 + Math.floor(i / 4) * 250] as [number, number],
  weight: 1,
}));

describe('computeVoronoiLayout', () => {
  test('returns one cell per seed', () => {
    const cells = computeVoronoiLayout(SEEDS_5, { width: 800, height: 800 });
    expect(cells).toHaveLength(SEEDS_5.length);
  });

  test('each cell has a valid polygon (≥3 vertices)', () => {
    const cells = computeVoronoiLayout(SEEDS_5, { width: 800, height: 800 });
    for (const cell of cells) {
      const numVertices = cell.polygon.length / 2;
      expect(numVertices).toBeGreaterThanOrEqual(3);
    }
  });

  test('cell IDs match input seed IDs', () => {
    const cells = computeVoronoiLayout(SEEDS_5, { width: 800, height: 800 });
    const cellIds = new Set(cells.map((c) => c.id));
    for (const seed of SEEDS_5) {
      expect(cellIds.has(seed.id)).toBe(true);
    }
  });

  test('no degenerate polygons after Lloyd relaxation with 10 seeds', () => {
    const cells = computeVoronoiLayout(SEEDS_10, {
      width: 800,
      height: 800,
      lloydIterations: 3,
    });
    for (const cell of cells) {
      const n = cell.polygon.length / 2;
      expect(n).toBeGreaterThanOrEqual(3);
      // Centroid should be inside canvas bounds
      expect(cell.centroid[0]).toBeGreaterThanOrEqual(0);
      expect(cell.centroid[0]).toBeLessThanOrEqual(800);
      expect(cell.centroid[1]).toBeGreaterThanOrEqual(0);
      expect(cell.centroid[1]).toBeLessThanOrEqual(800);
    }
  });

  test('handles empty seed array', () => {
    const cells = computeVoronoiLayout([], { width: 800, height: 800 });
    expect(cells).toHaveLength(0);
  });

  test('handles single seed', () => {
    const cells = computeVoronoiLayout(
      [{ id: 'x', seed: [400, 400], weight: 1 }],
      { width: 800, height: 800 },
    );
    expect(cells).toHaveLength(1);
    expect(cells[0].polygon.length).toBeGreaterThan(0);
  });
});

describe('gpsToCanvas', () => {
  test('maps GPS origin (0, 0) to canvas center', () => {
    const [x, y] = gpsToCanvas(0, 0, 800, 800);
    expect(x).toBeCloseTo(400, 0);
    // Mercator y for lat=0 is 400 (center)
    expect(y).toBeCloseTo(400, 0);
  });

  test('lng=-180 maps to x=0', () => {
    const [x] = gpsToCanvas(0, -180, 800, 800);
    expect(x).toBeCloseTo(0, 0);
  });

  test('lng=180 maps to x=W', () => {
    const [x] = gpsToCanvas(0, 180, 800, 800);
    expect(x).toBeCloseTo(800, 0);
  });
});

describe('normalizeSeeds', () => {
  test('output seeds are within [padding..W-padding, padding..H-padding]', () => {
    const normalized = normalizeSeeds(SEEDS_5, 800, 800, 40);
    for (const s of normalized) {
      expect(s.seed[0]).toBeGreaterThanOrEqual(40);
      expect(s.seed[0]).toBeLessThanOrEqual(760);
      expect(s.seed[1]).toBeGreaterThanOrEqual(40);
      expect(s.seed[1]).toBeLessThanOrEqual(760);
    }
  });
});
