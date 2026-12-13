#!/usr/bin/env node
/**
 * Prepares a new release by synchronizing the version across:
 *   1. package.json
 *   2. src-tauri/tauri.conf.json
 *   3. src-tauri/Cargo.toml
 * and promoting [Unreleased] in CHANGELOG.md to [X.Y.Z] - YYYY-MM-DD.
 *
 * Usage: npm run release:prepare -- 1.1.0
 */
import fs from 'node:fs';
import path from 'node:path';

const rawVersion = (process.argv[2] || '').replace(/^v/i, '').trim();

if (!/^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/.test(rawVersion)) {
  console.error('Error: Mohon berikan versi SemVer yang valid. Contoh: npm run release:prepare -- 1.1.0');
  process.exit(1);
}

const root = process.cwd();
const today = new Date().toISOString().slice(0, 10);

// 1. Update package.json
const pkgPath = path.join(root, 'package.json');
const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
pkg.version = rawVersion;
fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n', 'utf8');

// 2. Update src-tauri/tauri.conf.json
const tauriConfPath = path.join(root, 'src-tauri', 'tauri.conf.json');
const tauriConf = JSON.parse(fs.readFileSync(tauriConfPath, 'utf8'));
tauriConf.version = rawVersion;
fs.writeFileSync(tauriConfPath, JSON.stringify(tauriConf, null, 2) + '\n', 'utf8');

// 3. Update src-tauri/Cargo.toml (only the [package] version line)
const cargoPath = path.join(root, 'src-tauri', 'Cargo.toml');
const cargoRaw = fs.readFileSync(cargoPath, 'utf8');
const updatedCargo = cargoRaw.replace(
  /(\[package\][\s\S]*?\nversion\s*=\s*")[^"]+(")/,
  `$1${rawVersion}$2`
);
fs.writeFileSync(cargoPath, updatedCargo, 'utf8');

// 4. Promote [Unreleased] in CHANGELOG.md
const changelogPath = path.join(root, 'CHANGELOG.md');
const changelogRaw = fs.readFileSync(changelogPath, 'utf8');
if (changelogRaw.includes(`## [${rawVersion}]`)) {
  console.log(`Catatan: Versi [${rawVersion}] sudah ada di CHANGELOG.md; dilewati.`);
} else if (changelogRaw.includes('## [Unreleased]')) {
  const promoted = changelogRaw.replace(
    '## [Unreleased]',
    `## [Unreleased]\n\n## [${rawVersion}] - ${today}`
  );
  fs.writeFileSync(changelogPath, promoted, 'utf8');
} else {
  const prepended = `# Changelog\n\n## [Unreleased]\n\n## [${rawVersion}] - ${today}\n\n${changelogRaw}`;
  fs.writeFileSync(changelogPath, prepended, 'utf8');
}

console.log(`Berhasil menyiapkan rilis v${rawVersion}!`);
console.log('Langkah berikutnya:');
console.log(`  1. Periksa CHANGELOG.md dan jalankan: npm run check`);
console.log(`  2. Commit: git add -A && git commit -m "chore(release): v${rawVersion}"`);
console.log(`  3. Tag & push: git tag v${rawVersion} && git push origin main --tags`);
