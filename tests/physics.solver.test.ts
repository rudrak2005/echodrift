import { describe, expect, it } from 'vitest';
import {
  createCar, stepCar, hashState, localToWorld, getWheelWorld,
  DEFAULT_TUNING,
  type CarState, type CarTuning,
} from '../src/physics/car';
import {
  buildTerrain, greyboxTrack, makeSegment, sampleTerrain,
  terrainHeightAt,
} from '../src/physics/terrain';
import { Q_ZERO, Q_ONE, fromFloat, toFloat } from '../src/physics/fixed';

const ZERO_INPUT = { throttle: Q_ZERO, brake: Q_ZERO };
const FULL_THROTTLE = { throttle: Q_ONE, brake: Q_ZERO };

function flatTerrain(): ReturnType<typeof buildTerrain> {
  return buildTerrain([
    { x: fromFloat(-20), y: fromFloat(0) },
    { x: fromFloat(20),  y: fromFloat(0) },
  ]);
}

describe('terrain builder + sampler', () => {
  it('makeSegment computes a plausible upward normal', () => {
    const s = makeSegment(fromFloat(0), fromFloat(0), fromFloat(1), fromFloat(0));
    // Flat horizontal segment: normal should point up -> (0, -1) in Q16
    expect(Math.abs(toFloat(s.nx))).toBeLessThan(0.01);
    expect(Math.abs(toFloat(s.ny) - (-1))).toBeLessThan(0.02);
  });
  it('sampleTerrain lerps correctly', () => {
    const t = buildTerrain([
      { x: fromFloat(0), y: fromFloat(0) },
      { x: fromFloat(10), y: fromFloat(-5) },
    ]);
    const s = sampleTerrain(t, fromFloat(5));
    expect(s).not.toBeNull();
    expect(Math.abs(toFloat(s!.y) - (-2.5))).toBeLessThan(0.02);
  });
  it('sampleTerrain returns null outside bounds', () => {
    const t = flatTerrain();
    expect(sampleTerrain(t, fromFloat(-50))).toBeNull();
    expect(sampleTerrain(t, fromFloat(50))).toBeNull();
  });
  it('terrainHeightAt helper', () => {
    const h = terrainHeightAt(flatTerrain(), fromFloat(3));
    expect(h).not.toBeNull();
    expect(Math.abs(toFloat(h!))).toBeLessThan(0.01);
  });
  it('greyboxTrack has 5 segments with expected endpoints', () => {
    const t = greyboxTrack();
    expect(t.length).toBe(5);
    expect(toFloat(t[0]!.x0)).toBe(-10);
    expect(toFloat(t[4]!.x1)).toBe(20);
  });
});

describe('car create + helpers', () => {
  it('createCar produces resting state', () => {
    const c = createCar(fromFloat(0), fromFloat(-2));
    expect(c.vx).toBe(0);
    expect(c.vy).toBe(0);
    expect(c.angVel).toBe(0);
    expect(c.wheel0Comp).toBe(0);
    expect(c.wheel1Comp).toBe(0);
  });
  it('localToWorld with angle=0 returns identity', () => {
    const c = createCar(fromFloat(5), fromFloat(10));
    const w = localToWorld(c, fromFloat(1), fromFloat(2));
    expect(Math.abs(toFloat(w.wx) - 6)).toBeLessThan(0.01);
    expect(Math.abs(toFloat(w.wy) - 12)).toBeLessThan(0.01);
  });
  it('getWheelWorld returns two distinct wheels', () => {
    const c = createCar(fromFloat(0), fromFloat(0));
    const [w0, w1] = getWheelWorld(c, DEFAULT_TUNING);
    const dx = Math.abs(toFloat(w1.x) - toFloat(w0.x));
    expect(dx).toBeGreaterThan(0.5);
  });
});

