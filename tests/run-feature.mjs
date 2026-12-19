#!/usr/bin/env node
// Run one or more module-level feature suites against their fixtures.
// Usage:
//   node tests/run-feature.mjs markdown
//   node tests/run-feature.mjs markdown search layout
//   node tests/run-feature.mjs            # run all modules
import { readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createChecker } from './features/harness.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const SUITES_DIR = join(HERE, 'features');

function discoverModules() {
  return readdirSync(SUITES_DIR)
    .filter((name) => name.endsWith('.test.mjs'))
    .map((name) => name.replace(/\.test\.mjs$/, ''))
    .sort();
}

const args = process.argv.slice(2).filter((arg) => !arg.startsWith('-'));
const available = discoverModules();
const modules = args.length ? args : available;
let totalPass = 0;
let totalFail = 0;
let failedModules = 0;

for (const mod of modules) {
  if (!available.includes(mod)) {
    console.error(`unknown feature module: ${mod}\navailable: ${available.join(' ')}`);
    process.exit(2);
  }
  console.log(`\n== feature: ${mod} ==`);
  const check = createChecker(mod);
  let crashed = false;
  try {
    const loaded = await import(pathToFileURL(join(SUITES_DIR, `${mod}.test.mjs`)).href);
    await loaded.default(check);
  } catch (error) {
    crashed = true;
    check(`suite crashed: ${error?.message || error}`, false, error?.stack || '');
  }
  const { pass, fail } = check.finish();
  totalPass += pass;
  totalFail += fail;
  if (crashed || fail > 0) failedModules += 1;
}

console.log(`\nFEATURE SUITES: ${modules.length} modules, PASS=${totalPass}, FAIL=${totalFail}`);
if (failedModules > 0) process.exit(1);
