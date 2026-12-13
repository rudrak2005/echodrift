import { test } from 'vitest';
import { sinQ16 } from '../src/physics/lut';

// Vitest 5 API: `bench` top-level export nahi — test-context fixture hai.
// Ye file benchmark.include (tests/**/*.bench.ts) se match hoti hai:
// `vitest run` isse SKIP karta hai, `npm run bench` isse chalata hai.
// Informational comparison — speed CI gate NAHI hai (machine-dependent).

const ANGLES: number[] = [];
let s = 123456789;
for (let i = 0; i < 4096; i++) {
  s = (Math.imul(s, 1664525) + 1013904223) | 0;
  ANGLES.push(((s >>> 0) % (2 * 411775)) - 411775);
}

test('sinQ16 x4096 (LUT)', async ({ bench }) => {
  await bench('sinQ16', () => {
    let acc = 0;
    for (let i = 0; i < ANGLES.length; i++) acc += sinQ16(ANGLES[i]!);
    if (acc === 0x7fffffff) console.log(acc); // dead-code elimination guard
  }).run();
});

test('Math.sin x4096 (baseline)', async ({ bench }) => {
  await bench('Math.sin', () => {
    let acc = 0;
    for (let i = 0; i < ANGLES.length; i++) acc += Math.sin(ANGLES[i]! / 65536);
    if (acc === 0x7fffffff) console.log(acc);
  }).run();
});
