#!/usr/bin/env node
// Enforce the Chromium 111 baseline on the web build and JS source (ADR 0046).
//
// CSS has its own gate-aware check; this script guards the build target and
// rejects JS/Web APIs newer than Chromium 111 that have no capability check.
//
// Usage: node tests/check-js-baseline.mjs

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOT = process.cwd();
const BASELINE = 111;
const TARGET = `chrome${BASELINE}`;

const violations = [];

// 1. Build targets must stay on the baseline.
const buildMjs = readFileSync(join(ROOT, 'web/build.mjs'), 'utf8');
const targets = [...buildMjs.matchAll(/target:\s*\[([^\]]*)\]/g)].map((m) => m[1].replace(/\s+/g, ''));
if (targets.length < 2 || targets.some((list) => list !== `'${TARGET}'`)) {
  violations.push(`web/build.mjs: expected both JS and CSS target to be ['${TARGET}'], got ${JSON.stringify(targets)}`);
}
const assetsPackage = readFileSync(join(ROOT, 'tools/build-assets/package.json'), 'utf8');
if (!assetsPackage.includes(`--target=${TARGET}`) || assetsPackage.includes('--target=chrome88')) {
  violations.push(`tools/build-assets/package.json: expected --target=${TARGET}`);
}

// 2. APIs newer than Chromium 111 must not appear unguarded in app source.
// Values are the first Chromium version that ships the API.
const FORBIDDEN_APIS = [
  { needle: /\b(?:showPopover|hidePopover|togglePopover)\s*\(/g, min: 114, label: 'Popover API' },
  { needle: /\bpopover(?:Target|target)?\b/g, min: 114, label: 'popover attribute' },
  { needle: /\bclosedby\b/g, min: 134, label: 'dialog closedby' },
  { needle: /\brequestClose\s*\(/g, min: 134, label: 'dialog.requestClose()' },
  { needle: /\bmoveBefore\s*\(/g, min: 133, label: 'moveBefore()' },
  { needle: /\bscrollend\b/g, min: 114, label: 'scrollend event' },
  { needle: /\bscheduler\.yield\b/g, min: 129, label: 'scheduler.yield()' },
  { needle: /\bAbortSignal\.any\b/g, min: 116, label: 'AbortSignal.any()' },
  { needle: /\bPromise\.withResolvers\b/g, min: 119, label: 'Promise.withResolvers()' },
  { needle: /\bObject\.groupBy\b/g, min: 117, label: 'Object.groupBy()' },
  { needle: /\bMap\.groupBy\b/g, min: 117, label: 'Map.groupBy()' },
  { needle: /\bArray\.fromAsync\b/g, min: 121, label: 'Array.fromAsync()' },
  { needle: /\bURL\.parse\s*\(/g, min: 126, label: 'URL.parse()' },
  { needle: /\bURL\.canParse\s*\(/g, min: 120, label: 'URL.canParse()' },
];

function sourceFiles(dir) {
  const files = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    const stat = statSync(full);
    if (stat.isDirectory()) files.push(...sourceFiles(full));
    else if (/\.(?:ts|tsx)$/.test(name)) files.push(full);
  }
  return files;
}

function stripComments(text) {
  return text
    .replace(/\/\*[\s\S]*?\*\//g, (block) => block.replace(/[^\n]/g, ' '))
    .replace(/^\s*\/\/.*$/gm, '');
}

function lineAt(text, index) {
  return text.slice(0, index).split('\n').length;
}

for (const file of sourceFiles(join(ROOT, 'web/src'))) {
  const raw = readFileSync(file, 'utf8');
  const text = stripComments(raw);
  const rel = relative(ROOT, file).replaceAll('\\', '/');
  for (const rule of FORBIDDEN_APIS) {
    rule.needle.lastIndex = 0;
    let match;
    while ((match = rule.needle.exec(text))) {
      violations.push(
        `${rel}:${lineAt(text, match.index)}: ${rule.label} needs Chromium ${rule.min}+ (baseline ${BASELINE}): ${match[0].trim()}`,
      );
    }
  }
}

if (violations.length) {
  console.error(`js baseline: ${violations.length} problem(s), target Chromium ${BASELINE}+`);
  for (const item of violations) console.error(`  ${item}`);
  process.exit(1);
}

console.log(`js baseline: ok (target ${TARGET}, API baseline ${BASELINE}+)`);
