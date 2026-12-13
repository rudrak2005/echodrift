# ADR-002 — Hybrid Ghost Serialization
Status: ACCEPTED (Day 1)
LOCAL: 20 Hz delta keyframes (6B: dx i16, dy i16, angle i8, wheel u8) ~3.88 KiB gz/ghost.
SHARE: RLE inputs ~376B -> ~502 base64url chars -> shareableURL same-seed challenges.
Reason: input-only ghosts desync on mutation; keyframe-only sharing URL me fit nahi hota.
