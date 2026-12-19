import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { REPO, FIXTURES } from './harness.mjs';
import { existsSync } from 'node:fs';

export default async function run(check) {
  const probe = join(FIXTURES, 'baseline/root/probe.html');
  check.eq('baseline fixture exists', existsSync(probe), true);
  const res = spawnSync(process.execPath, ['tests/baseline-probe.mjs', '--profile=111'], {
    cwd: REPO,
    encoding: 'utf8',
    timeout: 60000,
  });
  check.eq('baseline probe exits 0', res.status, 0, (res.stdout || '') + (res.stderr || ''));
  check.includes('baseline probe passes 111 profile', res.stdout || '', 'baseline-probe: PASS (profile 111)');
}
