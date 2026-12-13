import { describe, expect, it } from 'vitest';
import {
  sinQ16, cosQ16, atan2Q16, wrapPi,
  Q_HALF_PI, Q_PI, Q_TWO_PI,
} from '../src/physics/lut';
import { Q_ONE, Q_MAX, Q_MIN, mul, add, toFloat } from '../src/physics/fixed';

// Measured maxima: sin 3.11e-5, cos 3.48e-5, atan2 3.19e-5 -> bound with margin.
const BOUND = 5e-5;
const ID_BOUND = 1.5e-4; // measured sin^2+cos^2 deviation: 6.1e-5

function lcg(seed: number): () => number {
  let s = seed | 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) | 0;
    return (s >>> 0) / 4294967296;
  };
}

describe('cardinal angles', () => {
  it('sin cardinals exact', () => {
    expect(sinQ16(0)).toBe(0);
    expect(sinQ16(Q_HALF_PI)).toBe(65536);
    expect(sinQ16(Q_PI)).toBe(0);
    expect(sinQ16(-Q_HALF_PI)).toBe(-65536);
    expect(sinQ16(Q_TWO_PI)).toBe(0);
  });
  it('cos cardinals within bound', () => {
    expect(cosQ16(0)).toBe(65536);
    expect(Math.abs(toFloat(cosQ16(Q_HALF_PI)))).toBeLessThanOrEqual(BOUND);
    expect(Math.abs(toFloat(cosQ16(Q_PI)) + 1)).toBeLessThanOrEqual(BOUND);
  });
});

describe('sin/cos error bound vs float (|angle| <= 8*PI)', () => {
  it('dense sweep ~20k angles', () => {
    let maxS = 0;
    let maxC = 0;
    const R = 4 * Q_TWO_PI;
    for (let raw = -R; raw <= R; raw += 165) {
      const t = raw / 65536;
      maxS = Math.max(maxS, Math.abs(sinQ16(raw) / 65536 - Math.sin(t)));
      maxC = Math.max(maxC, Math.abs(cosQ16(raw) / 65536 - Math.cos(t)));
    }
    expect(maxS).toBeLessThanOrEqual(BOUND);
    expect(maxC).toBeLessThanOrEqual(BOUND);
  });
  it('sin^2 + cos^2 = 1 within identity bound', () => {
    let maxId = 0;
    const R = 4 * Q_TWO_PI;
    for (let raw = -R; raw <= R; raw += 37) {
      const s = sinQ16(raw);
      const c = cosQ16(raw);
      maxId = Math.max(maxId, Math.abs(toFloat(add(mul(s, s), mul(c, c))) - 1));
    }
    expect(maxId).toBeLessThanOrEqual(ID_BOUND);
  });
});

describe('atan2', () => {
  it('axes + origin conventions', () => {
    expect(atan2Q16(0, 0)).toBe(0);
    expect(atan2Q16(0, Q_ONE)).toBe(0);
    expect(atan2Q16(Q_ONE, 0)).toBe(Q_HALF_PI);
    expect(atan2Q16(0, -Q_ONE)).toBe(Q_PI);
    expect(atan2Q16(-Q_ONE, 0)).toBe(-Q_HALF_PI);
  });
  it('grid sweep vs Math.atan2 (incl. extremes)', () => {
    const vals: number[] = [];
    for (let v = -300000; v <= 300000; v += 7331) vals.push(v);
    vals.push(0, 1, -1, 65536, -65536, Q_MAX, Q_MIN, 3, -3);
    let maxE = 0;
    for (const y of vals) {
      for (const x of vals) {
        const e = Math.abs(atan2Q16(y, x) / 65536 - Math.atan2(y / 65536, x / 65536));
        maxE = Math.max(maxE, e);
      }
    }
    expect(maxE).toBeLessThanOrEqual(BOUND);
  });
  it('random small-ratio pairs (20000)', () => {
    const r = lcg(99);
    let maxE = 0;
    for (let i = 0; i < 20000; i++) {
      const y = Math.floor((r() * 2 - 1) * 70000);
      const x = Math.floor((r() * 2 - 1) * 70000);
      const e = Math.abs(atan2Q16(y, x) / 65536 - Math.atan2(y / 65536, x / 65536));
      maxE = Math.max(maxE, e);
    }
    expect(maxE).toBeLessThanOrEqual(BOUND);
  });
});

describe('wrapPi', () => {
  it('congruence + range over sweep', () => {
    for (let a = -3 * Q_TWO_PI; a <= 3 * Q_TWO_PI; a += 999) {
      const w = wrapPi(a);
      expect(((a - w) % Q_TWO_PI) | 0).toBe(0); // -0 from JS % is congruent to 0
      expect(Math.abs(w)).toBeLessThanOrEqual(Q_PI + 1);
    }
  });
});

describe('determinism contract', () => {
  it('same inputs -> bit-identical outputs (re-run battery)', () => {
    const run = (): number[] => {
      const r = lcg(555);
      const out: number[] = [];
      for (let i = 0; i < 5000; i++) {
        const a = Math.floor((r() * 2 - 1) * 4 * Q_TWO_PI);
        const y = Math.floor((r() * 2 - 1) * 100000);
        const x = Math.floor((r() * 2 - 1) * 100000);
        out.push(sinQ16(a), cosQ16(a), atan2Q16(y, x));
      }
      return out;
    };
    expect(run()).toEqual(run());
  });
});
