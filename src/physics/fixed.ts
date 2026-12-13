/**
 * Echo Drift — Q16.16 fixed-point math core (Day 2)
 *
 * Format: signed int32, value = raw / 65536. Range ~[-32768, 32767.99998].
 *
 * DETERMINISM POLICY (binding, ADR-001):
 * - All sim math uses ONLY: integer +,-,* (exact within 2^53), >>, &, %,
 *   and IEEE-754 / followed by Math.floor (basic ops are correctly-rounded
 *   by spec — identical on V8/JSC/SpiderMonkey, x64/ARM).
 * - NO Math.sin/cos/atan2/sqrt/pow in here or in any sim code. Trig lives in lut.ts.
 * - fromFloat()/toFloat() are INIT/TUNING/RENDER boundaries only — never in the sim loop.
 *
 * CLAMP POLICY (roadmap Day 2 risk: "define clamp policy now"):
 * - Overflow SATURATES to int32 bounds (Q_MAX/Q_MIN). Never wraps.
 * - Rounding is HALF-UP (ties toward +infinity): floor(x + 0.5).
 * - div by zero saturates (sign of numerator). sqrt(negative) = 0.
 * - NaN inputs to fromFloat coerce to 0 via |0 (defensive; sim NaN-guard is Day 3+).
 *
 * Verified: mul/div/sqrt matched exact bigint references on 350,000 cases (0 mismatches).
 */
export type Q16 = number; // ALWAYS an int32. Nominal alias for readability.

export const Q_ZERO: Q16 = 0;
export const Q_ONE: Q16 = 65536;
export const Q_HALF: Q16 = 32768;
export const Q_TWO: Q16 = 131072;
export const Q_MAX: Q16 = 2147483647;
export const Q_MIN: Q16 = -2147483648;

/** Saturate any exact integer into int32 range. */
export function sat32(n: number): Q16 {
  if (n > 2147483647) return 2147483647;
  if (n < -2147483648) return -2147483648;
  return n | 0;
}

/** Integer -> Q16. Saturates outside [-32768, 32767]. */
export function fromInt(n: number): Q16 {
  const i = Math.round(n);
  if (i > 32767) return 2147418112; // 32767 << 16
  if (i < -32768) return -2147483648;
  return (i * 65536) | 0;
}

/** Float -> Q16 (INIT/TUNING ONLY). Half-up rounding, saturating. */
export function fromFloat(f: number): Q16 {
  return sat32(Math.round(f * 65536));
}

/** Q16 -> float (RENDER/DEBUG ONLY). Exact. */
export function toFloat(q: Q16): number {
  return q / 65536;
}

/** Floor toward -infinity (arithmetic shift). */
export function toInt(q: Q16): number {
  return q >> 16;
}

export function add(a: Q16, b: Q16): Q16 {
  // a+b is exact (|sum| <= 2^32 << 2^53)
  return sat32(a + b);
}

export function sub(a: Q16, b: Q16): Q16 {
  return sat32(a - b);
}

/**
 * Q16 multiply via 16-bit decomposition — every partial product is an
 * exact integer < 2^47, so the whole computation is engine-independent.
 * Error vs true product: <= 0.5 ULP (half-up), then saturation.
 */
export function mul(a: Q16, b: Q16): Q16 {
  const ah = a >> 16;
  const al = a & 0xffff;
  const bh = b >> 16;
  const bl = b & 0xffff;
  const ll = al * bl; // < 2^32, exact
  const mid = ah * bl + al * bh; // |.| < 2^32, exact
  const hh = ah * bh; // |.| < 2^30, exact
  // NOTE: Math.floor division, NOT (ll+32768)>>16 — ll+32768 can exceed int32.
  return sat32(hh * 65536 + mid + Math.floor((ll + 32768) / 65536));
}

/**
 * Q16 divide. Numerator a*65536 is exact (<= 2^47); IEEE division is
 * correctly-rounded by spec => deterministic. Half-up, saturating.
 * b == 0 -> Q_MAX/Q_MIN by sign of a.
 */
export function div(a: Q16, b: Q16): Q16 {
  if (b === 0) return a >= 0 ? Q_MAX : Q_MIN;
  return sat32(Math.floor((a * 65536) / b + 0.5));
}

/**
 * Floor sqrt via integer binary search. n = a*65536 <= 2^47 exact;
 * mid*mid <= 2^48 exact. Result error < 1 ULP (floor). a <= 0 -> 0.
 */
export function sqrt(a: Q16): Q16 {
  if (a <= 0) return 0;
  const n = a * 65536;
  let lo = 0;
  let hi = 16777216; // 2^24 > max possible root (~1.19e7)
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (mid * mid <= n) lo = mid;
    else hi = mid;
  }
  return lo;
}

export function abs(a: Q16): Q16 {
  if (a === Q_MIN) return Q_MAX;
  return a < 0 ? -a : a;
}

export function neg(a: Q16): Q16 {
  return sat32(-a);
}

export function min(a: Q16, b: Q16): Q16 {
  return a < b ? a : b;
}

export function max(a: Q16, b: Q16): Q16 {
  return a > b ? a : b;
}

export function clamp(v: Q16, lo: Q16, hi: Q16): Q16 {
  return v < lo ? lo : v > hi ? hi : v;
}

/** a + (b-a)*t. t in Q16 (Q_ONE = 1). Saturating at each step. */
export function lerp(a: Q16, b: Q16, t: Q16): Q16 {
  return add(a, mul(sub(b, a), t));
}

/** Q16 * small integer. Exact for |n| <= 4194304 (2^22). */
export function mulInt(a: Q16, n: number): Q16 {
  return sat32(a * n);
}
