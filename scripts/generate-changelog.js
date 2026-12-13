#!/usr/bin/env node
/**
 * Reads recent commits from git history and automatically updates CHANGELOG.md
 * following the Keep a Changelog format (idempotent & deduplicated by short hash).
 *
 * Usage:
 *   node scripts/generate-changelog.js
 *   node scripts/generate-changelog.js --version 1.1.0
 *   node scripts/generate-changelog.js --limit 10 --dry-run
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DEFAULT_HEADER = `# Changelog

Seluruh perubahan penting pada **Prier** dicatat pada berkas ini.

Format mengikuti [Keep a Changelog](https://keepachangelog.com/id/1.1.0/) dan penomoran versi mengikuti [Semantic Versioning](https://semver.org/lang/id/).

## [Unreleased]
`;

const CATEGORY_ORDER = ['Ditambahkan', 'Diperbaiki', 'Diubah'];

const SKIP_COMMIT_PATTERNS = [
  /^chore\(changelog\):/i,
  /^chore\(release\):/i,
  /\[skip ci\]/i,
  /^Merge (pull request|branch) /i,
];

function runGit(args) {
  return execFileSync('git', args, {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim();
}

export function shouldSkipCommit(subject) {
  return SKIP_COMMIT_PATTERNS.some((pattern) => pattern.test(subject.trim()));
}

export function categorizeCommit(subject) {
  const trimmed = subject.trim();
  const conventional = trimmed.match(/^([a-zA-Z]+)(?:\(([^)]+)\))?(!)?:\s*(.+)$/);

  if (!conventional) {
    const clean = trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
    return { category: 'Diubah', text: clean };
  }

  const type = conventional[1].toLowerCase();
  const scope = conventional[2]?.trim();
  const isBreaking = Boolean(conventional[3]);
  const rawDesc = conventional[4].trim();
  const desc = rawDesc.charAt(0).toUpperCase() + rawDesc.slice(1);

  let category = 'Diubah';
  if (type === 'feat') {
    category = 'Ditambahkan';
  } else if (type === 'fix') {
    category = 'Diperbaiki';
  }

  const breakingPrefix = isBreaking ? '**[BREAKING]** ' : '';
  const scopePrefix = scope ? `**${scope}**: ` : '';
  return {
    category,
    text: `${breakingPrefix}${scopePrefix}${desc}`,
  };
}

export function getGitCommits({ limit = 20, range = '' } = {}) {
  let effectiveRange = range;

  if (!effectiveRange) {
    try {
      const latestTag = runGit(['describe', '--tags', '--abbrev=0', 'HEAD^']);
      if (latestTag) {
        effectiveRange = `${latestTag}..HEAD`;
      }
    } catch {
      // No previous tag exists; fall back to latest commits up to `limit`
      effectiveRange = '';
    }
  }

  const format = '%h%x1f%ad%x1f%s';
  const args = ['log', '--date=short', `--pretty=format:${format}`, '-n', String(limit)];
  if (effectiveRange) {
    args.push(effectiveRange);
  }

  let output = '';
  try {
    output = runGit(args);
  } catch {
    return [];
  }

  if (!output) return [];

  return output
    .split(/\r?\n/)
    .map((line) => line.split('\x1f'))
    .filter((parts) => parts.length >= 3 && parts[0] && parts[2])
    .map(([hash, date, subject]) => ({
      hash: hash.trim(),
      date: date.trim(),
      subject: subject.trim(),
    }));
}

function insertIntoSection(sectionBody, category, bullets) {
  const heading = `### ${category}`;
  const lines = sectionBody.split(/\r?\n/);
  const headingIdx = lines.findIndex((line) => line.trim() === heading);

  if (headingIdx !== -1) {
    // Insert right after the category heading (newest commit on top)
    lines.splice(headingIdx + 1, 0, ...bullets);
    return lines.join('\n');
  }

  // Category heading doesn't exist yet; append cleanly in canonical order
  const block = `${heading}\n${bullets.join('\n')}`;
  const trimmed = sectionBody.trim();
  if (!trimmed) {
    return `\n${block}\n`;
  }
  return `\n${trimmed}\n\n${block}\n`;
}

export function updateChangelogContent(existingContent, commits, options = {}) {
  const { version = '', today = new Date().toISOString().slice(0, 10) } = options;
  const baseContent = existingContent && existingContent.trim() ? existingContent : DEFAULT_HEADER;

  // Filter out automated/merge commits and commits already recorded in CHANGELOG.md
  const freshCommits = commits.filter((c) => {
    if (shouldSkipCommit(c.subject)) return false;
    if (baseContent.includes(`(\`${c.hash}\``)) return false;
    return true;
  });

  if (freshCommits.length === 0) {
    return { content: baseContent, addedCount: 0 };
  }

  // Group fresh commits by Indonesian Keep a Changelog category
  const grouped = new Map();
  for (const commit of freshCommits) {
    const { category, text } = categorizeCommit(commit.subject);
    const bullet = `- ${text} (\`${commit.hash}\`, ${commit.date})`;
    if (!grouped.has(category)) {
      grouped.set(category, []);
    }
    grouped.get(category).push(bullet);
  }

  const normalizedVersion = version.replace(/^v/i, '').trim();
  const targetHeading = normalizedVersion
    ? `## [${normalizedVersion}] - ${today}`
    : '## [Unreleased]';
  const targetMatchRegex = normalizedVersion
    ? new RegExp(`^## \\[${normalizedVersion.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\](?:\\s*-\\s*.*)?$`)
    : /^## \[Unreleased\]$/;

  const lines = baseContent.split(/\r?\n/);
  let sectionStart = lines.findIndex((line) => targetMatchRegex.test(line.trim()));

  if (sectionStart === -1) {
    // Insert the target section right after ## [Unreleased] (or at the first ## [...] heading)
    const unreleasedIdx = lines.findIndex((line) => /^## \[Unreleased\]$/.test(line.trim()));
    if (unreleasedIdx !== -1 && normalizedVersion) {
      let nextHeadingIdx = lines.findIndex(
        (line, idx) => idx > unreleasedIdx && /^## \[/.test(line.trim())
      );
      if (nextHeadingIdx === -1) nextHeadingIdx = lines.length;
      lines.splice(nextHeadingIdx, 0, '', targetHeading, '');
      sectionStart = nextHeadingIdx + 1;
    } else {
      const firstSectionIdx = lines.findIndex((line) => /^## \[/.test(line.trim()));
      const insertAt = firstSectionIdx === -1 ? lines.length : firstSectionIdx;
      lines.splice(insertAt, 0, targetHeading, '');
      sectionStart = insertAt;
    }
  }

  let sectionEnd = lines.findIndex(
    (line, idx) => idx > sectionStart && /^## \[/.test(line.trim())
  );
  if (sectionEnd === -1) {
    sectionEnd = lines.length;
  }

  let sectionBody = lines.slice(sectionStart + 1, sectionEnd).join('\n');

  for (const category of CATEGORY_ORDER) {
    const bullets = grouped.get(category);
    if (bullets && bullets.length > 0) {
      sectionBody = insertIntoSection(sectionBody, category, bullets);
    }
  }

  const cleanBody = sectionBody.replace(/^\n+/, '').replace(/\n+$/, '');
  const before = lines.slice(0, sectionStart + 1);
  const after = lines.slice(sectionEnd);

  const rebuilt = [
    ...before,
    '',
    cleanBody,
    ...(after.length > 0 ? ['', ...after] : []),
  ]
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trimEnd() + '\n';

  return { content: rebuilt, addedCount: freshCommits.length };
}

function parseCliArgs(argv) {
  const opts = {
    version: '',
    limit: 15,
    range: '',
    dryRun: false,
    file: path.resolve(process.cwd(), 'CHANGELOG.md'),
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--version' && argv[i + 1]) {
      opts.version = argv[++i];
    } else if (arg === '--limit' && argv[i + 1]) {
      const parsed = Number.parseInt(argv[++i], 10);
      if (Number.isFinite(parsed) && parsed > 0) opts.limit = parsed;
    } else if (arg === '--range' && argv[i + 1]) {
      opts.range = argv[++i];
    } else if (arg === '--file' && argv[i + 1]) {
      opts.file = path.resolve(process.cwd(), argv[++i]);
    } else if (arg === '--dry-run') {
      opts.dryRun = true;
    }
  }
  return opts;
}

function main() {
  const opts = parseCliArgs(process.argv.slice(2));

  // Guard: skip if HEAD itself is an automated changelog commit
  try {
    const headSubject = runGit(['log', '-1', '--pretty=format:%s']);
    if (shouldSkipCommit(headSubject) && !opts.range) {
      console.log(`Melewati pembaruan changelog untuk commit otomatis: "${headSubject}"`);
      return;
    }
  } catch {
    console.log('Repositori git tidak tersedia atau belum memiliki commit. Dilewati.');
    return;
  }

  const commits = getGitCommits({ limit: opts.limit, range: opts.range });
  if (commits.length === 0) {
    console.log('Tidak ada commit baru untuk dicatat ke CHANGELOG.md.');
    return;
  }

  const existing = fs.existsSync(opts.file) ? fs.readFileSync(opts.file, 'utf8') : '';
  const { content, addedCount } = updateChangelogContent(existing, commits, {
    version: opts.version,
  });

  if (addedCount === 0) {
    console.log('CHANGELOG.md sudah mutakhir (seluruh commit terbaru sudah tercatat).');
    return;
  }

  if (opts.dryRun) {
    console.log(`[dry-run] ${addedCount} commit baru akan ditambahkan ke ${opts.file}:\n`);
    console.log(content);
    return;
  }

  fs.writeFileSync(opts.file, content, 'utf8');
  console.log(`CHANGELOG.md berhasil diperbarui dengan ${addedCount} commit baru.`);
}

const isMainModule =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMainModule) {
  main();
}
