import { describe, expect, it } from 'vitest';
import {
  Q_ZERO, Q_ONE, Q_HALF, Q_MAX, Q_MIN,
  fromInt, fromFloat, toFloat, toInt,
  add, sub, mul, div, sqrt, abs, neg, min, max, clamp, lerp, mulInt,
} from '../src/physics/fixed';

const ULP = 1 / 65536;

/** Test-only seeded LCG (deterministic test data). */
function lcg(seed: number): () => number {
  let s = seed | 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) | 0;
    return (s >>> 0) / 4294967296;
  };
}

describe('conversions', () => {
  it('fromInt/toInt roundtrip', () => {
    expect(toFloat(fromInt(5))).toBe(5);
    expect(toFloat(fromInt(-3))).toBe(-3);
    expect(toInt(fromInt(42))).toBe(42);
  });
  it('fromInt saturates', () => {
    expect(fromInt(40000)).toBe(fromInt(32767));
    expect(fromInt(-40000)).toBe(Q_MIN);
  });
  it('fromFloat within half ULP (2000 seeded samples)', () => {
    const r = lcg(1);
    for (let i = 0; i < 2000; i++) {
      const f = (r() * 2 - 1) * 30000;
      expect(Math.abs(toFloat(fromFloat(f)) - f)).toBeLessThanOrEqual(ULP / 2 + 1e-9);
    }
  });
  it('fromFloat saturates', () => {
    expect(fromFloat(1e9)).toBe(Q_MAX);
    expect(fromFloat(-1e9)).toBe(Q_MIN);
  });
  it('toInt floors toward -infinity', () => {
    expect(toInt(fromFloat(-1.5))).toBe(-2);
    expect(toInt(fromFloat(1.9))).toBe(1);
  });
});

describe('add/sub saturation', () => {
  it('exact small ops', () => {
    expect(add(fromInt(2), fromInt(3))).toBe(fromInt(5));
    expect(sub(fromInt(2), fromInt(5))).toBe(fromInt(-3));
    expect(add(Q_MAX, Q_MIN)).toBe(-1);
  });
  it('saturates, never wraps', () => {
    expect(add(Q_MAX, Q_ONE)).toBe(Q_MAX);
    expect(add(Q_MAX, Q_MAX)).toBe(Q_MAX);
    expect(sub(Q_MIN, Q_ONE)).toBe(Q_MIN);
  });
});

describe('mul', () => {
  it('exact cases', () => {
    expect(mul(fromInt(2), fromInt(3))).toBe(fromInt(6));
    expect(mul(Q_HALF, Q_HALF)).toBe(fromFloat(0.25));
    expect(mul(fromInt(-3), fromInt(4))).toBe(fromInt(-12));
    expect(mul(fromInt(-3), fromInt(-4))).toBe(fromInt(12));
    expect(mul(Q_ZERO, Q_MAX)).toBe(0);
  });
  it('half-up tie policy: 0.5 raw rounds to 1', () => {
    expect(mul(1, Q_HALF)).toBe(1);
  });
  it('overflow saturates', () => {
    expect(mul(fromInt(300), fromInt(300))).toBe(Q_MAX);
    expect(mul(fromInt(-300), fromInt(300))).toBe(Q_MIN);
  });
  it('property: <= 1 ULP vs exact product (20000 seeded pairs)', () => {
    const r = lcg(42);
    for (let i = 0; i < 20000; i++) {
      const a = fromFloat((r() * 2 - 1) * 180);
      const b = fromFloat((r() * 2 - 1) * 180);
      const exact = (a / 65536) * (b / 65536);
      expect(Math.abs(toFloat(mul(a, b)) - exact)).toBeLessThanOrEqual(ULP);
    }
  });
});