describe('solver physics behaviour', () => {
  it('falls under gravity when airborne', () => {
    const t = flatTerrain();
    let s = createCar(fromFloat(0), fromFloat(-5)); // 5 units above terrain
    for (let i = 0; i < 30; i++) s = stepCar(s, ZERO_INPUT, t, DEFAULT_TUNING);
    expect(toFloat(s.vy)).toBeGreaterThan(0); // +y is DOWN -> vy grows positive
    expect(toFloat(s.y)).toBeGreaterThan(-5);
  });

  it('settles on flat terrain within 120 steps (stable spring)', () => {
    const t = flatTerrain();
    // Start 1 unit above ground; spring should push it to rest
    let s = createCar(fromFloat(0), fromFloat(-1.0));
    for (let i = 0; i < 120; i++) s = stepCar(s, ZERO_INPUT, t, DEFAULT_TUNING);
    // Velocity near zero
    expect(Math.abs(toFloat(s.vx))).toBeLessThan(0.1);
    expect(Math.abs(toFloat(s.vy))).toBeLessThan(0.1);
    expect(Math.abs(toFloat(s.angVel))).toBeLessThan(0.1);
    // Wheel compression > 0 (resting on ground)
    expect(toFloat(s.wheel0Comp)).toBeGreaterThan(0);
    expect(toFloat(s.wheel1Comp)).toBeGreaterThan(0);
  });

  it('throttle accelerates forward on flat ground', () => {
    const t = flatTerrain();
    // Pre-settle first
    let s = createCar(fromFloat(0), fromFloat(-1.0));
    for (let i = 0; i < 60; i++) s = stepCar(s, ZERO_INPUT, t, DEFAULT_TUNING);
    const xStart = s.x;
    for (let i = 0; i < 60; i++) s = stepCar(s, FULL_THROTTLE, t, DEFAULT_TUNING);
    expect(toFloat(s.x)).toBeGreaterThan(toFloat(xStart));
    expect(toFloat(s.vx)).toBeGreaterThan(0);
  });

  it('rolls downhill on a slope (gravity component along surface)', () => {
    const t = buildTerrain([
      { x: fromFloat(-10), y: fromFloat(0) },
      { x: fromFloat(10),  y: fromFloat(5) }, // slopes DOWN (+y = down)
    ]);
    let s = createCar(fromFloat(0), fromFloat(-1.0));
    for (let i = 0; i < 60; i++) s = stepCar(s, ZERO_INPUT, t, DEFAULT_TUNING);
    for (let i = 0; i < 120; i++) s = stepCar(s, ZERO_INPUT, t, DEFAULT_TUNING);
    expect(toFloat(s.x)).toBeGreaterThan(0); // rolled downhill to +x
  });

  it('brake dampens angular + linear velocity', () => {
    const t = flatTerrain();
    let s = createCar(fromFloat(0), fromFloat(-1.0));
    for (let i = 0; i < 60; i++) s = stepCar(s, FULL_THROTTLE, t, DEFAULT_TUNING);
    const vBefore = Math.abs(toFloat(s.vx)) + Math.abs(toFloat(s.vy));
    for (let i = 0; i < 60; i++) s = stepCar(s, { throttle: Q_ZERO, brake: Q_ONE }, t, DEFAULT_TUNING);
    const vAfter = Math.abs(toFloat(s.vx)) + Math.abs(toFloat(s.vy));
    expect(vAfter).toBeLessThan(vBefore);
  });

  it('wheel compression stays within maxCompression clamp', () => {
    const t = flatTerrain();
    let s = createCar(fromFloat(0), fromFloat(1.0)); // slam into ground from above
    let maxComp = 0;
    for (let i = 0; i < 60; i++) {
      s = stepCar(s, ZERO_INPUT, t, DEFAULT_TUNING);
      maxComp = Math.max(maxComp, toFloat(s.wheel0Comp), toFloat(s.wheel1Comp));
    }
    expect(maxComp).toBeLessThanOrEqual(toFloat(DEFAULT_TUNING.maxCompression) + 0.01);
  });
});

describe('determinism contract', () => {
  it('identical inputs produce bit-identical state hashes (1000 steps)', () => {
    const t = greyboxTrack();
    const run = (): number[] => {
      let s = createCar(fromFloat(-8), fromFloat(-1.0));
      const hashes: number[] = [];
      for (let i = 0; i < 1000; i++) {
        const throttle = i < 200 ? Q_ONE : (i < 250 ? Q_ZERO : fromFloat(0.5));
        s = stepCar(s, { throttle, brake: Q_ZERO }, t, DEFAULT_TUNING);
        if (i % 50 === 0) hashes.push(hashState(s));
      }
      return hashes;
    };
    expect(run()).toEqual(run());
  });

  it('tuning table change produces DIFFERENT behaviour (feel is externalised)', () => {
    const t = flatTerrain();
    const stiff: CarTuning = { ...DEFAULT_TUNING, springK: fromFloat(0.4) };
    const soft: CarTuning = { ...DEFAULT_TUNING, springK: fromFloat(0.08) };

    const run = (tuning: CarTuning) => {
      let s = createCar(fromFloat(0), fromFloat(-0.5));
      for (let i = 0; i < 60; i++) s = stepCar(s, ZERO_INPUT, t, tuning);
      return { y: s.y, vy: s.vy, comp: s.wheel0Comp };
    };
    const a = run(stiff);
    const b = run(soft);
    // Different spring constants must yield measurably different settling behaviou
    expect(Math.abs(toFloat(a.comp) - toFloat(b.comp))).toBeGreaterThan(0.005);
  });
});
