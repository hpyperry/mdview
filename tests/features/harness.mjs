// Shared HTTP + headless Chrome harness for module-level feature tests.
import { spawn, spawnSync } from 'node:child_process';
import { cp, mkdtemp, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import net from 'node:net';

export const REPO = dirname(dirname(dirname(fileURLToPath(import.meta.url))));
export const FIXTURES = join(REPO, 'tests', 'fixtures');
export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export function createChecker(suite) {
  let pass = 0;
  let fail = 0;
  const check = (name, ok, detail = '') => {
    if (ok) {
      pass += 1;
      console.log(`  \x1b[32mok\x1b[0m   ${name}`);
    } else {
      fail += 1;
      console.log(`  \x1b[31mFAIL\x1b[0m ${name}${detail ? ` (${detail})` : ''}`);
    }
    return Boolean(ok);
  };
  check.eq = (name, actual, expected) =>
    check(name, JSON.stringify(actual) === JSON.stringify(expected), `expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
  check.includes = (name, haystack, needle) =>
    check(name, String(haystack).includes(needle), `missing ${JSON.stringify(needle)}`);
  check.excludes = (name, haystack, needle) =>
    check(name, !String(haystack).includes(needle), `unexpected ${JSON.stringify(needle)}`);
  check.finish = () => {
    console.log(`\n[${suite}] PASS=${pass} FAIL=${fail}`);
    return { pass, fail };
  };
  return check;
}

export function findBinary() {
  if (process.env.MIRADOR_BIN) return process.env.MIRADOR_BIN;
  const exe = process.platform === 'win32' ? '.exe' : '';
  for (const profile of ['release', 'debug']) {
    const candidate = join(REPO, 'target', profile, `mirador${exe}`);
    if (existsSync(candidate)) return candidate;
  }
  const built = spawnSync('cargo', ['build', '--release', '--quiet'], { cwd: REPO, stdio: 'inherit' });
  if (built.status !== 0) throw new Error('cargo build --release failed');
  return join(REPO, 'target', 'release', `mirador${exe}`);
}

function findChrome() {
  if (process.env.CHROME) return process.env.CHROME;
  const candidates = [
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  ];
  return candidates.find((path) => existsSync(path)) || null;
}

export async function freePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const port = server.address().port;
      server.close(() => resolve(port));
    });
  });
}

export async function waitHttp(url, timeoutMs = 10000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url);
      if (res.status < 500) return true;
    } catch { /* still starting */ }
    await sleep(100);
  }
  return false;
}

export async function startServer({ root, mode = 'trusted', extraArgs = [] } = {}) {
  if (!root) throw new Error('startServer requires root');
  const binary = findBinary();
  const port = await freePort();
  const flags = ['--root', root, '--host', '127.0.0.1', '--port', String(port), '--port-tries', '0'];
  if (mode === 'trusted') flags.push('--trust');
  if (mode === 'untrusted') flags.push('--untrusted');
  flags.push(...extraArgs);
  const child = spawn(binary, flags, { stdio: ['ignore', 'ignore', 'pipe'] });
  let log = '';
  child.stderr.on('data', (chunk) => { log += chunk.toString(); });
  const url = `http://127.0.0.1:${port}`;
  const ok = await waitHttp(`${url}/`);
  if (!ok) {
    child.kill();
    throw new Error(`server failed to start (${binary}):\n${log}`);
  }
  const stop = async () => {
    try { child.kill(); } catch { /* already stopped */ }
    await new Promise((resolve) => {
      child.once('exit', resolve);
      setTimeout(resolve, 1500);
    });
  };
  return { url, port, root, binary, stop, log: () => log };
}

export async function withTempRoot(module, mutate) {
  const dir = await mkdtemp(join(tmpdir(), `mirador-fx-${module}-`));
  await cp(join(FIXTURES, module, 'root'), join(dir, 'root'), { recursive: true });
  const root = join(dir, 'root');
  if (mutate) await mutate(root, dir);
  return { root, dir, cleanup: () => rm(dir, { recursive: true, force: true }) };
}

export async function fetchText(url, opts = {}) {
  const headers = new Headers(opts.headers || {});
  if (!headers.has('accept')) headers.set('accept', 'text/html');
  if (!headers.has('sec-fetch-mode')) headers.set('sec-fetch-mode', 'navigate');
  if (!headers.has('sec-fetch-dest')) headers.set('sec-fetch-dest', 'document');
  const res = await fetch(url, { ...opts, headers });
  return { status: res.status, headers: res.headers, text: await res.text() };
}

export async function fetchStatus(url, opts) {
  const res = await fetch(url, opts);
  return res.status;
}

class CDP {
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = new Map();
  }
  static async connect(wsUrl) {
    const cdp = new CDP(wsUrl);
    cdp.ws = new WebSocket(wsUrl);
    await new Promise((resolve, reject) => {
      cdp.ws.addEventListener('open', resolve, { once: true });
      cdp.ws.addEventListener('error', reject, { once: true });
    });
    cdp.ws.addEventListener('message', (event) => {
      const message = JSON.parse(event.data);
      if (message.id && cdp.pending.has(message.id)) {
        const { resolve, reject } = cdp.pending.get(message.id);
        cdp.pending.delete(message.id);
        if (message.error) reject(new Error(`${message.error.message} (${message.error.code})`));
        else resolve(message.result);
        return;
      }
      const handler = cdp.listeners.get(message.method);
      if (handler) handler(message.params, message.sessionId);
    });
    return cdp;
  }
  send(method, params = {}, sessionId) {
    const id = this.nextId++;
    const payload = { id, method, params };
    if (sessionId) payload.sessionId = sessionId;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify(payload));
    });
  }
  on(method, handler) { this.listeners.set(method, handler); }
  close() { try { this.ws.close(); } catch { /* closed */ } }
}

