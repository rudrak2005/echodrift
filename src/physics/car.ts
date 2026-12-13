/**
 * Echo Drift — 2D suspension solver (Day 3)
 *
 * Semi-implicit (symplectic) Euler integration in Q16.16 fixed-point.
 * Stiff springs stay stable because velocity updates precede position updates.
 *
 * All math is integer-only (fixed.ts ops). NO Math.sin/cos/sqrt in sim loop.
 * Deterministic across Chrome/Safari/Firefox × x64/ARM by construction.
 *
 * Architecture (Master Spec §16.4):
 *   chassis: rigid body {pos, vel, angle, angVel}
 *   wheel0, wheel1: spring-damper at local anchors (±wheelBase/2 from CoG)
 *   forces: gravity + spring-damper + throttle + drag + angDrag
 *
 * Coordinate: +x right, +y DOWN (Pixi convention; gravity = +Y).
 */
import {
  Q_ONE, Q_ZERO, Q_HALF,
  add, sub, mul, div, abs, neg, min, max, clamp,
  sat32, toFloat, fromFloat,
  type Q16,
} from './fixed';
import { sinQ16, cosQ16 } from './lut';
import type { Segment } from './terrain';
import { sampleTerrain } from './terrain';

/** Tunable feel parameters. All Q16.16. Committed with the solver. */
export interface CarTuning {
  mass: Q16;         // chassis mass
  inertia: Q16;      // rotational inertia
  wheelBase: Q16;    // distance between wheels (full width)
  wheelRadius: Q16;  // rest radius
  springK: Q16;      // stiffness
  springDamp: Q16;   // damping coefficient
  gravity: Q16;      // per-step^2 acceleration (Q16 units / step^2)
  throttle: Q16;     // drive force magnitude
  brake: Q16;        // brake damping multiplie
  airDrag: Q16;      // linear velocity drag
  angDrag: Q16;      // angular velocity drag
  maxCompression: Q16; // hard cap on wheel compression (0..wheelRadius)
}

/** Default feel: bouncy but controllable, ~60 Hz stepping. */
export const DEFAULT_TUNING: CarTuning = {
  // UNITS: per-STEP (dt = 1 step @ 60 Hz), NOT per-second.
  // Stability: omega_step = sqrt(k/m) < 2 for symplectic Euler.
  // k=0.2 -> omega=0.447 (period ~14 steps) = bouncy buggy, stable.
  mass:           fromFloat(1.0),
  inertia:        fromFloat(0.6),
  wheelBase:      fromFloat(1.6),
  wheelRadius:    fromFloat(0.35),
  springK:        fromFloat(0.2),
  springDamp:     fromFloat(0.5),
  gravity:        fromFloat(0.028),
  throttle:       fromFloat(0.12),
  brake:          fromFloat(0.4),
  airDrag:        fromFloat(0.35),
  angDrag:        fromFloat(0.25),
  maxCompression: fromFloat(0.30),
};

export interface CarState {
  x: Q16;        // chassis CoG x
  y: Q16;        // chassis CoG y
  vx: Q16;
  vy: Q16;
  angle: Q16;    // Q16 radians
  angVel: Q16;
  // Wheel compressions (0 = resting, >0 = compressed). Used by ghost keyframes.
  wheel0Comp: Q16;
  wheel1Comp: Q16;
}

export interface CarInput {
  throttle: Q16; // 0..Q_ONE (hold duration accumulator)
  brake: Q16;    // 0..Q_ONE
}

export interface WheelWorld {
  x: Q16;
  y: Q16;
  compression: Q16;
}

/** Create a fresh car at given position, wheels resting, no velocity. */
export function createCar(x: Q16, y: Q16, angle: Q16 = Q_ZERO): CarState {
  return {
    x, y,
    vx: Q_ZERO, vy: Q_ZERO,
    angle, angVel: Q_ZERO,
    wheel0Comp: Q_ZERO, wheel1Comp: Q_ZERO,
  };
}