describe('div', () => {
  it('exact + fractional', () => {
    expect(div(fromInt(6), fromInt(3))).toBe(fromInt(2));
    expect(div(fromInt(-6), fromInt(3))).toBe(fromInt(-2));
    expect(Math.abs(toFloat(div(Q_ONE, fromInt(3))) - 1 / 3)).toBeLessThanOrEqual(ULP);
  });
  it('divide by zero saturates by sign', () => {
    expect(div(Q_ONE, 0)).toBe(Q_MAX);
    expect(div(-Q_ONE, 0)).toBe(Q_MIN);
  });
  it('overflow saturates', () => {
    expect(div(fromInt(30000), Q_HALF)).toBe(Q_MAX);
  });
  it('property: <= 1 ULP (10000 seeded pairs, no saturation zone)', () => {
    const r = lcg(7);
    for (let i = 0; i < 10000; i++) {
      const a = fromFloat((r() * 2 - 1) * 100);
      const b = fromFloat((r() * 99.75 + 0.25) * (r() < 0.5 ? -1 : 1));
      const exact = (a / 65536) / (b / 65536);
      expect(Math.abs(toFloat(div(a, b)) - exact)).toBeLessThanOrEqual(ULP);
    }
  });
});

describe('sqrt', () => {
  it('perfect squares exact', () => {
    expect(sqrt(fromInt(4))).toBe(fromInt(2));
    expect(sqrt(fromInt(100))).toBe(fromInt(10));
    expect(sqrt(Q_ONE)).toBe(Q_ONE);
    expect(sqrt(Q_ZERO)).toBe(0);
  });
  it('negative -> 0', () => {
    expect(sqrt(fromInt(-5))).toBe(0);
  });
  it('sqrt(2) within 1 ULP', () => {
    expect(Math.abs(toFloat(sqrt(fromInt(2))) - Math.SQRT2)).toBeLessThanOrEqual(ULP * 1.001);
  });
  it('sweep: <= 1 ULP vs Math.sqrt of quantized input (5000 samples)', () => {
    for (let i = 0; i < 5000; i++) {
      const q = fromFloat(i * 6.4);
      expect(Math.abs(toFloat(sqrt(q)) - Math.sqrt(toFloat(q)))).toBeLessThanOrEqual(ULP * 1.001);
    }
  });
});

describe('helpers', () => {
  it('abs/neg MIN edge saturates', () => {
    expect(abs(Q_MIN)).toBe(Q_MAX);
    expect(neg(Q_MIN)).toBe(Q_MAX);
    expect(abs(fromInt(-5))).toBe(fromInt(5));
    expect(neg(fromInt(5))).toBe(fromInt(-5));
  });
  it('min/max/clamp', () => {
    expect(min(fromInt(2), fromInt(3))).toBe(fromInt(2));
    expect(max(fromInt(2), fromInt(3))).toBe(fromInt(3));
    expect(clamp(fromInt(15), fromInt(0), fromInt(10))).toBe(fromInt(10));
    expect(clamp(fromInt(-5), fromInt(0), fromInt(10))).toBe(fromInt(0));
  });
  it('lerp endpoints + midpoint', () => {
    const a = fromInt(0);
    const b = fromInt(10);
    expect(lerp(a, b, Q_ZERO)).toBe(a);
    expect(lerp(a, b, Q_ONE)).toBe(b);
    expect(lerp(a, b, Q_HALF)).toBe(fromInt(5));
  });
  it('mulInt exact for small ints', () => {
    expect(mulInt(fromFloat(1.5), 3)).toBe(fromFloat(4.5));
  });
});

describe('determinism contract', () => {
  it('same inputs -> bit-identical outputs (5000-op battery, re-run)', () => {
    const run = (): number[] => {
      const r = lcg(1234);
      const out: number[] = [];
      for (let i = 0; i < 5000; i++) {
        const a = fromFloat((r() * 2 - 1) * 180);
        const b = fromFloat((r() * 2 - 1) * 180);
        out.push(add(a, b), sub(a, b), mul(a, b), div(a, b || Q_ONE), sqrt(abs(a)));
      }
      return out;
    };
    expect(run()).toEqual(run());
  });
});
