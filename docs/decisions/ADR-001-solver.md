# ADR-001 — Custom Q16.16 Fixed-Point Solve
Status: ACCEPTED (Day 1)
Decision: Custom Q16.16 solver (~15-30 KB) + LUT trig for bit-identical determinism.
Fallback: tuning >2 weeks (Day 15 gate) -> Box2D-WASM (~120-165 KB gz).
Rejected: Rapier2D (too big), Matter.js (unstable springs), Planck (no cross-browser determinism).
