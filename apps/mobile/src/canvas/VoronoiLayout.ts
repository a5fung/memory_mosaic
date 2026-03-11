/**
 * VoronoiLayout — pure TypeScript spatial engine.
 *
 * Input:  seeds with GPS-derived [x,y] positions in canvas space + weight
 * Output: Voronoi cells with polygon vertices (Float32Array) and centroids
 *
 * Uses d3-delaunay for the Voronoi diagram and 2–3 iterations of Lloyd
 * relaxation to prevent extreme cell elongation.
 *
 * GPS → canvas projection:
 *   Mercator: x = (lng + 180) / 360 * W
 *             y = (1 - ln(tan(lat·π/180) + sec(lat·π/180)) / π) / 2 * H
 *   Then normalized to [0..width, 0..height].
 */

import { Delaunay } from 'd3-delaunay';
import type { VoronoiCell, VoronoiSeed } from '../types';

export interface VoronoiOptions {
  width: number;
  height: number;
  lloydIterations?: number; // default: 2
}

/**
 * Compute the Voronoi mosaic layout from a set of weighted seeds.
 * Safe to call off-frame (not per-render).
 */
export function computeVoronoiLayout(
  seeds: VoronoiSeed[],
  opts: VoronoiOptions,
): VoronoiCell[] {
  const { width, height, lloydIterations = 2 } = opts;

  if (seeds.length === 0) return [];

  // Build flat Float64Array of points [x0,y0, x1,y1, ...]
  let points = new Float64Array(seeds.length * 2);
  for (let i = 0; i < seeds.length; i++) {
    points[i * 2] = seeds[i].seed[0];
    points[i * 2 + 1] = seeds[i].seed[1];
  }

  const bounds: [number, number, number, number] = [0, 0, width, height];

  // Lloyd relaxation: iteratively move each seed to its cell centroid
  for (let iter = 0; iter < lloydIterations; iter++) {
    const delaunay = Delaunay.from(
      Array.from({ length: seeds.length }, (_, i) => [
        points[i * 2],
        points[i * 2 + 1],
      ]),
    );
    const voronoi = delaunay.voronoi(bounds);

    const next = new Float64Array(seeds.length * 2);
    for (let i = 0; i < seeds.length; i++) {
      const poly = voronoi.cellPolygon(i);
      if (!poly || poly.length < 3) {
        // Degenerate cell — keep existing seed
        next[i * 2] = points[i * 2];
        next[i * 2 + 1] = points[i * 2 + 1];
        continue;
      }
      const [cx, cy] = _polygonCentroid(poly as [number, number][]);
      next[i * 2] = cx;
      next[i * 2 + 1] = cy;
    }
    points = next;
  }

  // Final diagram
  const finalDelaunay = Delaunay.from(
    Array.from({ length: seeds.length }, (_, i) => [
      points[i * 2],
      points[i * 2 + 1],
    ]),
  );
  const finalVoronoi = finalDelaunay.voronoi(bounds);

  const cells: VoronoiCell[] = [];
  for (let i = 0; i < seeds.length; i++) {
    const poly = finalVoronoi.cellPolygon(i);
    if (!poly || poly.length < 3) continue;

    const verts = poly as [number, number][];
    const [cx, cy] = _polygonCentroid(verts);

    // Flatten to Float32Array [x0,y0, x1,y1, ...]
    const flat = new Float32Array(verts.length * 2);
    for (let j = 0; j < verts.length; j++) {
      flat[j * 2] = verts[j][0];
      flat[j * 2 + 1] = verts[j][1];
    }

    cells.push({ id: seeds[i].id, polygon: flat, centroid: [cx, cy] });
  }

  return cells;
}

/**
 * Convert GPS coordinates to normalized Mercator canvas position.
 * Returns [x, y] in the range [0..width, 0..height].
 */
export function gpsToCanvas(
  lat: number,
  lng: number,
  width: number,
  height: number,
): [number, number] {
  const x = ((lng + 180) / 360) * width;
  const latRad = (lat * Math.PI) / 180;
  const mercN = Math.log(Math.tan(Math.PI / 4 + latRad / 2));
  const y = (height / 2) - (width * mercN) / (2 * Math.PI);
  return [clamp(x, 0, width), clamp(y, 0, height)];
}

/**
 * Normalize a batch of canvas points so they fill [padding..W-padding, padding..H-padding].
 * Prevents edge-hugging seeds that produce extreme cells.
 */
export function normalizeSeeds(
  seeds: VoronoiSeed[],
  width: number,
  height: number,
  padding = 40,
): VoronoiSeed[] {
  if (seeds.length === 0) return [];

  const xs = seeds.map((s) => s.seed[0]);
  const ys = seeds.map((s) => s.seed[1]);
  const minX = Math.min(...xs), maxX = Math.max(...xs);
  const minY = Math.min(...ys), maxY = Math.max(...ys);
  const rangeX = maxX - minX || 1;
  const rangeY = maxY - minY || 1;
  const targetW = width - padding * 2;
  const targetH = height - padding * 2;

  return seeds.map((s) => ({
    ...s,
    seed: [
      padding + ((s.seed[0] - minX) / rangeX) * targetW,
      padding + ((s.seed[1] - minY) / rangeY) * targetH,
    ],
  }));
}

// ── Private helpers ───────────────────────────────────────────────────────────

function _polygonCentroid(poly: [number, number][]): [number, number] {
  // Shoelace centroid formula
  let area = 0, cx = 0, cy = 0;
  const n = poly.length;
  for (let i = 0; i < n; i++) {
    const [x0, y0] = poly[i];
    const [x1, y1] = poly[(i + 1) % n];
    const cross = x0 * y1 - x1 * y0;
    area += cross;
    cx += (x0 + x1) * cross;
    cy += (y0 + y1) * cross;
  }
  area /= 2;
  if (Math.abs(area) < 1e-10) {
    // Degenerate: fall back to mean
    const mx = poly.reduce((s, p) => s + p[0], 0) / n;
    const my = poly.reduce((s, p) => s + p[1], 0) / n;
    return [mx, my];
  }
  return [cx / (6 * area), cy / (6 * area)];
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}
