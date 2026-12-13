#!/usr/bin/env node
/**
 * Extracts the changelog section for a specific version tag (e.g., "v1.0.0" or "1.0.0")
 * from CHANGELOG.md for GitHub Releases.
 */
import fs from 'node:fs';
import path from 'node:path';

const rawArg = process.argv[2] || '';
const version = rawArg.replace(/^v/i, '').trim();

if (!version) {
  console.error('Usage: node scripts/extract-changelog.mjs <version>');
  process.exit(1);
}

const changelogPath = path.resolve(process.cwd(), 'CHANGELOG.md');
if (!fs.existsSync(changelogPath)) {
  console.error('CHANGELOG.md not found.');
  process.exit(1);
}

const content = fs.readFileSync(changelogPath, 'utf8');
const lines = content.split(/\r?\n/);

const escapedVersion = version.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const headingRegex = new RegExp(`^## \\[${escapedVersion}\\](?:\\s*-\\s*.*)?$`);

let startIdx = -1;
let endIdx = lines.length;

for (let i = 0; i < lines.length; i++) {
  if (startIdx === -1) {
    if (headingRegex.test(lines[i].trim())) {
      startIdx = i + 1;
    }
  } else if (/^## \[/.test(lines[i].trim())) {
    endIdx = i;
    break;
  }
}

if (startIdx === -1) {
  console.log(`Rilis portabel Windows **Prier v${version}**.\n\nLihat [CHANGELOG.md](./CHANGELOG.md) untuk riwayat perubahan lengkap.`);
  process.exit(0);
}

const body = lines.slice(startIdx, endIdx).join('\n').trim();
if (!body) {
  console.log(`Rilis portabel Windows **Prier v${version}**.`);
  process.exit(0);
}

console.log(body);
