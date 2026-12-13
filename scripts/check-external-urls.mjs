import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const DIST_DIR = 'dist';
const ALLOWLIST = ['http://www.w3.org/', 'https://www.w3.org/'];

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
  const files = walk(DIST_DIR).filter((f) => /\.(js|css|html|json)$/i.test(f));
  const re = /https?:\/\/[^\s"'`<>()]+/g;
  const findings = [];
  for (const file of files) {
    const matches = readFileSync(file, 'utf8').match(re) ?? [];
    for (const url of matches) {
      if (ALLOWLIST.some((p) => url.startsWith(p))) continue;
      findings.push(`${relative(DIST_DIR, file)} -> ${url}`);
    }
  }
  if (findings.length === 0) console.log('PASS: no external URLs');
  else {
    console.warn('WARN: URL strings found (Day 1 warning-only; hard gate Day 46):');
    findings.forEach((f) => console.warn('  ' + f));
  }
} catch {
  console.error('FAIL: dist/ not found. Run `npm run build` first.');
  process.exit(1);
}