/** Local anchor of wheel i (0=rear, 1=front) relative to CoG. */
function wheelAnchorLocal(i: number, t: CarTuning): { lx: Q16; ly: Q16 } {
  const halfBase = div(t.wheelBase, fromFloat(2));
  const lx = i === 0 ? neg(halfBase) : halfBase;
  const ly = fromFloat(0.1); // slightly below CoG (typical for buggies)
  return { lx, ly };
}

/** Rotate + translate local point into world space. */
export function localToWorld(
  state: CarState,
  lx: Q16,
  ly: Q16,
): { wx: Q16; wy: Q16 } {
  const c = cosQ16(state.angle);
  const s = sinQ16(state.angle);
  const wx = add(state.x, sub(mul(lx, c), mul(ly, s)));
  const wy = add(state.y, add(mul(lx, s), mul(ly, c)));
  return { wx, wy };
}

/** Compute world positions of both wheels (used by renderer + contact). */
export function getWheelWorld(state: CarState, t: CarTuning): [WheelWorld, WheelWorld] {
  const a0 = wheelAnchorLocal(0, t);
  const a1 = wheelAnchorLocal(1, t);
  const w0 = localToWorld(state, a0.lx, a0.ly);
  const w1 = localToWorld(state, a1.lx, a1.ly);
  // Wheel center = anchor + downward offset (approximate — for contact we use anchor bottom)
  const downX = neg(sinQ16(state.angle));
  const downY = cosQ16(state.angle);
  const r = t.wheelRadius;
  return [
    { x: add(w0.wx, mul(downX, sub(r, state.wheel0Comp))),
      y: add(w0.wy, mul(downY, sub(r, state.wheel0Comp))),
      compression: state.wheel0Comp },
    { x: add(w1.wx, mul(downX, sub(r, state.wheel1Comp))),
      y: add(w1.wy, mul(downY, sub(r, state.wheel1Comp))),
      compression: state.wheel1Comp },
  ];
}

/**
 * Apply wheel contact force. Returns {Fx, Fy, torque} applied at chassis CoG.
 * Compression convention: 0 at rest, grows positive when wheel is pushed in.
 */
function wheelContact(
  state: CarState,
  anchor: { lx: Q16; ly: Q16 },
  prevComp: Q16,
  terrain: readonly Segment[],
  t: CarTuning,
): { Fx: Q16; Fy: Q16; torque: Q16; newComp: Q16 } {
  const w = localToWorld(state, anchor.lx, anchor.ly);
  // Wheel bottom point = anchor + (radius - comp) in chassis-down direction
  const downX = neg(sinQ16(state.angle));
  const downY = cosQ16(state.angle);
  const reach = t.wheelRadius; // rest length — prevComp feedback caused period-2 alternation
  const bottomX = add(w.wx, mul(downX, reach));
  const bottomY = add(w.wy, mul(downY, reach));

  const sample = sampleTerrain(terrain, bottomX);
  if (!sample) {
    // Off-terrain: wheel unloads (compression decays toward 0)
    const decay = mul(prevComp, fromFloat(0.9));
    return { Fx: Q_ZERO, Fy: Q_ZERO, torque: Q_ZERO, newComp: decay };
  }

  // Penetration: wheel bottom below terrain surface (remember +y is DOWN).
  // pen = bottomY - terrainY (>0 means compressed)
  const pen = sub(bottomY, sample.y);
  const compression = clamp(pen, Q_ZERO, t.maxCompression);

  // Compression velocity (finite difference vs previous frame)
  const compVel = sub(compression, prevComp);

  // Spring + damper force along terrain normal (points UP-OUT of surface)
  const rawF = add(mul(t.springK, compression), mul(t.springDamp, compVel));
  const fMag = max(rawF, Q_ZERO); // damper resists compression; suspension pushes, never pulls
  const Fx = mul(fMag, sample.nx);
  const Fy = mul(fMag, sample.ny);

  // Torque = r × F, where r = (anchor world - CoG)
  const rx = sub(w.wx, state.x);
  const ry = sub(w.wy, state.y);
  const torque = sub(mul(rx, Fy), mul(ry, Fx));

  return { Fx, Fy, torque, newComp: compression };
}

