/**
 * Echo Drift — Segment terrain (Day 3)
 *
 * Terrain = ordered list of line segments. Contact sampling:
 *   find segment whose x-range contains the query x, lerp to get surface y
 *   and the outward normal. Used by car.ts wheel contacts.
 *
 * Deterministic by construction — no trig, no sqrt, no floats in queries.
 */
import {
  Q_ZERO,
  add, sub, mul, div,
  fromFloat, abs,
  type Q16,
} from './fixed';

export interface Segment {
  x0: Q16; y0: Q16;
  x1: Q16; y1: Q16;
  nx: Q16; ny: Q16; // outward (UP-ish) unit normal in Q16
  len: Q16;         // segment length in Q16 (for future friction)
}

/**
 * Integer sqrt (floor). Used only at build time for normals.
 * Not in the hot sim loop — precompute normals into Segment records.
 */
function isqrtQ16(q: Q16): Q16 {
  if (q <= 0) return 0;
  const n = q * 65536;
  let lo = 0;
  let hi = 16777216;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (mid * mid <= n) lo = mid;
    else hi = mid;
  }
  return lo;
}

/** Build a Segment with precomputed normal + length. Points must go left-to-right (x0 < x1). */
export function makeSegment(
  x0: Q16, y0: Q16,
  x1: Q16, y1: Q16,
): Segment {
  const dx = sub(x1, x0);
  const dy = sub(y1, y0);
  // Length = sqrt(dx^2 + dy^2) in Q16 (integer sqrt of Q32 product)
  const len = isqrtQ16(add(mul(dx, dx), mul(dy, dy)));
  // Outward normal: rotate tangent (dx, dy) by -90° -> (dy, -dx)
  // Pixi +y is DOWN, so "upward" is -y. Tangent points right+down if dy>0.
  // Normal = (dy/len, -dx/len) gives UP-OUT of surface.
  let nx: Q16;
  let ny: Q16;
  if (len === Q_ZERO) {
    nx = Q_ZERO;
    ny = fromFloat(-1);
  } else {
    nx = div(dy, len);
    ny = div(-dx, len);
  }
  return { x0, y0, x1, y1, nx, ny, len };
}

/** Build terrain from ordered points (x increasing). */
export function buildTerrain(points: Array<{ x: Q16; y: Q16 }>): Segment[] {
  const segs: Segment[] = [];
  for (let i = 0; i + 1 < points.length; i++) {
    const a = points[i]!;
    const b = points[i + 1]!;
    segs.push(makeSegment(a.x, a.y, b.x, b.y));
  }
  return segs;
}

/** Linear interpolation between a and b at t in [0, Q_ONE]. */
function lerpQ16(a: Q16, b: Q16, t: Q16): Q16 {
  return add(a, mul(sub(b, a), t));
}

/**
 * Sample terrain at world x. Returns surface y + normal if x is within
 * terrain bounds, else null (car is off-track). Deterministic O(n) scan;
 * Day 28 validator will use a binary-search helper if needed.
 */
export function sampleTerrain(
  terrain: readonly Segment[],
  x: Q16,
): { y: Q16; nx: Q16; ny: Q16 } | null {
  for (let i = 0; i < terrain.length; i++) {
    const s = terrain[i]!;
    const minX = s.x0 < s.x1 ? s.x0 : s.x1;
    const maxX = s.x0 < s.x1 ? s.x1 : s.x0;
    if (x >= minX && x <= maxX) {
      const dx = sub(s.x1, s.x0);
      if (abs(dx) === Q_ZERO) {
        return { y: s.y0, nx: s.nx, ny: s.ny };
      }
      const t = div(sub(x, s.x0), dx);
      const y = lerpQ16(s.y0, s.y1, t);
      return { y, nx: s.nx, ny: s.ny };
    }
  }
  return null;
}

/** Convenience: height at x (just the y, no normal). */
export function terrainHeightAt(terrain: readonly Segment[], x: Q16): Q16 | null {
  const s = sampleTerrain(terrain, x);
  return s ? s.y : null;
}

/**
 * Simple greybox starter track for Day 3: flat -> small hill -> flat.
 * Used by tests and the Day 4 loop integration.
 */
export function greyboxTrack(): Segment[] {
  const pts: Array<{ x: Q16; y: Q16 }> = [];
  // Flat at y=0 from x=-10 to x=0
  pts.push({ x: fromFloat(-10), y: fromFloat(0) });
  pts.push({ x: fromFloat(0),   y: fromFloat(0) });
  // Hill up from (0,0) to (3,-1.5) (negative y = UP in Pixi)
  pts.push({ x: fromFloat(3),   y: fromFloat(-1.5) });
  // Hill crest (3,-1.5) to (6,-1.5)
  pts.push({ x: fromFloat(6),   y: fromFloat(-1.5) });
  // Hill down (6,-1.5) to (9,0)
  pts.push({ x: fromFloat(9),   y: fromFloat(0) });
  // Flat to x=20
  pts.push({ x: fromFloat(20),  y: fromFloat(0) });
  return buildTerrain(pts);
}
