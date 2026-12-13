# Echo Drift
Deterministic portrait-first browser physics ghost-racer. Day 1: scaffold + size gate.

## Setup
Node 20+ chahiye.
npm install
npm run dev        # http://localhost:5173

## Scripts
dev / typecheck / build / preview / size:check / urls:check / analyze / pages:deploy

## Rules
- Bundle <= 1.3 MB gzip (CI enforced)
- Zero external URLs (Poki policy)
- pixi.js exact 8.22.0 pin — minor bump mat karo
- No secrets at MVP; .env optional (defaults fallback)

## Docs
docs/day1.md (daily report) · docs/env-map.md (env timeline) · docs/decisions/ (ADRs)
