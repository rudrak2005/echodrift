# DAY 3 — 2D Suspension Solver + Terrain Contact
Phase 0 · Feel foundation · Effort target: 7–9 hrs

Status: FILES READY ✅ · Verify PENDING ⬜ (npm install NAHI, bas test run)

## ✅ Aaj kya bana
| File | Kaam |
| --- | --- |
| src/physics/car.ts | Rigid chassis + 2 spring-damper wheels, symplectic Euler, Q16.16-only |
| src/physics/terrain.ts | Ordered-segment terrain + contact sampling + greybox starter track |
| tests/physics.solver.test.ts | ~15 tests: builder, sampler, settle, throttle, slope, brake, clamp, determinism |
| package.json patch | sim:headless placeholder (Day 28 validator foundation) |

## 🏗️ Solver design (binding — ADR-001)
- Semi-implicit (symplectic) Euler: velocity update precedes position update → stiff springs stable
- All math integer-only via fixed.ts (mul/div/add/sub + LUT trig)
- Gravity = +Y (Pixi convention); wheel normal rotated -90° from tangent
- NaN guard: coarse velocity clamp ±30 units/step, angVel ±8 rad/step
- Tuning externalised to CarTuning table — feel iteration without code changes

## 📐 Determinism contract
- stepCar is a PURE function: same (state, input, terrain, tuning) → identical new state
- hashState combines all 8 fields with prime multipliers; saturating add
- 1000-step greybox-track hash sequence is bit-identical across runs (test enforces)
- Different tuning → different hashes (test enforces feel is externalised)

## ⬜ Aaj kya baki (tumhare haath se)
- [ ] npm run typecheck → clean
- [ ] npm run test → 15 solver tests + 33 Day 2 tests = 48 green
- [ ] npm run build && npm run size:check → PASS (expect ~165–175 KB gzip)
- [ ] git add -A && git commit -m "feat: day-3 suspension solver + terrain contact"

## 🔑 Env aaj: kuch nahi naya
## 📦 Install aaj: KUCH NAHI (koi naya package nahi)
## 🎨 Assets aaj: NONE (greybox)

## 🎯 Feel tuning notes (Day 14 gate ke liye)
- DEFAULT_TUNING me springK=220, damp=14 → "bouncy buggy" feel
- Agar 2 weeks me tune nahi hota → Day 14 Box2D-WASM fallback (ADR-001 trigger)
- Wheel maxCompression=0.30 → prevents tunneling under extreme loads

## ⏭️ Kal — Day 4: 60 Hz Fixed-Timestep Loop + Interpolation
- Files: src/core/loop.ts, src/core/state.ts (FSM skeleton), src/core/events.ts
- Accumulator with 0.25s clamp (spiral-of-death protection)
- Render interpolation for 120/144 Hz displays
- FSM: Boot → Preload → Playing → Crashed → RunEnd

## 🔧 Hotfix 1 — solver stability (3 real bugs, verified fix)
| Bug | Root cause | Fix |
| --- | --- | --- |
| Explosion (brake test vAfter=60=clamps) | Tuning per-second units thi; dt=1 step integrator me sqrt(220)=14.8 >> stability limit 2 | Per-step units: k=0.2, damp=0.5, throttle=0.12, brake=0.4, angDrag=0.25, inertia=0.6 |
| Anti-damping | F = k*x − c*v energy ADD karta tha | F = max(k*x + c*v, 0) — push-only suspension |
| comp=0 at rest (flip-flop) | reach = radius − prevComp feedback → comp[n]+comp[n−1]=const alternation | reach = radius (rest length); prevComp sirf compVel ke liye |

Verified (exact Q16 mirror, 8/8 checks): rest comp 0.07001 ≈ mg/2k=0.07 (theory match),
brake 0.369→0.005, stiff/soft comp diff 0.14, 1000-step hash determinism intact.
Bonus fix: hashState multiplier 100003 → 15487 (Q16 range ke andar).
Note: bundle size unchanged (154.8 KB) — solver abhi main.ts se imported nahi;
tree-shaking bahar rakhta hai. Day 5 greybox render me import hoga.
- Verify: [ ] npm run test → 49/49 · [ ] typecheck clean