class BrowserPage {
  constructor(cdp, sessionId) {
    this.cdp = cdp;
    this.sessionId = sessionId;
  }
  send(method, params = {}) { return this.cdp.send(method, params, this.sessionId); }
  async goto(url) {
    await this.send('Page.enable');
    await this.send('Page.navigate', { url });
    const ok = await this.waitFor('document.readyState === "complete"', 8000);
    if (!ok) throw new Error(`navigation timeout: ${url}`);
    await sleep(120);
  }
  async evaluate(expression) {
    const result = await this.send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
      userGesture: true,
    });
    if (result.exceptionDetails) {
      throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text || 'evaluate failed');
    }
    return result.result?.value;
  }
  async waitFor(expression, timeoutMs = 3000) {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      try {
        if (await this.evaluate(`Boolean(${expression})`)) return true;
      } catch { /* page may still be loading */ }
      await sleep(60);
    }
    return false;
  }
  async html() { return this.evaluate('document.documentElement.outerHTML'); }
  async setViewport(width, height) {
    await this.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width <= 480 });
  }
  async close() {
    try { await this.send('Page.close'); } catch { /* ignore */ }
  }
}

export async function launchBrowser() {
  const chrome = findChrome();
  if (!chrome) throw new Error('Chrome/Chromium not found; set CHROME=/path/to/chrome');
  const profile = await mkdtemp(join(tmpdir(), 'mirador-chrome-'));
  const headless = process.env.CHROME_HEADLESS_FLAG || '--headless=new';
  const child = spawn(chrome, [
    headless, '--disable-gpu', '--no-sandbox', '--disable-dev-shm-usage',
    '--no-first-run', '--no-default-browser-check', '--remote-debugging-port=0',
    `--user-data-dir=${profile}`, 'about:blank',
  ], { stdio: ['ignore', 'ignore', 'pipe'] });
  const wsUrl = await new Promise((resolve, reject) => {
    let buffer = '';
    const timer = setTimeout(() => reject(new Error(`Chrome did not expose DevTools:\n${buffer}`)), 30000);
    child.stderr.on('data', (chunk) => {
      buffer += chunk.toString();
      const match = buffer.match(/DevTools listening on (ws:\/\/[^\s]+)/);
      if (match) { clearTimeout(timer); resolve(match[1]); }
    });
    child.once('exit', (code) => { clearTimeout(timer); reject(new Error(`Chrome exited early (${code}):\n${buffer}`)); });
  });
  const cdp = await CDP.connect(wsUrl);
  const openPage = async () => {
    const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
    return new BrowserPage(cdp, sessionId);
  };
  const close = async () => {
    cdp.close();
    try { child.kill(); } catch { /* ignore */ }
    await new Promise((resolve) => {
      child.once('exit', resolve);
      setTimeout(resolve, 1500);
    });
    await rm(profile, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 }).catch(() => {});
  };
  return { openPage, close };
}

export function hasCommand(name) {
  return spawnSync('which', [name], { encoding: 'utf8' }).status === 0;
}
