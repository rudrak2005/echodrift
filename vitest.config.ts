import { defineConfig } from 'vitest/config';

// Root-anchored include: sirf asli tests/ folder scan hoga.
// Vitest ka default '**/*.test.ts' har folder scan karta hai — backup
// folders ke purane tests isliye fail ho rahe the. Ye config fix karta hai.
// Future ke saare day*-backup-* folders bhi exclude hain.
export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    exclude: [
      '**/node_modules/**',
      '**/dist/**',
      '**/*-backup-*/**',
      '**/.backups/**',
    ],
    benchmark: {
      include: ['tests/**/*.bench.ts'],
    },
  },
});
