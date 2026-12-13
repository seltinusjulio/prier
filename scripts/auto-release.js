#!/usr/bin/env node
/**
 * Automated Semantic Release helper for Prier.
 *
 * Inspects git commits since the latest v*.*.* tag, determines the next SemVer version
 * (major / minor / patch), synchronizes version numbers across:
 *   - package.json
 *   - src-tauri/tauri.conf.json
 *   - src-tauri/Cargo.toml
 * promotes & updates CHANGELOG.md cleanly, and writes outputs to GITHUB_OUTPUT when running in CI.
 *
 * Usage:
 *   node scripts/auto-release.js
 *   node scripts/auto-release.js --dry-run
 *   node scripts/auto-release.js --force-version 1.2.0
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { shouldSkipCommit, updateChangelogContent } from './generate-changelog.js';

const NON_CODE_PATH_PATTERNS = [
  /^CHANGELOG\.md$/i,
  /\.md$/i,
  /^\.gitignore$/i,
  /^LICENSE(\..*)?$/i,
];

function runGit(args) {
  return execFileSync('git', args, {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim();
}

export function isNonCodePath(filePath) {
  const normalized = filePath.replace(/\\/g, '/').trim();
  return NON_CODE_PATH_PATTERNS.some((pattern) => pattern.test(normalized));
}

export function hasCodeChanges(changedFiles) {
  return changedFiles.some((f) => f.trim().length > 0 && !isNonCodePath(f));
}

export function determineBumpLevel(commits) {
  const meaningful = commits.filter((c) => !shouldSkipCommit(c.subject));
  if (meaningful.length === 0) return 'none';

  let level = 'patch';
  for (const commit of meaningful) {
    const subject = commit.subject.trim();
    const body = (commit.body || '').trim();
    const isBreakingHeader = /^[a-zA-Z]+(?:\([^)]+\))?!:/.test(subject);
    const isBreakingBody = /(^|\n)BREAKING[- ]CHANGE:/i.test(body);

    if (isBreakingHeader || isBreakingBody) {
      return 'major';
    }
    if (/^feat(?:\([^)]+\))?:/i.test(subject)) {
      level = 'minor';
    }
  }
  return level;
}

export function incrementSemver(currentVersion, level) {
  const clean = String(currentVersion || '1.0.0')
    .replace(/^v/i, '')
    .split('-')[0]
    .trim();
  const match = clean.match(/^(\d+)\.(\d+)\.(\d+)$/);
  if (!match) {
    throw new Error(`Versi SemVer tidak valid: "${currentVersion}"`);
  }

  const major = Number.parseInt(match[1], 10);
  const minor = Number.parseInt(match[2], 10);
  const patch = Number.parseInt(match[3], 10);

  if (level === 'major') return `${major + 1}.0.0`;
  if (level === 'minor') return `${major}.${minor + 1}.0`;
  if (level === 'patch') return `${major}.${minor}.${patch + 1}`;
  return clean;
}

export function promoteUnreleasedInChangelog(existingContent, version, today) {
  const normalized = version.replace(/^v/i, '').trim();
  const versionHeading = `## [${normalized}] - ${today}`;
  const versionRegex = new RegExp(
    `^## \\[${normalized.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\](?:\\s*-\\s*.*)?$`,
    'm'
  );

  if (!existingContent || !existingContent.trim()) {
    return existingContent;
  }
  if (versionRegex.test(existingContent)) {
    return existingContent;
  }

  const lines = existingContent.split(/\r?\n/);
  const unreleasedIdx = lines.findIndex((line) => /^## \[Unreleased\]$/.test(line.trim()));
  if (unreleasedIdx === -1) {
    return existingContent;
  }

  let nextHeadingIdx = lines.findIndex(
    (line, idx) => idx > unreleasedIdx && /^## \[/.test(line.trim())
  );
  if (nextHeadingIdx === -1) {
    nextHeadingIdx = lines.length;
  }

  const unreleasedBody = lines.slice(unreleasedIdx + 1, nextHeadingIdx).join('\n').trim();
  if (!unreleasedBody) {
    // Nothing manual in [Unreleased]; let updateChangelogContent create the version section directly
    return existingContent;
  }

  const before = lines.slice(0, unreleasedIdx + 1);
  const after = lines.slice(nextHeadingIdx);

  return [
    ...before,
    '',
    versionHeading,
    '',
    unreleasedBody,
    ...(after.length > 0 ? ['', ...after] : []),
  ]
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trimEnd() + '\n';
}

export function syncVersionFiles(rootDir, nextVersion) {
  // 1. package.json
  const pkgPath = path.join(rootDir, 'package.json');
  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
  pkg.version = nextVersion;
  fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n', 'utf8');

  // 2. src-tauri/tauri.conf.json
  const tauriConfPath = path.join(rootDir, 'src-tauri', 'tauri.conf.json');
  if (fs.existsSync(tauriConfPath)) {
    const tauriConf = JSON.parse(fs.readFileSync(tauriConfPath, 'utf8'));
    tauriConf.version = nextVersion;
    fs.writeFileSync(tauriConfPath, JSON.stringify(tauriConf, null, 2) + '\n', 'utf8');
  }

  // 3. src-tauri/Cargo.toml ([package] version only)
  const cargoPath = path.join(rootDir, 'src-tauri', 'Cargo.toml');
  if (fs.existsSync(cargoPath)) {
    const cargoRaw = fs.readFileSync(cargoPath, 'utf8');
    const updatedCargo = cargoRaw.replace(
      /(\[package\][\s\S]*?\nversion\s*=\s*")[^"]+(")/,
      `$1${nextVersion}$2`
    );
    fs.writeFileSync(cargoPath, updatedCargo, 'utf8');
  }
}

function getLatestSemverTag() {
  try {
    const tags = runGit(['tag', '--list', 'v*.*.*', '--sort=-v:refname']);
    if (!tags) return '';
    return tags.split(/\r?\n/).map((t) => t.trim()).find(Boolean) || '';
  } catch {
    return '';
  }
}

function getCommitsWithBody(range) {
  const format = '%h%x1f%ad%x1f%s%x1f%b%x1e';
  const args = ['log', '--date=short', `--pretty=format:${format}`];
  if (range) {
    args.push(range);
  } else {
    args.push('-n', '30');
  }

  let output = '';
  try {
    output = runGit(args);
  } catch {
    return [];
  }
  if (!output) return [];

  return output
    .split('\x1e')
    .map((entry) => entry.trim())
    .filter(Boolean)
    .map((entry) => {
      const [hash = '', date = '', subject = '', body = ''] = entry.split('\x1f');
      return {
        hash: hash.trim(),
        date: date.trim(),
        subject: subject.trim(),
        body: body.trim(),
      };
    })
    .filter((c) => c.hash && c.subject);
}

function getChangedFilesSince(latestTag) {
  try {
    const args = latestTag
      ? ['diff', '--name-only', `${latestTag}..HEAD`]
      : ['diff-tree', '--no-commit-id', '--name-only', '-r', '--root', 'HEAD'];
    const output = runGit(args);
    return output ? output.split(/\r?\n/).filter(Boolean) : [];
  } catch {
    return [];
  }
}

function writeGithubOutput(values) {
  const outputPath = process.env.GITHUB_OUTPUT;
  if (!outputPath) return;
  const lines = Object.entries(values).map(([k, v]) => `${k}=${v}`);
  fs.appendFileSync(outputPath, lines.join('\n') + '\n', 'utf8');
}

function parseCliArgs(argv) {
  const opts = {
    dryRun: false,
    forceVersion: '',
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--dry-run') {
      opts.dryRun = true;
    } else if (arg === '--force-version' && argv[i + 1]) {
      opts.forceVersion = argv[++i].replace(/^v/i, '').trim();
    }
  }
  return opts;
}

function main() {
  const opts = parseCliArgs(process.argv.slice(2));
  const rootDir = process.cwd();
  const today = new Date().toISOString().slice(0, 10);

  const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8'));
  const currentPkgVersion = String(pkg.version || '1.0.0').replace(/^v/i, '').trim();

  // Check git availability & skip bot commits
  let headSubject = '';
  try {
    headSubject = runGit(['log', '-1', '--pretty=format:%s']);
  } catch {
    console.log('Repositori git tidak tersedia. Rilis otomatis dilewati.');
    writeGithubOutput({ should_release: 'false', version: currentPkgVersion, tag: `v${currentPkgVersion}`, bump: 'none' });
    return;
  }

  if (!opts.forceVersion && shouldSkipCommit(headSubject)) {
    console.log(`Melewati rilis otomatis untuk commit bot/skip: "${headSubject}"`);
    writeGithubOutput({ should_release: 'false', version: currentPkgVersion, tag: `v${currentPkgVersion}`, bump: 'none' });
    return;
  }

  const latestTag = getLatestSemverTag();
  const range = latestTag ? `${latestTag}..HEAD` : '';

  // Guard: verify actual code files changed (not only CHANGELOG.md / markdown docs)
  if (!opts.forceVersion) {
    const changedFiles = getChangedFilesSince(latestTag);
    if (changedFiles.length > 0 && !hasCodeChanges(changedFiles)) {
      console.log('Hanya berkas dokumentasi/changelog yang berubah. Tidak membuat rilis baru.');
      writeGithubOutput({ should_release: 'false', version: currentPkgVersion, tag: `v${currentPkgVersion}`, bump: 'none' });
      return;
    }
  }

  const commits = getCommitsWithBody(range);
  const bump = opts.forceVersion ? 'forced' : determineBumpLevel(commits);

  if (!opts.forceVersion && bump === 'none') {
    console.log('Tidak ada commit perubahan baru sejak tag terakhir. Tidak membuat rilis baru.');
    writeGithubOutput({ should_release: 'false', version: currentPkgVersion, tag: `v${currentPkgVersion}`, bump: 'none' });
    return;
  }

  let nextVersion;
  if (opts.forceVersion) {
    if (!/^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/.test(opts.forceVersion)) {
      throw new Error(`Format --force-version tidak valid: "${opts.forceVersion}"`);
    }
    nextVersion = opts.forceVersion;
  } else if (!latestTag) {
    // First-ever release: use current package.json version (e.g., 1.0.0) cleanly
    nextVersion = currentPkgVersion;
  } else {
    const baseVersion = latestTag.replace(/^v/i, '');
    nextVersion = incrementSemver(baseVersion, bump);
  }

  const nextTag = `v${nextVersion}`;
  const changelogPath = path.join(rootDir, 'CHANGELOG.md');
  const existingChangelog = fs.existsSync(changelogPath)
    ? fs.readFileSync(changelogPath, 'utf8')
    : '';

  const promotedChangelog = promoteUnreleasedInChangelog(existingChangelog, nextVersion, today);
  const { content: updatedChangelog } = updateChangelogContent(promotedChangelog, commits, {
    version: nextVersion,
    today,
  });

  if (opts.dryRun) {
    console.log(`[dry-run] Rilis berikutnya: ${nextTag} (bump: ${bump}, tag sebelumnya: ${latestTag || 'belum ada'})`);
    console.log(`Commit yang dicatat: ${commits.filter((c) => !shouldSkipCommit(c.subject)).length}`);
    return;
  }

  syncVersionFiles(rootDir, nextVersion);
  fs.writeFileSync(changelogPath, updatedChangelog, 'utf8');

  console.log(`Berhasil menyiapkan rilis otomatis ${nextTag} (bump: ${bump}).`);
  writeGithubOutput({
    should_release: 'true',
    version: nextVersion,
    tag: nextTag,
    bump,
  });
}

const isMainModule =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMainModule) {
  main();
}
