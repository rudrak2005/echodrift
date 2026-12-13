# DAY 1 — Scaffold & Bundle Governance
Status: FILES READY ✅ · Runtime verify PENDING ⬜

## ✅ Aaj kya bana
package.json (pixi 8.22.0 pin) · tsconfig · vite.config (analyze mode) · index.html (zero external) ·
src/main.ts (webgpu->webgl->canvas, DPR cap 2, greybox smoke) · vite-env.d.ts ·
check-size.mjs (HARD GATE 1.3 MB gzip) · check-external-urls.mjs (warn-only, Day 46 hard) ·
.env.example (2 flags) · .gitignore · CI (typecheck/build/size/audit/urls + optional deploy) ·
README · env-map · ADR-001/002/003

## ⬜ Aaj kya baki (tum karoge)
- [ ] npm install
- [ ] npm run dev -> blue block + ground dikhe
- [ ] npm run build && npm run size:check -> PASS
- [ ] git add -A && git commit -m "chore: day-1 scaffold + bundle-size gate"

## 🔑 Env aaj: .env.example REQUIRED / .env OPTIONAL / secrets NONE
## 📦 Install aaj: sirf `npm install`
## 🎨 Assets aaj: NONE (greybox rule; pehle assets Day 27 audio, Day 51+ art)

## ⏭️ Kal Day 2: Q16.16 fixed.ts + lut.ts + tests (naya package: vitest)