/**
 * Step the simulation by ONE fixed-timestep frame (1/60 s).
 * Pure function: returns new state, does not mutate input.
 * Deterministic for identical (state, input, terrain, tuning).
 */
export function stepCar(
  state: CarState,
  input: CarInput,
  terrain: readonly Segment[],
  t: CarTuning,
): CarState {
  // 1. Gather forces
  let Fx = Q_ZERO;
  let Fy = mul(t.mass, t.gravity); // gravity
  let torque = Q_ZERO;

  // Air drag on linear velocity
  Fx = sub(Fx, mul(t.airDrag, state.vx));
  Fy = sub(Fy, mul(t.airDrag, state.vy));
  // Angular drag
  torque = sub(torque, mul(t.angDrag, state.angVel));

  // Throttle: drive force along chassis-forward direction (rotated +x axis)
  const fwdX = cosQ16(state.angle);
  const fwdY = sinQ16(state.angle);
  const driveMag = mul(t.throttle, input.throttle);
  Fx = add(Fx, mul(driveMag, fwdX));
  Fy = add(Fy, mul(driveMag, fwdY));

  // Brake: extra angular damping when braking
  if (input.brake > Q_ZERO) {
    torque = sub(torque, mul(mul(t.brake, input.brake), state.angVel));
    // Also bleed linear speed
    Fx = sub(Fx, mul(mul(t.brake, input.brake), state.vx));
    Fy = sub(Fy, mul(mul(t.brake, input.brake), state.vy));
  }

  // 2. Wheel contacts (use current state — semi-implicit keeps this stable)
  const a0 = wheelAnchorLocal(0, t);
  const a1 = wheelAnchorLocal(1, t);
  const c0 = wheelContact(state, a0, state.wheel0Comp, terrain, t);
  const c1 = wheelContact(state, a1, state.wheel1Comp, terrain, t);
  Fx = add(Fx, c0.Fx);
  Fy = add(Fy, c0.Fy);
  torque = add(torque, c0.torque);
  Fx = add(Fx, c1.Fx);
  Fy = add(Fy, c1.Fy);
  torque = add(torque, c1.torque);

  // 3. Symplectic Euler: update velocity FIRST, then position
  const ax = div(Fx, t.mass);
  const ay = div(Fy, t.mass);
  const angAccel = div(torque, t.inertia);

  const newVx = add(state.vx, ax);
  const newVy = add(state.vy, ay);
  const newAngVel = add(state.angVel, angAccel);

  const newX = add(state.x, newVx);
  const newY = add(state.y, newVy);
  const newAngle = add(state.angle, newAngVel);

  // 4. NaN guard (Day 3: coarse clamp; Day 4+ adds explicit reset-to-checkpoint)
  const clampV = fromFloat(30);
  const clampA = fromFloat(8);
  return {
    x: newX,
    y: newY,
    vx: clamp(newVx, neg(clampV), clampV),
    vy: clamp(newVy, neg(clampV), clampV),
    angle: newAngle,
    angVel: clamp(newAngVel, neg(clampA), clampA),
    wheel0Comp: c0.newComp,
    wheel1Comp: c1.newComp,
  };
}

/** Hash the state into a single Q16 for parity tests. Deterministic & cheap. */
export function hashState(s: CarState): Q16 {
  // Combine with prime-ish multipliers; overflow saturates (fixed.ts policy)
  let h = s.x;
  h = add(h, mul(s.y, fromFloat(31)));
  h = add(h, mul(s.vx, fromFloat(997)));
  h = add(h, mul(s.vy, fromFloat(1013)));
  h = add(h, mul(s.angle, fromFloat(10007)));
  h = add(h, mul(s.angVel, fromFloat(15487)));
  h = add(h, mul(s.wheel0Comp, fromFloat(7)));
  h = add(h, mul(s.wheel1Comp, fromFloat(11)));
  return h;
}
