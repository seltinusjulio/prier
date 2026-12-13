#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

const FORBIDDEN_CDN_PATTERNS = [
  /fonts\.googleapis\.com/i,
  /fonts\.gstatic\.com/i,
  /cdn\.jsdelivr\.net/i,
  /unpkg\.com/i,
  /cdnjs\.cloudflare\.com/i,
  /esm\.sh/i,
];

const EXTERNAL_HTML_TAG_PATTERN = /<(?:script|link)\b[^>]+(?:src|href)=["']https?:\/\//i;

function walkFiles(dirPath, filterFn, acc = []) {
  if (!fs.existsSync(dirPath)) return acc;
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    const full = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name === '__tests__' || entry.name === 'test') {
        continue;
      }
      walkFiles(full, filterFn, acc);
    } else if (filterFn(full)) {
      acc.push(full);
    }
  }
  return acc;
}

export function verifyOfflineAndIntegrity(rootDir = ROOT_DIR) {
  const errors = [];
  const checks = [];

  // 1. Check index.html for zero external scripts/links/CDNs
  const indexHtmlPath = path.join(rootDir, 'index.html');
  if (!fs.existsSync(indexHtmlPath)) {
    errors.push('index.html tidak ditemukan.');
  } else {
    const html = fs.readFileSync(indexHtmlPath, 'utf8');
    for (const pattern of FORBIDDEN_CDN_PATTERNS) {
      if (pattern.test(html)) {
        errors.push(`index.html memuat referensi CDN eksternal: ${pattern}`);
      }
    }
    if (EXTERNAL_HTML_TAG_PATTERN.test(html)) {
      errors.push('index.html memuat tag <script> atau <link> eksternal (http/https).');
    }
    checks.push('index.html bebas CDN & aset eksternal');
  }

  // 2. Scan src/ runtime files for forbidden CDN URLs
  const srcFiles = walkFiles(path.join(rootDir, 'src'), (f) => /\.(ts|tsx|css|html)$/.test(f));
  for (const filePath of srcFiles) {
    const content = fs.readFileSync(filePath, 'utf8');
    for (const pattern of FORBIDDEN_CDN_PATTERNS) {
      if (pattern.test(content)) {
        errors.push(
          `${path.relative(rootDir, filePath)} memuat URL CDN eksternal yang melanggar mode 100% offline: ${pattern}`
        );
      }
    }
  }
  checks.push(`${srcFiles.length} berkas sumber src/ lolos audit 100% offline`);

  // 3. Check version alignment across package.json, tauri.conf.json, and Cargo.toml
  const pkgPath = path.join(rootDir, 'package.json');
  const tauriConfPath = path.join(rootDir, 'src-tauri', 'tauri.conf.json');
  const cargoPath = path.join(rootDir, 'src-tauri', 'Cargo.toml');

  const pkgJson = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
  const tauriConf = JSON.parse(fs.readFileSync(tauriConfPath, 'utf8'));
  const cargoText = fs.readFileSync(cargoPath, 'utf8');
  const cargoVersionMatch = cargoText.match(/^version\s*=\s*"([^"]+)"/m);
  const cargoVersion = cargoVersionMatch ? cargoVersionMatch[1] : null;

  if (!cargoVersion) {
    errors.push('Versi tidak ditemukan pada src-tauri/Cargo.toml.');
  } else if (pkgJson.version !== tauriConf.version || pkgJson.version !== cargoVersion) {
    errors.push(
      `Versi tidak sinkron: package.json=${pkgJson.version}, tauri.conf.json=${tauriConf.version}, Cargo.toml=${cargoVersion}`
    );
  } else {
    checks.push(`Versi sinkron di seluruh paket & desktop (${pkgJson.version})`);
  }

  // 4. Verify Tauri CSP enforces offline-only connect/script/font sources
  const csp = tauriConf?.app?.security?.csp || '';
  if (!csp) {
    errors.push('CSP Tauri (app.security.csp) belum dikonfigurasi.');
  } else if (/https?:\/\/|\*/.test(csp)) {
    errors.push(`CSP Tauri mengizinkan sumber jaringan/wildcard yang tidak aman untuk mode offline: ${csp}`);
  } else {
    checks.push('CSP Tauri terkunci 100% offline (zero external network)');
  }

  // 5. If dist/ exists, audit production build output
  const distDir = path.join(rootDir, 'dist');
  if (fs.existsSync(distDir)) {
    const distHtmlPath = path.join(distDir, 'index.html');
    if (fs.existsSync(distHtmlPath)) {
      const distHtml = fs.readFileSync(distHtmlPath, 'utf8');
      if (EXTERNAL_HTML_TAG_PATTERN.test(distHtml)) {
        errors.push('dist/index.html memuat tag <script> atau <link> eksternal.');
      }
    }
    const assetsDir = path.join(distDir, 'assets');
    if (fs.existsSync(assetsDir)) {
      const assetFiles = fs.readdirSync(assetsDir);
      const fontAssets = assetFiles.filter((f) => /\.(woff2?|ttf|otf)$/i.test(f));
      if (fontAssets.length === 0) {
        errors.push('dist/assets tidak memiliki berkas font lokal (.woff2/.woff) untuk mode offline.');
      }
      const cssFiles = assetFiles.filter((f) => f.endsWith('.css'));
      for (const cssFile of cssFiles) {
        const cssContent = fs.readFileSync(path.join(assetsDir, cssFile), 'utf8');
        for (const pattern of FORBIDDEN_CDN_PATTERNS) {
          if (pattern.test(cssContent)) {
            errors.push(`dist/assets/${cssFile} masih merujuk ke CDN eksternal: ${pattern}`);
          }
        }
      }
      checks.push(`Bundle produksi dist/ terverifikasi (${fontAssets.length} berkas font lokal terbundel)`);
    }
  }

  return { ok: errors.length === 0, errors, checks };
}

// Run directly when invoked via CLI
if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  const result = verifyOfflineAndIntegrity(ROOT_DIR);
  if (result.ok) {
    console.log('✓ Audit Offline & Integritas Prier LOLOS:');
    for (const c of result.checks) {
      console.log(`  - ${c}`);
    }
    process.exit(0);
  } else {
    console.error('✗ Audit Offline & Integritas Prier GAGAL:');
    for (const err of result.errors) {
      console.error(`  - ${err}`);
    }
    process.exit(1);
  }
}
