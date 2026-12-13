import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const ROOT_DIR = process.cwd();

const FORBIDDEN_CDN_PATTERNS = [
  /fonts\.googleapis\.com/i,
  /fonts\.gstatic\.com/i,
  /cdn\.jsdelivr\.net/i,
  /unpkg\.com/i,
  /cdnjs\.cloudflare\.com/i,
  /esm\.sh/i,
];

function collectRuntimeSourceFiles(dir: string, acc: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === '__tests__' || entry.name === 'test' || entry.name === 'node_modules') {
        continue;
      }
      collectRuntimeSourceFiles(fullPath, acc);
    } else if (/\.(ts|tsx|css|html)$/.test(entry.name)) {
      acc.push(fullPath);
    }
  }
  return acc;
}

describe('Offline Bundle & Release Integrity Guardrails', () => {
  it('index.html has zero external script/stylesheet or CDN dependencies', () => {
    const html = fs.readFileSync(path.join(ROOT_DIR, 'index.html'), 'utf8');
    for (const pattern of FORBIDDEN_CDN_PATTERNS) {
      expect(html).not.toMatch(pattern);
    }
    expect(html).not.toMatch(/<(?:script|link)\b[^>]+(?:src|href)=["']https?:\/\//i);
  });

  it('all runtime src/ files contain zero external CDN references', () => {
    const files = collectRuntimeSourceFiles(path.join(ROOT_DIR, 'src'));
    expect(files.length).toBeGreaterThan(10);

    for (const filePath of files) {
      const content = fs.readFileSync(filePath, 'utf8');
      for (const pattern of FORBIDDEN_CDN_PATTERNS) {
        expect(content, `${path.relative(ROOT_DIR, filePath)} must not reference ${pattern}`).not.toMatch(
          pattern
        );
      }
    }
  });

  it('keeps package.json, tauri.conf.json, and Cargo.toml versions strictly synchronized', () => {
    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'package.json'), 'utf8')) as {
      version: string;
    };
    const tauriConf = JSON.parse(
      fs.readFileSync(path.join(ROOT_DIR, 'src-tauri', 'tauri.conf.json'), 'utf8')
    ) as {
      version: string;
      app?: { security?: { csp?: string } };
    };
    const cargo = fs.readFileSync(path.join(ROOT_DIR, 'src-tauri', 'Cargo.toml'), 'utf8');
    const cargoVersion = cargo.match(/^version\s*=\s*"([^"]+)"/m)?.[1];

    expect(pkg.version).toBeTruthy();
    expect(tauriConf.version).toBe(pkg.version);
    expect(cargoVersion).toBe(pkg.version);
  });

  it('enforces strict offline-only Tauri Content Security Policy (CSP)', () => {
    const tauriConf = JSON.parse(
      fs.readFileSync(path.join(ROOT_DIR, 'src-tauri', 'tauri.conf.json'), 'utf8')
    ) as { app?: { security?: { csp?: string } } };

    const csp = tauriConf.app?.security?.csp ?? '';
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("connect-src 'self'");
    expect(csp).not.toMatch(/https?:\/\/|\*/);
  });
});
