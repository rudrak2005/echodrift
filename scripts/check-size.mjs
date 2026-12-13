import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { gzipSync } from 'node:zlib';

const DIST_DIR = 'dist';
const LIMIT_BYTES = 1_300_000; // 1.3 MB gzip budget

function walk(dir) {
  const files = [];
  for (const entry of readdirSync(dir)) {
    const p = join(dir, entry);
    if (statSync(p).isDirectory()) files.push(...walk(p));
    else files.push(p);
  }
  return files;
}

try {
  const files = walk(DIST_DIR).filter((f) => !f.endsWith('.map') && !f.endsWith('stats.html'));
  let total = 0;
  console.log('Echo Drift bundle size report');
  for (const file of files) {
    const raw = readFileSync(file);
    const gz = gzipSync(raw, { level: 9 });
    total += gz.length;
    console.log(`${relative(DIST_DIR, file)} -> gzip ${(gz.length / 1024).toFixed(1)} KB`);
  }
  console.log(`Total gzip: ${(total / 1000).toFixed(1)} KB / Budget: 1300 KB`);
  if (total > LIMIT_BYTES) {
    console.error('FAIL: bundle budget exceeded');
    process.exit(1);
  }
  console.log('PASS: bundle size gate');
} catch (error) {
  console.error('FAIL: run `npm run build` first.');
  console.error(error);
  process.exit(1);
}
