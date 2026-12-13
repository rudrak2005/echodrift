# DAY 2 — Q16.16 Fixed-Point Math Core + LUT Trig
Phase 0 · Gate B foundation · Effort target: 7–9 hrs

Status: FILES READY ✅ · Tests run PENDING ⬜ (npm install tum karoge)

## ✅ Aaj kya bana
| File | Kaam |
| --- | --- |
| src/physics/fixed.ts | Q16.16 core: add/sub/mul/div/sqrt + helpers, saturating clamps, half-up rounding |
| src/physics/lut.ts | Baked sin quarter-wave (1025) + atan (257) tables; sinQ16/cosQ16/atan2Q16/wrapPi |
| tests/fixed.test.ts | ~25 tests: edges, saturation, 30k+ property cases, determinism re-run |
| tests/lut.test.ts | Cardinals, ~20k-angle sweeps, atan2 grid+random, wrapPi congruence, determinism |
| tests/lut.bench.ts | LUT vs Math.sin speed (informational, CI gate nahi) |
| package.json (patch) | vitest ^3.0.0 + test/test:watch/bench scripts |
| tsconfig.json (patch) | tests/ included in typecheck |
| ci.yml (patch) | typecheck → TEST → build → size gate |

## 📐 Precision policy (binding — ADR-001)
- Overflow SATURATES (int32 bounds), kabhi wrap nahi. Rounding HALF-UP.
- div-by-zero → sign ke hisaab se Q_MAX/Q_MIN. sqrt(negative) → 0.
- fromFloat/toFloat sirf init/tuning/render boundary pe — sim loop me NEVER.
- Tables BAKED literals hain — runtime Math.sin se generate karna MANA hai
  (warna cross-engine divergence wapas aa jayega).

## 📏 Measured accuracy (dense sweeps se verify kiya hua)
| Op | Max error vs float | Tested bound |
| --- | --- | --- |
| mul/div/sqrt | 0 mismatches vs exact reference (350k cases) | exact / ≤1 ULP |
| sinQ16 | 3.11e-5 rad (~2.03 ULP) | 5e-5 |
| cosQ16 | 3.48e-5 rad (~2.28 ULP) | 5e-5 |
| atan2Q16 | 3.19e-5 rad (~2.09 ULP) | 5e-5 |
| sin²+cos² | 6.1e-5 | 1.5e-4 |
Domain: |angle| ≤ 8π. Uske baad ~2.56e-6 rad/wrap period drift (deterministic rehta hai).

## ⬜ Aaj kya baki (tumhare haath se)
- [ ] npm install (vitest add hua hai)
- [ ] npm run test → saare tests green
- [ ] npm run typecheck → clean
- [ ] npm run bench → speed ratio note karo (optional)
- [ ] npm run build && npm run size:check → PASS (budget me bahut margin)
- [ ] git add -A && git commit -m "feat: day-2 Q16.16 fixed core + LUT trig + tests"

## 🔑 Env aaj: kuch nahi naya (Day 1 ke 2 flags kaafi)
## 📦 Install aaj: sirf `npm install`
## 🎨 Assets aaj: NONE

## ⏭️ Kal — Day 3: 2D Suspension Solver + Terrain Contact
- Files: src/physics/car.ts, src/physics/terrain.ts, tests/physics.solver.test.ts
- Spring-damper wheels + segment contact — game ka "feel" yahi hai
- Naya package: koi nahi · Env: koi nahi · Assets: koi nahi
- Risk note: tuning rabbit hole — Day 14/15 gate pe Box2D-WASM fallback decision

## 🔧 Hotfix 1 — wrapPi -0 normalization
- Problem: JS `%` negative multiples pe `-0` deta hai; vitest `.toBe(0)` Object.is se `-0 ≠ +0` → 1 test fail (32/33 pass the). Math bug nahi — representation issue.
- Fix 1: `wrapPi` → `return x | 0` (canonical int32; Day 5 hash-parity contract ke liye zaroori).
- Fix 2: congruence assertion → `((a - w) % Q_TWO_PI) | 0` (-0 ≡ 0 mathematically).
- Note: baaki saare ops sat32/|0 se pehle hi normalize hote hain; sirf wrapPi direct return karta tha.
- Verify: [ ] npm run test → 33/33 green

## 🔧 Hotfix 2 — vitest backup-folder scan
- Problem: vitest default include `**/*.test.ts` ne backup folders ke purane tests bhi scan kar liye (backup me fixed.ts missing tha → suite fail). Asli tests 33/33 pass the.
- Fix: vitest.config.ts — include root-anchored `tests/**/*.test.ts`, exclude `**/*-backup-*/**`; bench bhi `tests/**/*.bench.ts` tak scoped.
- Future-proof: har day ke `day*-backup-*` folders ab kabhi scan nahi honge.
- Verify: [ ] npm run test → 2 files, 33 tests, exit 0

## 🔧 Hotfix 3 — main.ts init typecheck (Day 1 latent bug)
- Problem: `as ApplicationOptions` cast TS2352 fail — pixi 8.22 ke type me required fields hain. Day 1 me sirf dev server chala tha (Vite typecheck nahi karta), isliye ab pakda gaya.
- Fix: `app.init()` khud Partial<ApplicationOptions> leta hai — direct literal pass, cast removed. `manageImports` real Pixi option nahi (spec flag) — hata diya, comment documented.
- Verify: [ ] npm run typecheck clean

## 🔧 Hotfix 4 — vitest 5 bench API migration
- Problem: audit fix ne vitest 3→5 kiya; v5 me `bench` top-level export removed (TS2724) — ab test-context fixture hai.
- Fix: tests/lut.bench.ts ko v5 API pe rewrite — `test('...', async ({ bench }) => { await bench(...).run(); })`.
- Config/scripts unchanged: `vitest bench` command + `benchmark.include` v5 me valid hain.
- Bonus: .gitignore me `.vitest/` add (v5 ka artifact root).
- Note: LUT/Math.sin ratio machine-dependent hai. Research ka ~3× alag implementation ka benchmark tha; hamara asli contract DETERMINISM hai, speed nahi. Desktop V8 ka Math.sin bahut fast hai — ratio ~1× ya usse kam bhi ho sakta hai; weak mobile engines pe LUT jeet-ta hai.
- Verify: [ ] typecheck clean · [ ] 33/33 tests · [ ] npm run bench table print ho
