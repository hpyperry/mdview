#!/usr/bin/env node
// Browser-level acceptance probe (P3-7).
//
// Exercises the behaviour that unit tests cannot see: highlight.js runs,
// copy/zoom/top buttons are injected, focus is restored, the no-JS baseline
// has no dead controls, and the page makes no external requests.
//
// Usage:
//   node tests/browser-probe.mjs
//   MIRADOR_BIN=target/release/mirador CHROME=... node tests/browser-probe.mjs
//
// Requires Node 22 (global WebSocket/fetch) and a Chrome/Chromium binary.

import { spawn, spawnSync } from 'node:child_process';
import { copyFile, mkdtemp, mkdir, readdir, rm, utimes, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import net from 'node:net';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = dirname(HERE);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let pass = 0;
let fail = 0;
function check(name, ok, detail = '') {
  if (ok) {
    pass += 1;
    console.log(`  \x1b[32mok\x1b[0m   ${name}`);
  } else {
    fail += 1;
    console.log(`  \x1b[31mFAIL\x1b[0m ${name}${detail ? ` (${detail})` : ''}`);
  }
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
  for (const path of candidates) if (existsSync(path)) return path;
  for (const name of ['google-chrome', 'chromium', 'chromium-browser']) {
    const found = spawnSync('which', [name], { encoding: 'utf8' });
    if (found.status === 0) return found.stdout.trim();
  }
  return null;
}

function findBinary() {
  if (process.env.MIRADOR_BIN) return process.env.MIRADOR_BIN;
  const exe = process.platform === 'win32' ? '.exe' : '';
  const debug = join(REPO, `target/debug/mirador${exe}`);
  if (existsSync(debug)) return debug;
  const release = join(REPO, `target/release/mirador${exe}`);
  if (existsSync(release)) return release;
  const built = spawnSync('cargo', ['build', '--quiet'], { cwd: REPO, stdio: 'inherit' });
  if (built.status !== 0) throw new Error('cargo build failed');
  return debug;
}

async function freePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const port = server.address().port;
      server.close(() => resolve(port));
    });
  });
}

async function waitHttp(url, timeoutMs = 8000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url);
      if (res.ok) return true;
    } catch {
      // server still starting
    }
    await sleep(100);
  }
  return false;
}

class CDP {
  constructor(url) {
    this.url = url;
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = new Map();
  }

  static async connect(url) {
    const cdp = new CDP(url);
    cdp.ws = new WebSocket(url);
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

  on(method, handler) {
    this.listeners.set(method, handler);
  }

  close() {
    try { this.ws.close(); } catch { /* already closed */ }
  }
}

function launchChrome(chrome, profile) {
  const headless = process.env.CHROME_HEADLESS_FLAG || '--headless=new';
  const args = [
    headless,
    '--disable-gpu',
    '--no-sandbox',
    '--disable-dev-shm-usage',
    '--no-first-run',
    '--no-default-browser-check',
    '--remote-debugging-port=0',
    `--user-data-dir=${profile}`,
    'about:blank',
  ];
  const child = spawn(chrome, args, { stdio: ['ignore', 'ignore', 'pipe'] });
  const wsUrl = new Promise((resolve, reject) => {
    let buffer = '';
    const timer = setTimeout(() => reject(new Error(`Chrome did not expose DevTools:\n${buffer}`)), 30000);
    child.stderr.on('data', (chunk) => {
      buffer += chunk.toString();
      const match = buffer.match(/DevTools listening on (ws:\/\/[^\s]+)/);
      if (match) {
        clearTimeout(timer);
        resolve(match[1]);
      }
    });
    child.once('exit', (code) => {
      clearTimeout(timer);
      reject(new Error(`Chrome exited early (${code}):\n${buffer}`));
    });
  });
  return { child, wsUrl };
}

const PNG_1X1 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

async function writeFixture(root) {
  await mkdir(join(root, 'sub'), { recursive: true });
  await mkdir(join(root, 'level1/level2/level3/level4/other'), { recursive: true });
  await writeFile(join(root, 'level1/note.md'), '# Level 1\n');
  await writeFile(join(root, 'level1/level2/note.md'), '# Level 2\n');
  await writeFile(join(root, 'level1/level2/level3/note.md'), '# Level 3\n');
  await writeFile(join(root, 'level1/level2/level3/sibling.md'), '# Sibling\n');
  await writeFile(join(root, 'level1/level2/level3/level4/deep.md'), '# Deep\n');
  await writeFile(join(root, 'level1/level2/level3/level4/other/other.md'), '# Other\n');
  const image = Buffer.from(PNG_1X1, 'base64');
  await writeFile(join(root, 'img.png'), image);
  await writeFile(join(root, 'sub', 'img.png'), image);
  const filler = Array.from({ length: 120 }, (_, i) => `第 ${i + 1} 段，用来把页面撑到可滚动。`).join('\n\n');
  await writeFile(
    join(root, 'page.md'),
    `# Probe\n\n中文 **粗体**。\n\n## Section A\n\n\`\`\`python\ndef f():\n    return 1\n\`\`\`\n\n\`\`\`\nplain fence text\n\`\`\`\n\n### Sub\n\n![图](img.png)\n\n[目录](/)\n\n#### Detail\n\n细节 Probe 段落。\n\n##### Note\n\n注释段落。\n\n###### Tiny\n\n最小段落。\n\n## Section B\n\n末尾段落。\n\n| 列 | 值 |\n|---|---|\n| a | 1 |\n\n- [ ] todo\n- [x] done\n\n> [!NOTE]\n> alert body\n\nterm\n: definition\n\n==hl== ++ins++ ||spoiler|| :smile: ref[^1]\n\n[^1]: note body\n\n${filler}\n`,
  );
  const longSections = Array.from(
    { length: 60 },
    (_, i) => `## Long Section ${String(i + 1).padStart(2, '0')}\n\n第 ${i + 1} 节正文。`,
  ).join('\n\n');
  await writeFile(join(root, 'long.md'), `# Long Document\n\n${longSections}\n\n${filler}\n`);
  await writeFile(
    join(root, 'large.svg'),
    '<svg xmlns="http://www.w3.org/2000/svg" width="2400" height="1600" viewBox="0 0 2400 1600"><rect width="2400" height="1600" fill="#0969da"/><rect x="400" y="300" width="1600" height="1000" rx="48" fill="#ddf4ff"/><circle cx="1200" cy="800" r="320" fill="#bd93f9"/></svg>\n',
  );
  await writeFile(join(root, 'large-image.md'), '# Large Image\n\n![large](large.svg)\n');
  await writeFile(join(root, 'italic-export.md'), '# Italic Export\n\n*斜体文字* 与 `code`。\n');
  await writeFile(join(root, 'export-dir.md'), '# 目录导出\n\n[进入子目录](sub/)\n');
  await writeFile(
    join(root, 'table-columns.md'),
    '# 表格列宽\n\n| 名称 | 状态 | 说明 |\n| --- | --- | --- |\n| alpha | OK | ' + 'https://example.com/' + 'a'.repeat(120) + ' |\n',
  );
  await writeFile(
    join(root, 'export-bottom.md'),
    '# Bottom Marker\n\n' + Array.from({ length: 60 }, (_, i) => `Bottom paragraph ${i + 1} export check.`).join('\n\n') + '\n\n<div style="height:24px;background:rgb(255,0,0)"></div>\n',
  );
  await writeFile(
    join(root, 'wide-table.md'),
    '# Wide Table\n\n| 列一 | 列二 | 列三 | 列四 |\n| --- | --- | --- | --- |\n| ' + 'A'.repeat(120) + ' | ' + 'https://example.com/' + 'b'.repeat(120) + ' | 短 | 末尾很长的一段中文内容用来测试打印分页与列宽分配是否会被裁切 |\n',
  );

  await writeFile(join(root, 'sub', 'page.md'), '# Sub\n\n[上级](/) · ![图](img.png)\n');
  await writeFile(
    join(root, 'page.html'),
    '<!doctype html><html><head><meta charset="utf-8"><title>HTML Probe</title><link rel="stylesheet" href="probe.css"></head><body><h1>HTML Probe</h1><p>htmlneedle</p><script>document.body.dataset.script="yes"</script></body></html>\n',
  );
  await writeFile(join(root, 'probe.css'), 'body { background-color: rgb(1, 2, 3); }\n');
  await writeFile(
    join(root, 'origin.html'),
    '<!doctype html><html><head><meta charset="utf-8"><title>Origin Probe</title><link rel="stylesheet" href="origin.css"></head><body><h1 id="origin-title">pending</h1><p id="origin-module">module: pending</p><p id="origin-storage">storage: pending</p><p id="origin-fetch">fetch: pending</p><p id="origin-sw">sw: pending</p><script type="module" src="origin.js"></script></body></html>\n',
  );
  await writeFile(join(root, 'origin.css'), 'body { background-color: rgb(4, 5, 6); }\n');
  await writeFile(join(root, 'origin-module.js'), 'export const value = "ok";\n');
  await writeFile(join(root, 'origin.json'), '{"value":"ok"}\n');
  await writeFile(
    join(root, 'origin-sw.js'),
    'self.addEventListener("install", () => self.skipWaiting());\nself.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));\n',
  );
  await writeFile(
    join(root, 'origin.js'),
    [
      'import { value } from "./origin-module.js";',
      'const set = (id, text) => { const node = document.getElementById(id); if (node) node.textContent = text; };',
      'set("origin-module", "module: " + value);',
      'try { sessionStorage.setItem("origin", "ok"); set("origin-storage", "storage: " + sessionStorage.getItem("origin")); }',
      'catch (error) { set("origin-storage", "storage: " + error.name); }',
      'fetch("./origin.json", { cache: "no-store" }).then((response) => response.json())',
      '  .then((data) => set("origin-fetch", "fetch: " + data.value))',
      '  .catch((error) => set("origin-fetch", "fetch: " + error.name));',
      'if ("serviceWorker" in navigator) {',
      '  navigator.serviceWorker.register("./origin-sw.js").then(() => set("origin-sw", "sw: registered"))',
      '    .catch((error) => set("origin-sw", "sw: " + error.name));',
      '} else { set("origin-sw", "sw: unavailable"); }',
      'set("origin-title", "HTML second origin ok");',
      '',
    ].join('\n'),
  );
  await writeFile(
    join(root, 'evil.svg'),
    '<svg xmlns="http://www.w3.org/2000/svg"><script>document.documentElement.dataset.x=1</script></svg>\n',
  );
  for (const name of ['sample.zip', 'sample.jar', 'sample.epub', 'sample.cbz', 'sample.tar.bz2', 'sample.tar.xz', 'encrypted.zip', 'cp437.zip']) {
    await copyFile(join(REPO, 'tests', 'fixtures', 'archives', name), join(root, name));
  }
  await copyFile(join(REPO, 'tests', 'fixtures', 'archives', 'docs', 'page.xhtml'), join(root, 'page.xhtml'));
  await copyFile(join(REPO, 'tests', 'fixtures', 'blockquote-spacing', 'quote.md'), join(root, 'quote.md'));
  await copyFile(join(REPO, 'tests', 'fixtures', 'export-artifact', 'doc.md'), join(root, 'export.md'));
  await copyFile(join(REPO, 'tests', 'fixtures', 'export-artifact', 'pic.png'), join(root, 'pic.png'));
  await copyFile(
    join(REPO, 'tests', 'fixtures', 'export-html-raw-behavior', 'doc.md'),
    join(root, 'raw-behavior.md'),
  );
  const imageInline = join(REPO, 'tests', 'fixtures', 'export-html-image-inline');
  await copyFile(join(imageInline, 'doc.md'), join(root, 'image-export.md'));
  await copyFile(join(imageInline, 'fallback.md'), join(root, 'image-fallback.md'));
  for (const name of ['anim.gif', 'photo.jpg', 'vector.svg']) {
    await copyFile(join(imageInline, name), join(root, name));
  }
  const linkedDocs = join(REPO, 'tests', 'fixtures', 'export-html-linked-docs');
  await copyFile(join(linkedDocs, 'doc.md'), join(root, 'doc.md'));
  for (const name of ['a.md', 'b.html', 'c.html']) {
    await copyFile(join(linkedDocs, name), join(root, name));
  }
  for (const dir of ['img', 'assets', 'media']) {
    await mkdir(join(root, dir), { recursive: true });
    for (const name of await readdir(join(linkedDocs, dir))) {
      await copyFile(join(linkedDocs, dir, name), join(root, dir, name));
    }
  }
  const manyLinks = Array.from({ length: 201 }, (_, i) => `[m${String(i).padStart(3, '0')}](many-${String(i).padStart(3, '0')}.md)`).join('\n');
  await writeFile(join(root, 'many.md'), `# Many Links\n\n${manyLinks}\n`);
  for (let i = 0; i < 201; i += 1) {
    await writeFile(join(root, `many-${String(i).padStart(3, '0')}.md`), `# Many ${i}\n\nbody ${i}\n`);
  }
  for (let i = 1; i <= 18; i += 1) {
    const next = i < 18 ? `[next](deep-${String(i + 1).padStart(2, '0')}.md)` : '';
    await writeFile(join(root, `deep-${String(i).padStart(2, '0')}.md`), `# Deep ${i}\n\n${next}\n`);
  }
  await writeFile(join(root, 'deep.md'), '# Deep Root\n\n[first](deep-01.md)\n');
  for (const name of ['wide.png', 'tone.wav', 'clip.mp4']) {
    await copyFile(join(REPO, 'tests', 'fixtures', 'media-preview', name), join(root, name));
  }
  await copyFile(join(REPO, 'tests', 'fixtures', 'toc-all-levels', 'root', 'multi-h1.md'), join(root, 'multi-h1.md'));
  await writeFile(join(root, 'toc-tail.md'), `# Tail Document\n\n${Array.from({ length: 34 }, (_, i) => `Tail filler paragraph ${i + 1} to make the page scrollable.`).join('\n\n')}\n\n## 已知限制\n\n尾部短段落。\n\n## 清理\n\n结束。\n`);
  const encodingFixtures = join(REPO, 'tests', 'fixtures', 'encodings');
  for (const name of await readdir(encodingFixtures)) {
    if (name === 'README.md') continue;
    await copyFile(join(encodingFixtures, name), join(root, name));
  }
  await writeFile(join(root, 'plain.txt'), 'plain text without a language\nsecond line\n');
  await writeFile(join(root, 'small.rs'), 'fn main() {\n    let x = 1;\n    println!("{}", x);\n}\n');
  await writeFile(join(root, '这是一个非常非常长的名称用来测试窄屏换行和操作按钮布局-2026-12-08.md'), '# long\n');
  await writeFile(join(root, 'single.md'), '只有正文，没有标题。\n');
  await writeFile(join(root, 'huge-code.md'), `# Huge\n\n\`\`\`js\n${'const x = 1;\n'.repeat(22000)}\`\`\`\n`);
  const bigLines = Array.from({ length: 15000 }, (_, i) => `line ${i + 1} the quick brown fox jumps over the lazy dog`).join('\n') + '\n';
  await writeFile(join(root, 'big.txt'), bigLines);
  await writeFile(join(root, 'large-single.js'), `/* large single block */\nconst payload = "${'x'.repeat(320 * 1024)}";\n`);
  await copyFile(join(REPO, 'tests', 'fixtures', 'large-source-highlight', 'root', 'big.rs'), join(root, 'big.rs'));
  const wideText = `${'wide-line-'.repeat(450)}\n${Array.from({ length: 12000 }, (_, i) => `row ${i + 1} ${'x'.repeat(30)}`).join('\n')}\n`;
  await writeFile(join(root, 'wide.txt'), wideText);
  for (let i = 0; i < 40; i += 1) {
    await writeFile(join(root, 'sub', `f${String(i).padStart(2, '0')}.md`), `# ${i}\n`);
  }
  await mkdir(join(root, 'search-many'), { recursive: true });
  for (let i = 0; i < 45; i += 1) {
    await writeFile(join(root, 'search-many', `batch-${String(i).padStart(2, '0')}.md`), `# batchneedle ${i}\n`);
  }
  const sortRoot = join(root, 'sort-test');
  await mkdir(join(sortRoot, 'alpha-folder'), { recursive: true });
  await mkdir(join(sortRoot, 'beta-folder'), { recursive: true });
  await writeFile(join(sortRoot, 'a-small.txt'), 'x'.repeat(10));
  await writeFile(join(sortRoot, 'b-large.txt'), 'x'.repeat(4096));
  await writeFile(join(sortRoot, 'c-medium.txt'), 'x'.repeat(2048));
  const sortStamp = (day) => new Date(Date.UTC(2025, 0, day, 0, 0, 0));
  await utimes(join(sortRoot, 'beta-folder'), sortStamp(1), sortStamp(1));
  await utimes(join(sortRoot, 'b-large.txt'), sortStamp(2), sortStamp(2));
  await utimes(join(sortRoot, 'a-small.txt'), sortStamp(3), sortStamp(3));
  await utimes(join(sortRoot, 'c-medium.txt'), sortStamp(4), sortStamp(4));
  await utimes(join(sortRoot, 'alpha-folder'), sortStamp(5), sortStamp(5));
  const iconRoot = join(root, 'icon-test');
  await mkdir(join(iconRoot, 'folder'), { recursive: true });
  const iconFiles = [
    'note.md', 'data.json', 'app.mjs', 'app.ts', 'script.py', 'main.go', 'lib.rs',
    'Main.java', 'Main.kt', 'base.c', 'base.cpp', 'Program.cs', 'app.rb', 'index.php',
    'tool.lua', 'run.sh', 'page.html', 'site.css', 'site.scss', 'theme.less',
    'data.xml', 'config.yml', 'Cargo.toml', 'settings.ini', 'Dockerfile', 'Makefile',
    'archive.zip', 'library.jar', 'book.epub', 'report.pdf', 'UPPER.PDF', 'letter.docx',
    'slides.pptx', 'sheet.xlsx', 'photo.png', 'diagram.svg', 'song.mp3', 'clip.mp4',
    'font.woff2', 'notes.txt', 'schema.sql', 'unknown.xyz', 'README',
  ];
  for (const name of iconFiles) {
    await writeFile(join(iconRoot, name), 'icon fixture\n');
  }
}

async function main() {
  const chrome = findChrome();
  if (!chrome) {
    console.error('Chrome/Chromium not found; set CHROME=...');
    process.exit(2);
  }
  const binary = findBinary();
  const version = spawnSync(chrome, ['--version'], { encoding: 'utf8' }).stdout.trim();
  console.log(`Chrome: ${version || chrome}`);
  const tmp = await mkdtemp(join(tmpdir(), 'mirador-browser-'));
  const root = join(tmp, 'root');
  const profile = join(tmp, 'chrome');
  await mkdir(root, { recursive: true });
  await writeFixture(root);

  const port = await freePort();
  const base = `http://127.0.0.1:${port}`;
  const server = spawn(
    binary,
    ['--root', root, '--host', '127.0.0.1', '--port', String(port), '--port-tries', '0', '--trust'],
    { stdio: ['ignore', 'ignore', 'pipe'] },
  );
  let serverErr = '';
  server.stderr.on('data', (chunk) => { serverErr += chunk.toString(); });

  const untrustedPort = await freePort();
  const untrustedBase = `http://127.0.0.1:${untrustedPort}`;
  let htmlPort = await freePort();
  while (htmlPort === untrustedPort || htmlPort === port) {
    htmlPort = await freePort();
  }
  const htmlBase = `http://127.0.0.1:${htmlPort}`;
  const untrustedServer = spawn(
    binary,
    [
      '--root', root,
      '--host', '127.0.0.1',
      '--port', String(untrustedPort),
      '--port-tries', '0',
      '--untrusted',
      '--html-port', String(htmlPort),
    ],
    { stdio: ['ignore', 'ignore', 'pipe'] },
  );
  let untrustedErr = '';
  untrustedServer.stderr.on('data', (chunk) => { untrustedErr += chunk.toString(); });

  let litePort = await freePort();
  while (litePort === port || litePort === untrustedPort || litePort === htmlPort) {
    litePort = await freePort();
  }
  const liteBase = `http://127.0.0.1:${litePort}`;
  const liteServer = spawn(
    binary,
    [
      '--root', root,
      '--host', '127.0.0.1',
      '--port', String(litePort),
      '--port-tries', '0',
      '--trust',
      '--max-preview', '256K',
    ],
    { stdio: ['ignore', 'ignore', 'pipe'] },
  );
  let liteErr = '';
  liteServer.stderr.on('data', (chunk) => { liteErr += chunk.toString(); });

  const { child: chromeChild, wsUrl } = launchChrome(chrome, profile);
  let browser;
  try {
    if (!(await waitHttp(`${base}/`))) {
      throw new Error(`server did not start: ${serverErr}`);
    }
    if (!(await waitHttp(`${untrustedBase}/`))) {
      throw new Error(`untrusted server did not start: ${untrustedErr}`);
    }
    if (!(await waitHttp(`${liteBase}/`))) {
      throw new Error(`lite server did not start: ${liteErr}`);
    }
    browser = await CDP.connect(await wsUrl);
    const { targetId } = await browser.send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await browser.send('Target.attachToTarget', { targetId, flatten: true });
    const page = {
      send: (method, params = {}) => browser.send(method, params, sessionId),
    };
    const requests = [];
    browser.on('Network.requestWillBeSent', (params, sid) => {
      if (sid === sessionId) requests.push(params.request.url);
    });
    await page.send('Page.enable');
    await page.send('Runtime.enable');
    await page.send('Network.enable');
    await page.send('Page.bringToFront');
    await page.send('Emulation.setFocusEmulationEnabled', { enabled: true }).catch(() => {});
    await page.send('Page.setWebLifecycleState', { state: 'active' }).catch(() => {});
    await page.send('Emulation.setDeviceMetricsOverride', {
      width: 1200, height: 320, deviceScaleFactor: 1, mobile: false,
    });
    try {
      await browser.send('Browser.grantPermissions', {
        origin: base,
        permissions: ['clipboardReadWrite', 'clipboardSanitizedWrite'],
      });
    } catch (err) {
      console.log(`  (warn) clipboard permission: ${err.message}`);
    }

    const evaluate = async (expression) => {
      const result = await page.send('Runtime.evaluate', {
        expression,
        returnByValue: true,
        awaitPromise: true,
        userGesture: true,
      });
      if (result.exceptionDetails) {
        throw new Error(result.exceptionDetails.exception?.description || 'evaluate failed');
      }
      return result.result.value;
    };
    const crumbsComplete = (selector, needle) => evaluate(`(() => {
      const crumbs = document.querySelector(${JSON.stringify(selector)});
      if (!crumbs) return false;
      const root = Array.from(crumbs.querySelectorAll('a')).find((a) => a.getAttribute('href') === '/');
      return Boolean(root) && crumbs.textContent.includes(${JSON.stringify(needle)});
    })()`);
    const goto = async (path, origin = base) => {
      requests.length = 0;
      await page.send('Page.navigate', { url: `${origin}${path}` });
      const deadline = Date.now() + 8000;
      while (Date.now() < deadline) {
        if ((await evaluate('document.readyState')) === 'complete') break;
        await sleep(50);
      }
      await sleep(500);
    };
    const waitFor = async (expression, timeoutMs = 3000) => {
      const deadline = Date.now() + timeoutMs;
      while (Date.now() < deadline) {
        if (await evaluate(expression)) return true;
        await sleep(50);
      }
      return false;
    };
    const scrollContentTo = (top) => evaluate(`(() => {
      const card = document.querySelector('.content-card');
      if (card && getComputedStyle(card).overflowY === 'auto') {
        card.scrollTop = ${Number(top)};
        return card.scrollTop;
      }
      window.scrollTo(0, ${Number(top)});
      return window.scrollY;
    })()`);
    const scrollContentToBottom = () => evaluate(`(() => {
      const card = document.querySelector('.content-card');
      if (card && getComputedStyle(card).overflowY === 'auto') {
        card.scrollTop = card.scrollHeight;
        return card.scrollTop;
      }
      window.scrollTo(0, document.body.scrollHeight);
      return window.scrollY;
    })()`);
    const currentScrollTop = () => evaluate(`(() => {
      const card = document.querySelector('.content-card');
      return card && getComputedStyle(card).overflowY === 'auto' ? card.scrollTop : window.scrollY;
    })()`);

    console.log('== preview page ==');
    await goto('/page.md');
    check('标题渲染', (await evaluate('document.querySelector("article.markdown-body h1").textContent')) === 'Probe');
    check('文档页不挂 minimap', (await evaluate('document.querySelector(".minimap") === null')) === true);
    await waitFor('document.querySelector(".card-scrollbar") !== null', 3000);
    const docRail = await evaluate(`(() => {
      const rail = document.querySelector('.card-scrollbar');
      const card = document.querySelector('.content-card');
      const head = document.querySelector('.island-head');
      if (!rail) return null;
      const r = rail.getBoundingClientRect();
      return {
        native: getComputedStyle(card).scrollbarWidth,
        top: Math.round(r.top),
        bottom: Math.round(r.bottom),
        headBottom: Math.round(head.getBoundingClientRect().bottom),
        cardBottom: Math.round(card.getBoundingClientRect().bottom),
        opacity: getComputedStyle(rail).opacity,
      };
    })()`);
    check(
      '文档页滚动条在正文区内',
      docRail !== null && docRail.native === 'none' && docRail.top >= docRail.headBottom - 1 && docRail.bottom <= docRail.cardBottom - 6,
      JSON.stringify(docRail),
    );
    check('文档页滚动条默认隐藏', docRail?.opacity === '0', JSON.stringify(docRail));
    await evaluate('document.querySelector(".content-card").scrollTop = 400');
    check(
      '文档页滚动条滚动时显示',
      await waitFor('getComputedStyle(document.querySelector(".card-scrollbar")).opacity === "1"', 2000),
    );
    await evaluate('document.querySelector(".content-card").scrollTop = 0');
    await evaluate('document.getElementById("find-open").click()');
    check('查找面板打开', await waitFor('document.getElementById("find-panel")?.hidden === false', 2000));
    await evaluate(`(() => {
      const input = document.getElementById('find-input');
      input.value = 'Probe';
      input.dispatchEvent(new Event('input', { bubbles: true }));
    })()`);
    await sleep(350);
    const findCount = (await evaluate('document.getElementById("find-count")?.textContent')) || '';
    check('查找有结果', findCount !== '0/0', findCount);
    const findMarkStyle = await evaluate(`(() => {
      const mark = document.querySelector('mark.find-hit:not(.is-active)');
      const active = document.querySelector('mark.find-hit.is-active');
      const style = mark ? getComputedStyle(mark) : null;
      const activeStyle = active ? getComputedStyle(active) : null;
      return { bg: style?.backgroundColor || '', active: activeStyle?.backgroundColor || '' };
    })()`);
    check('页内查找高亮统一使用 primary 色系', findMarkStyle.bg === 'rgb(221, 229, 240)' && findMarkStyle.active === 'rgb(79, 95, 115)', JSON.stringify(findMarkStyle));
    await evaluate('document.getElementById("find-open").click()');
    check('再次点击查找按钮收起', (await evaluate('document.getElementById("find-panel")?.hidden')) === true);
    check('收起后保留查询', (await evaluate('document.getElementById("find-input")?.value')) === 'Probe');
    await evaluate('document.getElementById("find-open").click()');
    check('重开保留结果次数', await waitFor(`document.getElementById('find-count')?.textContent === ${JSON.stringify(findCount)}`, 2000));
    await evaluate('document.querySelector(".find-close")?.click()');
    const tableGrid = await evaluate(`(() => {
      const cell = document.querySelector('.markdown-body td');
      const th = document.querySelector('.markdown-body thead th');
      const style = getComputedStyle(cell);
      return {
        left: style.borderLeftWidth,
        right: style.borderRightWidth,
        bottom: style.borderBottomWidth,
        thBg: getComputedStyle(th).backgroundColor,
      };
    })()`);
    check('表格单元格无竖线仅保留横向分隔', tableGrid.left === '0px' && tableGrid.right === '0px', JSON.stringify(tableGrid));
    check('表头有浅底', tableGrid.thBg !== 'rgba(0, 0, 0, 0)', JSON.stringify(tableGrid));
    const tasks = await evaluate(`(() => [...document.querySelectorAll('.markdown-body .task-list-item')].map((li) => {
      const box = li.querySelector('input[type=checkbox]');
      return {
        checked: box?.checked,
        disabled: box?.disabled,
        text: li.textContent.trim(),
        listStyle: getComputedStyle(li).listStyleType,
      };
    }))()`);
    check('任务列表是只读复选框', tasks.length === 2 && tasks.every((t) => t.disabled) && tasks[0].checked === false && tasks[1].checked === true, JSON.stringify(tasks));
    check('任务列表条目无项目符号', tasks.every((t) => t.listStyle === 'none'), JSON.stringify(tasks));
    check('任务列表标记不出现在文本', tasks.every((t) => !t.text.includes('[')), JSON.stringify(tasks));
    const extensions = await evaluate(`(() => {
      const alert = document.querySelector('.markdown-body .markdown-alert');
      const dl = document.querySelector('.markdown-body dl');
      const footnotes = document.querySelector('.markdown-body .footnotes');
      return {
        alert: alert?.className,
        alertTitle: alert?.querySelector('.markdown-alert-title')?.textContent,
        dl: Boolean(dl && dl.querySelector('dt') && dl.querySelector('dd')),
        footnote: Boolean(footnotes && footnotes.querySelector('li[id]')),
        mark: document.querySelector('.markdown-body mark')?.textContent,
        ins: document.querySelector('.markdown-body ins')?.textContent,
        spoiler: document.querySelector('.markdown-body .spoiler')?.textContent,
        spoilerVisible: (() => { const el = document.querySelector('.markdown-body .spoiler'); return el ? getComputedStyle(el).color !== 'rgba(0, 0, 0, 0)' : false; })(),
        emoji: [...document.querySelectorAll('.markdown-body p')].some((el) => el.textContent.includes('😄')),
        anchor: document.querySelector('.markdown-body h1 .anchor')?.getAttribute('href'),
        headingId: document.querySelector('.markdown-body h1')?.id,
      };
    })()`);
    check('提示块结构', extensions.alert === 'markdown-alert markdown-alert-note' && extensions.alertTitle === 'Note', JSON.stringify(extensions));
    check('定义列表结构', extensions.dl, JSON.stringify(extensions));
    check('脚注结构', extensions.footnote, JSON.stringify(extensions));
    check('行内扩展', extensions.mark === 'hl' && extensions.ins === 'ins' && extensions.spoiler === 'spoiler', JSON.stringify(extensions));
    check('剧透默认可见', extensions.spoilerVisible === true, JSON.stringify(extensions));
    check('emoji shortcode', extensions.emoji, JSON.stringify(extensions));
    check('标题 id 与锚点', extensions.headingId === 'probe' && extensions.anchor === '#probe', JSON.stringify(extensions));
    check('文档面包屑完整', await crumbsComplete('.gap-crumb .crumbs', 'page.md'));
    check('顶栏显示文件名', (await evaluate('document.querySelector(".topbar-title h1")?.textContent')) === 'page.md');
    check(
      '顶栏首页按钮使用 home 图标并链接首页',
      (await evaluate(`(() => {
        const brand = document.querySelector('.topbar .brand');
        const icon = brand?.querySelector('.icon.material-symbols-rounded');
        const nav = document.getElementById('nav-toggle')?.getBoundingClientRect();
        const box = brand?.getBoundingClientRect();
        return Boolean(brand) &&
          brand.getAttribute('href') === '/' &&
          brand.getAttribute('aria-label') === '返回首页' &&
          icon?.dataset.icon === 'home' &&
          brand.querySelector('img') === null &&
          Boolean(nav && box && box.right <= nav.left);
      })()`)) === true,
    );
    const topbarIcons = await evaluate(`(() => {
      const els = ['.topbar .brand', '#nav-toggle', '#search-open', '#appearance-toggle']
        .map((selector) => document.querySelector(selector));
      if (els.some((el) => !el)) return { ok: false, reason: 'missing' };
      const rects = els.map((el) => el.getBoundingClientRect());
      const icons = els.map((el) => el.querySelector('.icon.material-symbols-rounded')?.getBoundingClientRect());
      if (icons.some((rect) => !rect)) return { ok: false, reason: 'missing icon' };
      const center = (rect) => [Math.round((rect.left + rect.right) * 50) / 100, Math.round((rect.top + rect.bottom) * 50) / 100];
      const sizes = rects.map((rect) => [Math.round(rect.width), Math.round(rect.height)]);
      const centers = rects.map(center);
      const iconCenters = icons.map(center);
      const leftGap = Math.round((rects[1].left - rects[0].right) * 100) / 100;
      const rightGap = Math.round((rects[3].left - rects[2].right) * 100) / 100;
      const sameY = centers.every((point) => Math.abs(point[1] - centers[0][1]) < 0.01);
      const iconCentered = iconCenters.every((point, index) =>
        Math.abs(point[0] - centers[index][0]) < 0.01 && Math.abs(point[1] - centers[index][1]) < 0.01);
      return {
        ok: sizes.every(([w, h]) => w === 40 && h === 40) &&
          sameY && iconCentered && Math.abs(leftGap - rightGap) < 0.01 && leftGap === 4,
        sizes, centers, iconCenters, leftGap, rightGap, sameY, iconCentered,
      };
    })()`);
    check(
      '顶栏两侧图标等距且同一水平线',
      topbarIcons.ok === true,
      JSON.stringify(topbarIcons),
    );
    check(
      '不提供品牌标与自定义 favicon',
      (await evaluate(`(() => {
        const html = document.documentElement.outerHTML;
        const links = [...document.querySelectorAll('link[rel="icon"]')];
        return document.querySelector('img.brand-mark') === null &&
          !html.includes('favicon.svg') && !html.includes('favicon.png') &&
          links.length === 1 && links[0].getAttribute('href') === 'data:,';
      })()`)) === true,
    );
    check(
      '主岛文件信息',
      (await evaluate(`(() => {
        const text = document.querySelector('.island-meta')?.textContent || '';
        return text.includes('Markdown') && text.includes('KB') && text.includes('行') && !text.includes('更新于');
      })()`)) === true,
    );
    check('主岛操作齐全', (await evaluate('[...document.querySelectorAll(".island-actions .action")].map((a) => a.getAttribute("data-tip")).join(",")')) === '搜索,复制,下载,源码,导出图片,导出 PDF,导出 HTML');
    check('主岛功能区为 sticky 顶栏', (await evaluate(`(() => {
      const cardEl = document.querySelector('.content-card');
      const card = cardEl.getBoundingClientRect();
      const head = document.querySelector('.island-head').getBoundingClientRect();
      return Math.abs(head.x - card.x) <= 2 && Math.abs(head.width - cardEl.clientWidth) <= 2 && getComputedStyle(document.querySelector('.island-head')).position === 'sticky';
    })()`)) === true);
    check('代码文档加载 highlight.js', (await evaluate(`!!document.querySelector('script[src*="/_assets/highlight.js"]')`)) === true);
    check('代码文档加载 highlight.css', (await evaluate(`!!document.querySelector('link[href*="/_assets/highlight.css"]')`)) === true);
    check('代码块数量', (await evaluate('document.querySelectorAll("pre code").length')) === 2);
    check('highlight.js 着色', await waitFor('document.querySelectorAll("pre code.hljs span").length > 0', 3000));
    // Slow-machine regression: app.js boots before the 1MB highlight.js bundle.
    // Islands must wait for the deferred script instead of marking highlight as
    // done while window.hljs is still undefined.
    let slowHljs = false;
    browser.on('Fetch.requestPaused', (params) => {
      const delay = slowHljs && params.request.url.includes('/_assets/highlight.js') ? 700 : 0;
      setTimeout(() => {
        page.send('Fetch.continueRequest', { requestId: params.requestId }).catch(() => {});
      }, delay);
    });
    await page.send('Fetch.enable', { patterns: [{ urlPattern: '*highlight.js*' }] });
    await page.send('Network.setCacheDisabled', { cacheDisabled: true });
    slowHljs = true;
    await goto('/page.md');
    check('highlight.js 延迟加载后代码块仍着色', await waitFor('document.querySelectorAll("pre code.hljs span").length > 0', 4000));
    await goto('/page.md?raw=1');
    check('highlight.js 延迟加载后源码仍着色', await waitFor('document.querySelectorAll(".source .code code.hljs span").length > 0', 4000));
    await page.send('Page.navigate', { url: `${base}/page.md` });
    await waitFor('window.__miradorIslands?.mounted.includes("filetools")', 3000);
    await evaluate('document.getElementById("find-open")?.click()');
    await evaluate(`(() => {
      const input = document.getElementById('find-input');
      input.value = 'return';
      input.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    })()`);
    check(
      '延迟高亮后查找仍保留命中',
      await waitFor(
        'document.querySelectorAll("mark.find-hit").length > 0 && document.querySelectorAll("pre code.hljs span").length > 0',
        6000,
      ),
    );
    slowHljs = false;
    await page.send('Fetch.disable');
    await page.send('Network.setCacheDisabled', { cacheDisabled: false });
    await goto('/page.md');
    check('复制按钮已注入', (await evaluate('document.querySelectorAll(".copy-btn").length')) === 2);
    check('代码块语言条', (await evaluate('document.querySelector(".code-block .code-bar .lang")?.textContent')) === 'python');
    check('无语言围栏不高亮', (await evaluate('[...document.querySelectorAll(".code-block")].some(b => b.querySelector(".lang")?.textContent === "代码" && !b.querySelector("code.hljs"))')) === true);
    check('页内目录已生成', (await evaluate('document.querySelectorAll("#toc-slot .toc-link").length')) === 7);
    check(
      '页内目录覆盖 h1–h6',
      (await evaluate(`(() => {
        const links = [...document.querySelectorAll('#toc-slot .toc-link')];
        return links.length === 7 && ['toc-h1', 'toc-h2', 'toc-h3', 'toc-h4', 'toc-h5', 'toc-h6'].every((cls) => links.some((a) => a.classList.contains(cls)));
      })()`)) === true,
    );
    const tocIndents = await evaluate(`(() => {
      const width = (cls) => parseFloat(getComputedStyle(document.querySelector('#toc-slot .toc-link.' + cls)).paddingLeft);
      return ['toc-h2', 'toc-h3', 'toc-h4', 'toc-h5', 'toc-h6'].map(width);
    })()`);
    check('页内目录逐级缩进', tocIndents.every((value, index) => index === 0 || value > tocIndents[index - 1]), JSON.stringify(tocIndents));
    check('导航默认关闭', (await evaluate('document.documentElement.dataset.navOpen === undefined && getComputedStyle(document.getElementById("nav-panel")).display === "none"')) === true);
    check('导航树未预渲染', (await evaluate('document.querySelectorAll("#nav-panel .nav-file").length')) === 0);
    check(
      '导航空闲预取完成',
      await waitFor('performance.getEntriesByType("resource").some((entry) => entry.name.includes("/_nav?__mirador=nav") && entry.responseEnd > 0)', 3000),
    );
    check('导航预取后仍关闭', (await evaluate('getComputedStyle(document.getElementById("nav-panel")).display')) === 'none');
    check('无外部资源请求', requests.every((url) => url.startsWith(base) || url.startsWith('data:')), requests.join(', '));
    check('CSP 允许同源 Worker', (await evaluate(`fetch('/').then((r) => r.headers.get('content-security-policy') || '').then((v) => v.includes("worker-src 'self'"))`)) === true);

    await evaluate('document.querySelector(".copy-btn").click()');
    await sleep(300);
    const copyText = await evaluate('document.querySelector(".copy-btn").textContent');
    check('复制按钮反馈', copyText === '已复制', copyText);
    const clipboard = await evaluate('navigator.clipboard.readText()').catch(() => '');
    check('剪贴板内容', clipboard.includes('def f():'), JSON.stringify(clipboard.slice(0, 40)));

    await evaluate(`(() => {
      window.__legacyCopyCalls = 0;
      document.execCommand = (command) => {
        if (command === 'copy') {
          window.__legacyCopyCalls += 1;
          return true;
        }
        return false;
      };
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: { writeText: () => Promise.reject(new Error('denied')) },
      });
      return true;
    })()`);
    await evaluate('document.querySelector(".copy-btn").click()');
    await sleep(400);
    check(
      '剪贴板被拒时回退 execCommand',
      (await evaluate('window.__legacyCopyCalls')) >= 1 &&
        (await evaluate('document.querySelector(".copy-btn").textContent')) === '已复制',
    );
    await evaluate('document.execCommand = () => false');
    await evaluate('document.getElementById("copy-file")?.click()');
    check(
      '文件复制失败有可见提示',
      await waitFor('(document.querySelector(".toast")?.textContent || "").includes("复制失败")', 2500),
    );

    const zoom = await evaluate(`(() => {
      const a = document.querySelector('a.zoom');
      if (!a) return null;
      const img = a.querySelector('img');
      return { href: a.getAttribute('href'), src: img.getAttribute('src'), alt: img.alt };
    })()`);
    check('图片包裹存在', !!zoom, 'a.zoom missing');
    if (!zoom) throw new Error('fixture is missing a.zoom');
    check('href 与 src 相同', zoom.href === zoom.src, JSON.stringify(zoom));
    check('媒体预览岛已水合', await waitFor('window.__miradorIslands?.mounted.includes("media")', 3000));

    const modifierPrevented = await evaluate(`(() => {
      const a = document.querySelector('a.zoom');
      let preventedByApp = null;
      const guard = (event) => {
        preventedByApp = event.defaultPrevented;
        event.preventDefault();
        a.removeEventListener('click', guard);
      };
      a.addEventListener('click', guard);
      a.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, button: 0, ctrlKey: true }));
      return preventedByApp === false;
    })()`);
    check('修饰键点击不拦截', modifierPrevented === true);
    check('修饰键不打开预览岛', (await evaluate('document.querySelector("dialog.media-viewer")?.open !== true')) === true);

    await evaluate(`document.querySelector('a.zoom').dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 }))`);
    check('预览岛打开', await waitFor('document.querySelector("dialog.media-viewer")?.open === true', 2000));
    const modalState = await evaluate(`(() => {
      try { return document.querySelector('dialog.media-viewer')?.matches(':modal') === true; }
      catch { return null; }
    })()`);
    check('预览岛使用 modal', modalState === true || modalState === null, String(modalState));
    check('预览岛图片地址正确', (await evaluate('document.querySelector("dialog.media-viewer img.media-image")?.getAttribute("src")')) === zoom.href);
    check('预览岛焦点在 dialog', await waitFor('document.activeElement === document.querySelector("dialog.media-viewer")', 2000));
    const labels = await evaluate('[...document.querySelectorAll(".media-btn")].map((b) => b.getAttribute("aria-label")).join(",")');
    check('图片控件齐全', labels === '缩小,放大,适应窗口,原始大小,旋转,网页全屏,全屏,关闭', labels);
    const shell = await evaluate(`(() => {
      const dialog = document.querySelector('dialog.media-viewer');
      const panel = document.querySelector('.media-panel');
      const rect = dialog.getBoundingClientRect();
      return {
        smaller: rect.width < innerWidth && rect.height < innerHeight,
        alpha: getComputedStyle(panel).backgroundColor,
        radius: getComputedStyle(dialog).borderTopLeftRadius,
      };
    })()`);
    check('默认不是全屏覆盖', shell.smaller === true && parseFloat(shell.radius) > 0, JSON.stringify(shell));
    check('面板半透明', /(?:rgba\([^)]*|color\(srgb [^)]*\/ )[0-9]*\.\d+\)?/.test(shell.alpha), JSON.stringify(shell));
    const openAnim = await evaluate(`(async () => {
      document.querySelector('[data-media=close]').click();
      await new Promise((resolve) => setTimeout(resolve, 400));
      document.querySelector('a.zoom').dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 }));
      await new Promise((resolve) => setTimeout(resolve, 80));
      const dialog = document.querySelector('dialog.media-viewer');
      return {
        open: dialog?.open === true,
        count: (dialog?.getAnimations?.() || []).length,
        doc: (document.getAnimations?.() || []).length,
        backdrop: dialog ? getComputedStyle(dialog, '::backdrop').animationName : 'none',
        reduced: matchMedia('(prefers-reduced-motion: reduce)').matches,
      };
    })()`);
    check(
      '打开有入场动画',
      openAnim.open === true && (openAnim.reduced || openAnim.count >= 1 || openAnim.doc >= 1 || openAnim.backdrop !== 'none'),
      JSON.stringify(openAnim),
    );
    const themeColors = await evaluate(`(() => {
      const panel = document.querySelector('.media-panel');
      const root = document.documentElement;
      const light = getComputedStyle(panel).backgroundColor;
      root.dataset.theme = 'dark';
      const dark = getComputedStyle(panel).backgroundColor;
      delete root.dataset.theme;
      return { light, dark };
    })()`);
    check('面板跟随明暗主题', themeColors.light !== themeColors.dark && /rgba\(|color\(srgb /.test(themeColors.light) && /rgba\(|color\(srgb /.test(themeColors.dark), JSON.stringify(themeColors));
    const webFull = await evaluate(`(async () => {
      const dialog = document.querySelector('dialog.media-viewer');
      document.querySelector('[data-media=webfull]').click();
      await new Promise((r) => setTimeout(r, 400));
      const full = { width: dialog.getBoundingClientRect().width, viewport: innerWidth, cls: dialog.className };
      document.querySelector('[data-media=webfull]').click();
      await new Promise((r) => setTimeout(r, 400));
      return { full, back: dialog.getBoundingClientRect().width < innerWidth };
    })()`);
    check('网页全屏铺满视口', Math.abs(webFull.full.width - webFull.full.viewport) < 2 && /is-web-full/.test(webFull.full.cls), JSON.stringify(webFull));
    check('网页全屏可退出', webFull.back === true, JSON.stringify(webFull));
    const nativeFull = await evaluate(`(async () => {
      let called = false;
      const original = Element.prototype.requestFullscreen;
      Element.prototype.requestFullscreen = function () { called = true; return Promise.resolve(); };
      document.querySelector('[data-media=fullscreen]').click();
      await new Promise((r) => setTimeout(r, 60));
      Element.prototype.requestFullscreen = original;
      return called;
    })()`);
    check('全屏按钮调用 Fullscreen API', nativeFull === true);
    const zoomLabel = (await evaluate('document.querySelector(".media-scale")?.textContent')) || '';
    await evaluate('document.querySelector("[data-media=in]").click()');
    await sleep(80);
    const zoomedLabel = (await evaluate('document.querySelector(".media-scale")?.textContent')) || '';
    check('放大改变百分比', zoomLabel === '100%' && zoomedLabel !== '100%', JSON.stringify({ zoomLabel, zoomedLabel }));
    await evaluate('document.querySelector("[data-media=rotate]").click()');
    await sleep(80);
    check('旋转写入 transform', String(await evaluate('document.querySelector(".media-image")?.style.transform')).includes('rotate(90deg)'));
    await evaluate('document.querySelector("[data-media=fit]").click()');
    await sleep(80);
    check('适应窗口恢复比例', (await evaluate('document.querySelector(".media-scale")?.textContent')) === '100%');
    const rotatePoint = await evaluate(`(() => {
      const rect = document.querySelector('[data-media=rotate]').getBoundingClientRect();
      return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    })()`);
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: rotatePoint.x, y: rotatePoint.y });
    await page.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: rotatePoint.x, y: rotatePoint.y, button: 'left', clickCount: 1 });
    await page.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: rotatePoint.x, y: rotatePoint.y, button: 'left', clickCount: 1 });
    await sleep(120);
    const beforeSpace = await evaluate(`({
      focus: document.activeElement?.tagName,
      transform: document.querySelector('.media-image')?.style.transform || '',
    })`);
    await page.send('Input.dispatchKeyEvent', {
      type: 'keyDown', key: ' ', code: 'Space', text: ' ', unmodifiedText: ' ',
      windowsVirtualKeyCode: 32, nativeVirtualKeyCode: 32,
    });
    await page.send('Input.dispatchKeyEvent', {
      type: 'keyUp', key: ' ', code: 'Space',
      windowsVirtualKeyCode: 32, nativeVirtualKeyCode: 32,
    });
    await sleep(120);
    const afterSpace = await evaluate(`({
      focus: document.activeElement?.tagName,
      transform: document.querySelector('.media-image')?.style.transform || '',
    })`);
    check(
      '媒体按钮鼠标点击不抢焦点且空格不重复触发',
      beforeSpace.focus === 'DIALOG' && afterSpace.focus === 'DIALOG' &&
        beforeSpace.transform.includes('rotate(90deg)') && afterSpace.transform === beforeSpace.transform,
      JSON.stringify({ beforeSpace, afterSpace }),
    );
    const closeAnim = await evaluate(`(async () => {
      document.querySelector('[data-media=close]').click();
      await new Promise((resolve) => setTimeout(resolve, 30));
      const dialog = document.querySelector('dialog.media-viewer');
      const keys = (node) => (node?.getAnimations?.() || []).flatMap((animation) =>
        (animation.effect?.getKeyframes?.() || []).flatMap((frame) => Object.keys(frame)));
      const dialogKeys = keys(dialog);
      const opacity = dialog ? Number(getComputedStyle(dialog).opacity) : 1;
      return {
        open: dialog?.open === true,
        closing: dialog?.classList.contains('is-closing') === true,
        opacity,
        backdrop: dialog ? getComputedStyle(dialog, '::backdrop').animationName : '',
        dialogKeys,
        reduced: matchMedia('(prefers-reduced-motion: reduce)').matches,
      };
    })()`);
    check(
      '关闭动画 dialog 与遮罩同步淡出',
      closeAnim.reduced ||
        (closeAnim.open === true && closeAnim.closing &&
          closeAnim.backdrop === 'media-backdrop-out' &&
          closeAnim.dialogKeys.includes('opacity') && closeAnim.dialogKeys.includes('transform')),
      JSON.stringify(closeAnim),
    );
    check('关闭按钮生效', await waitFor('document.querySelector("dialog.media-viewer")?.open === false', 2000));
    check('鼠标关闭不留下焦点框', (await evaluate('document.activeElement !== document.querySelector("a.zoom")')) === true);
    await evaluate(`document.querySelector('a.zoom').dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 }))`);
    await waitFor('document.querySelector("dialog.media-viewer")?.open === true', 2000);
    await evaluate(`(() => {
      const dialog = document.querySelector('dialog.media-viewer');
      dialog.dispatchEvent(new Event('cancel', { cancelable: true, bubbles: true }));
    })()`);
    check('Esc 取消关闭预览岛', await waitFor('document.querySelector("dialog.media-viewer")?.open === false', 2000));
    check('键盘关闭把焦点还给图片链接', await waitFor('document.activeElement === document.querySelector("a.zoom")', 2000));

    await goto('/large-image.md');
    await evaluate(`document.querySelector('a.zoom').dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 }))`);
    check('大图预览打开', await waitFor('document.querySelector("dialog.media-viewer")?.open === true && document.querySelector(".media-image")?.complete === true && document.querySelector(".media-image")?.naturalWidth > 0', 3000));
    await sleep(150);
    const largeImage = await evaluate(`(() => {
      const img = document.querySelector('.media-image');
      const stage = document.querySelector('.media-stage');
      const ir = img.getBoundingClientRect();
      const sr = stage.getBoundingClientRect();
      return {
        fitLabel: document.querySelector('.media-scale')?.textContent || '',
        centerDx: Math.abs((ir.left + ir.width / 2) - (sr.left + sr.width / 2)),
        centerDy: Math.abs((ir.top + ir.height / 2) - (sr.top + sr.height / 2)),
        inside: ir.left >= sr.left - 1 && ir.right <= sr.right + 1 && ir.top >= sr.top - 1 && ir.bottom <= sr.bottom + 1,
      };
    })()`);
    check(
      '大图预览自适应居中',
      largeImage.centerDx <= 2 && largeImage.centerDy <= 2 && largeImage.inside && largeImage.fitLabel !== '100%',
      JSON.stringify(largeImage),
    );
    await evaluate('document.querySelector("[data-media=close]").click()');
    await waitFor('document.querySelector("dialog.media-viewer")?.open === false', 2000);

    await goto('/table-columns.md');
    const columns = await evaluate(`(() => {
      const cells = document.querySelectorAll('.markdown-body tbody td');
      const second = cells[1].getBoundingClientRect();
      const third = cells[2].getBoundingClientRect();
      const range = document.createRange();
      range.selectNodeContents(cells[1]);
      return { secondWidth: Math.round(second.width), secondLines: range.getClientRects().length, thirdWidth: Math.round(third.width) };
    })()`);
    check('表格短列正常平铺', columns.secondWidth >= 45 && columns.secondLines === 1 && columns.thirdWidth > columns.secondWidth, JSON.stringify(columns));

    console.log('== blockquote spacing ==');
    await goto('/quote.md');
    check('无代码文档不加载 highlight.js', (await evaluate(`!document.querySelector('script[src*="/_assets/highlight.js"]')`)) === true);
    check('无代码文档不加载 highlight.css', (await evaluate(`!document.querySelector('link[href*="/_assets/highlight.css"]')`)) === true);
    const blockquoteMetrics = await evaluate(`(() => {
      const quotes = [...document.querySelectorAll('.markdown-body blockquote')];
      return quotes.map((b) => {
        const box = b.getBoundingClientRect();
        const cs = getComputedStyle(b);
        const first = b.firstElementChild.getBoundingClientRect();
        const last = b.lastElementChild.getBoundingClientRect();
        const after = b.nextElementSibling ? b.nextElementSibling.getBoundingClientRect().top - box.bottom : null;
        const kids = [...b.children];
        const paraGap = kids.length > 1 && kids[0].tagName === 'P' && kids[1].tagName === 'P'
          ? kids[1].getBoundingClientRect().top - kids[0].getBoundingClientRect().bottom
          : null;
        return {
          top: Math.round(first.top - box.top),
          bottom: Math.round(box.bottom - last.bottom),
          padTop: Math.round(parseFloat(cs.paddingTop)),
          padBottom: Math.round(parseFloat(cs.paddingBottom)),
          after: after === null ? null : Math.round(after),
          paraGap: paraGap === null ? null : Math.round(paraGap),
        };
      });
    })()`);
    check('引用块夹具完整', blockquoteMetrics.length === 5, JSON.stringify(blockquoteMetrics));
    check(
      '引用块文字上下居中',
      blockquoteMetrics.every((m) => m.top === m.padTop && m.bottom === m.padBottom && m.padTop === m.padBottom),
      JSON.stringify(blockquoteMetrics),
    );
    check(
      '引用块与后续段落间距不变',
      blockquoteMetrics.filter((m) => m.after !== null).every((m) => m.after === 16),
      JSON.stringify(blockquoteMetrics),
    );
    check(
      '引用块内段间距保留',
      blockquoteMetrics.filter((m) => m.paraGap !== null).every((m) => m.paraGap === 16),
      JSON.stringify(blockquoteMetrics),
    );
    await goto('/page.md');

    console.log('== export ==');
    await goto('/export.md');
    check('导出按钮存在', (await evaluate('document.querySelectorAll(".export-action").length')) === 3);
    check('导出岛已水合', await waitFor('window.__miradorIslands?.mounted.includes("export")', 3000));
    const exportMenu = await evaluate(`(() => {
      const button = document.getElementById('export-html');
      button.click();
      const menu = document.getElementById('export-menu');
      const rect = menu.getBoundingClientRect();
      return {
        visible: !menu.hidden && rect.width > 0 && rect.height > 0,
        inViewport: rect.left >= 0 && rect.right <= innerWidth + 1 && rect.top >= 0 && rect.bottom <= innerHeight + 1,
        options: [...menu.querySelectorAll('[data-export-choice]')].map((item) => item.dataset.exportChoice),
        titles: [...menu.querySelectorAll('.export-choice-title')].map((item) => item.textContent),
        expanded: button.getAttribute('aria-expanded'),
        focused: document.activeElement?.id,
      };
    })()`);
    check(
      '导出 HTML 弹出选项菜单',
      exportMenu.visible && exportMenu.inViewport &&
        JSON.stringify(exportMenu.options) === JSON.stringify(['single', 'offline']) &&
        exportMenu.titles.join(',') === '单文件 HTML,离线包' && exportMenu.expanded === 'true',
      JSON.stringify(exportMenu),
    );
    check('导出菜单焦点在首个选项', exportMenu.focused === 'export-single', JSON.stringify(exportMenu));
    await evaluate(`document.getElementById('export-menu').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }))`);
    check('导出菜单方向键切到离线包', (await evaluate('document.activeElement?.id')) === 'export-offline');
    await evaluate(`document.getElementById('export-menu').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }))`);
    check('导出菜单方向键切回单文件', (await evaluate('document.activeElement?.id')) === 'export-single');
    await evaluate(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`);
    check(
      'Esc 关闭导出菜单并归还焦点',
      (await evaluate(`(() => {
        const menu = document.getElementById('export-menu');
        const button = document.getElementById('export-html');
        return menu.hidden && button.getAttribute('aria-expanded') === 'false' && document.activeElement === button;
      })()`)) === true,
    );
    await evaluate(`document.getElementById('export-html').click()`);
    await evaluate(`document.querySelector('.markdown-body').click()`);
    check('点击外部关闭导出菜单', (await evaluate('document.getElementById("export-menu").hidden')) === true);
    const printed = await evaluate(`(() => {
      let count = 0;
      const original = window.print;
      window.print = () => { count += 1; };
      document.getElementById('export-pdf').click();
      window.print = original;
      return count;
    })()`);
    check('导出 PDF 调用浏览器打印', printed === 1, String(printed));
    const exported = await evaluate(`(async () => {
      const originalCreate = URL.createObjectURL;
      const originalClick = HTMLAnchorElement.prototype.click;
      let blob = null;
      URL.createObjectURL = (value) => { blob = value; return originalCreate.call(URL, value); };
      HTMLAnchorElement.prototype.click = function () {};
      try {
        const png = document.getElementById('export-png');
        window.__exportDoneSeen = false;
        window.__exportDonePath = '';
        window.__exportDoneDisabled = false;
        window.__exportDoneStatus = '';
        const doneObserver = new MutationObserver(() => {
          if (png.classList.contains('is-done')) {
            window.__exportDoneSeen = true;
            window.__exportDonePath = png.querySelector('.icon')?.dataset.icon || '';
            window.__exportDoneDisabled = png.disabled;
            window.__exportDoneStatus = document.querySelector('.export-status')?.textContent || '';
          }
        });
        doneObserver.observe(png, { attributes: true, attributeFilter: ['class'] });
        png.click();
        await new Promise((resolve) => setTimeout(resolve, 40));
        const progressBar = document.querySelector('.export-progress');
        window.__exportProgressSeen = Boolean(progressBar && !progressBar.hidden && progressBar.getAttribute('role') === 'progressbar');
        const deadline = Date.now() + 15000;
        while (!blob && Date.now() < deadline) await new Promise((resolve) => setTimeout(resolve, 100));
      } finally {
        URL.createObjectURL = originalCreate;
        HTMLAnchorElement.prototype.click = originalClick;
      }
      if (!blob) return { ok: false, status: document.querySelector('.export-status')?.textContent };
      const bytes = new Uint8Array(await blob.arrayBuffer());
      const signature = [...bytes.slice(0, 8)].map((value) => value.toString(16).padStart(2, '0')).join('');
      const bitmap = await createImageBitmap(blob);
      const canvas = document.createElement('canvas');
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      const context = canvas.getContext('2d');
      context.drawImage(bitmap, 0, 0);
      const corner = [...context.getImageData(1, 1, 1, 1).data];
      return {
        ok: true,
        type: blob.type,
        signature,
        width: bitmap.width,
        height: bitmap.height,
        corner,
        progressSeen: window.__exportProgressSeen === true,
        progressGone: document.querySelector('.export-progress') === null,
        status: document.querySelector('.export-status')?.textContent,
      };
    })()`);
    check(
      '导出图片生成 PNG',
      exported.ok === true && exported.type === 'image/png' && exported.signature === '89504e470d0a1a0a',
      JSON.stringify(exported),
    );
    check(
      '导出图片浅色背景',
      Array.isArray(exported.corner) && exported.corner[0] === 255 && exported.corner[1] === 255 && exported.corner[2] === 255,
      JSON.stringify(exported.corner),
    );
    check('导出图片有尺寸', exported.width > 500 && exported.height > 500, JSON.stringify({ width: exported.width, height: exported.height }));
    check('导出显示进度条', exported.progressSeen === true, JSON.stringify(exported));
    check('导出完成后收起进度条', exported.progressGone === true, JSON.stringify(exported));
    check('导出 PNG 完成图标', await waitFor('window.__exportDoneSeen === true', 3000));
    check('导出 PNG 完成图标是勾', (await evaluate('window.__exportDonePath')) === 'check');
    check('导出完成期间禁用按钮', (await evaluate('window.__exportDoneDisabled')) === true);
    check('导出完成无状态文案', (await evaluate('window.__exportDoneStatus')) === '');
    await sleep(650);
    check('导出按钮图标恢复', (await evaluate('(() => { const png = document.getElementById("export-png"); return png?.disabled === false && png?.classList.contains("is-done") === false; })()')) === true);
    check('导出后仍无状态文案', (await evaluate('document.querySelector(".export-status")?.textContent || ""')) === '');
    const htmlExport = await evaluate(`(async () => {
      const originalClick = HTMLAnchorElement.prototype.click;
      const originalCreate = URL.createObjectURL;
      let captured = null;
      let blob = null;
      URL.createObjectURL = (value) => { blob = value; return originalCreate.call(URL, value); };
      HTMLAnchorElement.prototype.click = function () { captured = { download: this.download }; };
      document.getElementById('export-html').click();
      document.getElementById('export-single').click();
      const deadline = Date.now() + 5000;
      while ((!captured || !blob) && Date.now() < deadline) await new Promise((resolve) => setTimeout(resolve, 50));
      HTMLAnchorElement.prototype.click = originalClick;
      URL.createObjectURL = originalCreate;
      if (!captured || !blob) return { ok: false, status: document.querySelector('.export-status')?.textContent };
      const text = await blob.text();
      const css = (text.split('<style>')[1] || '').split('</style>')[0];
      return {
        ok: true,
        download: captured.download,
        doctype: text.startsWith('<!doctype html>'),
        body: text.includes('class="markdown-body"'),
        css: text.includes('.markdown-body'),
        cssShell: ['.topbar {', '.toc-island {', '.dir-row {', '.nav-panel {', '.source-chunk {', '.minimap {', '.export-progress {']
          .some((rule) => css.includes(rule)),
        cssThemeOnly: !css.includes('[data-theme="dark"]') && !css.includes('[data-style="classic"]'),
        cssVars: css.includes('--fg:'),
        cssHighlight: css.includes('.hljs'),
        theme: (text.match(/data-theme="([^"]+)"/) || [])[1],
        shell: /<[a-z]+[^>]*class="[^"]*\bisland-head\b/.test(text) || /<header[^>]*class="topbar"/.test(text),
        script: /<script/i.test(text),
        scriptCount: (text.match(/<script\\b/gi) || []).length,
        scriptSrc: /<script\\b[^>]*\\bsrc\\s*=/i.test(text),
        copyButton: text.includes('class="copy-btn"') && text.includes('class="copy-label"'),
        copyJs: text.includes('no-export-js') && text.includes('__miradorCopyTimer'),
        image: text.includes('data:image/'),
        code: text.includes('class="code-block"'),
        sourcepos: text.includes('data-sourcepos='),
        scrollable: text.includes('height: auto; overflow: visible'),
        fontFaces: css.includes('@font-face'),
        embeddedFonts: text.split('data:font/woff2;base64,').length - 1,
        remoteFont: css.includes('/_assets/'),
      };
    })()`);
    check('导出 HTML 下载文件', htmlExport.ok === true && String(htmlExport.download).endsWith('.html'), JSON.stringify(htmlExport));
    check('导出 HTML 是完整文档', htmlExport.doctype === true && htmlExport.body === true, JSON.stringify(htmlExport));
    check('导出 HTML 内嵌样式', htmlExport.css === true, JSON.stringify(htmlExport));
    check('导出 HTML 只内嵌用到的 Roboto 与 Roboto Mono', htmlExport.fontFaces === true && htmlExport.embeddedFonts === 2 && htmlExport.remoteFont === false, JSON.stringify(htmlExport));
    check('导出 HTML 剪掉外壳样式', htmlExport.cssShell === false, JSON.stringify(htmlExport));
    check('导出 HTML 只留当前主题色板', htmlExport.cssThemeOnly === true, JSON.stringify(htmlExport));
    check('导出 HTML 保留主题变量', htmlExport.cssVars === true, JSON.stringify(htmlExport));
    check('导出 HTML 保留代码高亮样式', htmlExport.cssHighlight === true, JSON.stringify(htmlExport));
    check('导出 HTML 只有正文', htmlExport.shell === false, JSON.stringify(htmlExport));
    check('导出 HTML 只含导出器脚本', htmlExport.scriptCount === 1 && htmlExport.scriptSrc === false && htmlExport.copyJs === true, JSON.stringify(htmlExport));
    check('导出 HTML 含复制按钮', htmlExport.copyButton === true, JSON.stringify(htmlExport));
    check('导出 HTML 内联图片', htmlExport.image === true, JSON.stringify(htmlExport));
    check('导出 HTML 保留代码块', htmlExport.code === true, JSON.stringify(htmlExport));
    check('导出 HTML 可直接滚动', htmlExport.scrollable === true, JSON.stringify(htmlExport));
    check('导出 HTML 跟随主题', htmlExport.theme === 'light', JSON.stringify(htmlExport));
    await sleep(650);
    const darkHtmlExport = await evaluate(`(async () => {
      const originalTheme = document.documentElement.dataset.theme;
      document.documentElement.dataset.theme = 'dark';
      const originalClick = HTMLAnchorElement.prototype.click;
      const originalCreate = URL.createObjectURL;
      let captured = null;
      let blob = null;
      URL.createObjectURL = (value) => { blob = value; return originalCreate.call(URL, value); };
      HTMLAnchorElement.prototype.click = function () { captured = { download: this.download }; };
      document.getElementById('export-html').click();
      document.getElementById('export-single').click();
      const deadline = Date.now() + 5000;
      while ((!captured || !blob) && Date.now() < deadline) await new Promise((resolve) => setTimeout(resolve, 50));
      HTMLAnchorElement.prototype.click = originalClick;
      URL.createObjectURL = originalCreate;
      if (originalTheme === undefined) delete document.documentElement.dataset.theme;
      else document.documentElement.dataset.theme = originalTheme;
      if (!captured || !blob) return { ok: false };
      const text = await blob.text();
      const css = (text.split('<style>')[1] || '').split('</style>')[0];
      return {
        ok: true,
        theme: (text.match(/data-theme="([^"]+)"/) || [])[1],
        cssDark: css.includes('[data-theme="dark"]'),
        cssLightOnly: !css.includes('html[data-theme="light"]'),
        cssClassicOnly: !css.includes('html[data-style="classic"]'),
        bodyDark: css.includes('--md-sys-color-surface: #121417') || css.includes('--md-sys-color-surface:#121417'),
        screenScoped: /@media screen\\s*\\{[\\s\\S]*?html\\[data-theme="dark"\\]/.test(css),
        printLight: css.includes('@media print') && css.includes('background: #ffffff !important') && css.includes('color-scheme: light'),
        embeddedFonts: text.split('data:font/woff2;base64,').length - 1,
        remoteFont: css.includes('/_assets/'),
      };
    })()`);
    check('深色导出 HTML 跟随主题', darkHtmlExport.ok === true && darkHtmlExport.theme === 'dark', JSON.stringify(darkHtmlExport));
    check('深色导出保留深色色板', darkHtmlExport.cssDark === true && darkHtmlExport.cssLightOnly === true, JSON.stringify(darkHtmlExport));
    check('深色导出色板只在屏幕生效且打印强制浅色', darkHtmlExport.screenScoped === true && darkHtmlExport.printLight === true, JSON.stringify(darkHtmlExport));
    check('深色导出不再保留旧风格预设', darkHtmlExport.cssClassicOnly === true, JSON.stringify(darkHtmlExport));
    check('深色导出不再保留浅色色板', darkHtmlExport.bodyDark === true, JSON.stringify(darkHtmlExport));
    check('深色导出同样按需内嵌字体', darkHtmlExport.embeddedFonts === 2 && darkHtmlExport.remoteFont === false, JSON.stringify(darkHtmlExport));
    await sleep(650);
    const offlineExport = await evaluate(`(async () => {
      const originalClick = HTMLAnchorElement.prototype.click;
      let captured = null;
      HTMLAnchorElement.prototype.click = function () { captured = { href: this.href, download: this.download }; };
      try {
        document.getElementById('export-html').click();
        document.getElementById('export-offline').click();
        const deadline = Date.now() + 15000;
        while (!captured && Date.now() < deadline) await new Promise((resolve) => setTimeout(resolve, 50));
      } finally {
        HTMLAnchorElement.prototype.click = originalClick;
      }
      if (!captured) return { ok: false };
      const response = await fetch(captured.href);
      const bytes = new Uint8Array((await response.arrayBuffer()).slice(0, 2));
      return {
        ok: true,
        download: captured.download,
        status: response.status,
        magic: bytes[0] === 0x50 && bytes[1] === 0x4b,
        toast: document.getElementById('mirador-toast')?.textContent || '',
      };
    })()`);
    check('导出离线包下载 zip', offlineExport.ok === true && offlineExport.status === 200 && offlineExport.magic === true, JSON.stringify(offlineExport));
    check('导出离线包文件名', String(offlineExport.download || '').endsWith('.zip'), JSON.stringify(offlineExport));
    await sleep(650);
    const downloadDone = await evaluate(`(() => {
      const link = [...document.querySelectorAll('.island-actions a.action')].find((a) => a.href.includes('?download=1'));
      link.addEventListener('click', (event) => event.preventDefault(), { once: true });
      link.click();
      const icon = link.querySelector('.icon')?.dataset.icon;
      const aria = link.getAttribute('aria-disabled');
      const pointerEvents = getComputedStyle(link).pointerEvents;
      let secondPrevented = null;
      const guard = (event) => { secondPrevented = event.defaultPrevented; link.removeEventListener('click', guard); };
      link.addEventListener('click', guard);
      link.click();
      return { icon, aria, pointerEvents, secondPrevented, done: link.classList.contains('is-done') };
    })()`);
    check('下载完成图标是勾', downloadDone.icon === 'check', JSON.stringify(downloadDone));
    check('下载完成期间禁用点击', downloadDone.done === true && downloadDone.aria === 'true' && downloadDone.pointerEvents === 'none' && downloadDone.secondPrevented === true, JSON.stringify(downloadDone));
    await sleep(650);
    check(
      '下载图标恢复',
      (await evaluate('(() => { const link = [...document.querySelectorAll(".island-actions a.action")].find((a) => a.href.includes("?download=1")); return link?.classList.contains("is-done") === false && link?.getAttribute("aria-disabled") === null && link?.querySelector(".icon")?.dataset.icon === "download"; })()')) === true,
    );

    await page.send('Emulation.setEmulatedMedia', { media: 'print' });
    await evaluate('document.documentElement.dataset.theme = "dark"');
    const printState = await evaluate(`(() => ({
      topbar: getComputedStyle(document.querySelector('.topbar')).display,
      head: getComputedStyle(document.querySelector('.topbar')).display,
      background: getComputedStyle(document.body).backgroundColor,
      color: getComputedStyle(document.body).color,
      maxWidth: getComputedStyle(document.querySelector('.markdown-body')).maxWidth,
    }))()`);
    await evaluate('delete document.documentElement.dataset.theme');
    await page.send('Emulation.setEmulatedMedia', { media: '' });
    check('打印隐藏顶栏与页头', printState.topbar === 'none' && printState.head === 'none', JSON.stringify(printState));
    check('打印强制浅色', printState.background === 'rgb(255, 255, 255)' && printState.color === 'rgb(27, 28, 30)', JSON.stringify(printState));
    check('打印正文不限宽', printState.maxWidth === 'none', JSON.stringify(printState));
    await goto('/wide-table.md');
    await page.send('Emulation.setEmulatedMedia', { media: 'print' });
    const printTable = await evaluate(`(() => {
      const wrap = document.querySelector('.markdown-body .table-scroll');
      const table = wrap?.querySelector('table');
      const body = document.querySelector('.markdown-body');
      if (!wrap || !table || !body) return null;
      const tr = table.getBoundingClientRect();
      const br = body.getBoundingClientRect();
      const cells = [...table.querySelectorAll('th, td')];
      const lastRight = Math.max(...cells.map((cell) => cell.getBoundingClientRect().right));
      return {
        display: getComputedStyle(table).display,
        overflow: getComputedStyle(wrap).overflowX,
        layout: getComputedStyle(table).tableLayout,
        insideBody: tr.width <= br.width + 1 && lastRight <= br.right + 1,
        noOverflow: document.documentElement.scrollWidth <= innerWidth + 1,
      };
    })()`);
    await page.send('Emulation.setEmulatedMedia', { media: '' });
    check(
      '打印宽表格不裁切',
      printTable !== null && printTable.display === 'table' && printTable.overflow === 'visible' && printTable.layout === 'fixed' && printTable.insideBody && printTable.noOverflow,
      JSON.stringify(printTable),
    );

    await goto('/export-bottom.md');
    const bottomExport = await evaluate(`(async () => {
      const originalCreate = URL.createObjectURL;
      const originalClick = HTMLAnchorElement.prototype.click;
      let blob = null;
      URL.createObjectURL = (value) => { blob = value; return originalCreate.call(URL, value); };
      HTMLAnchorElement.prototype.click = function () {};
      try {
        document.getElementById('export-png').click();
        const deadline = Date.now() + 15000;
        while (!blob && Date.now() < deadline) await new Promise((resolve) => setTimeout(resolve, 100));
      } finally {
        URL.createObjectURL = originalCreate;
        HTMLAnchorElement.prototype.click = originalClick;
      }
      if (!blob) return { ok: false };
      const bitmap = await createImageBitmap(blob);
      const canvas = document.createElement('canvas');
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      const context = canvas.getContext('2d');
      context.drawImage(bitmap, 0, 0);
      const start = Math.max(0, bitmap.height - 160);
      const data = context.getImageData(0, start, bitmap.width, bitmap.height - start).data;
      let red = 0;
      for (let i = 0; i < data.length; i += 4) {
        if (data[i] > 200 && data[i + 1] < 80 && data[i + 2] < 80) red += 1;
      }
      return { ok: true, width: bitmap.width, height: bitmap.height, red };
    })()`);
    check('导出图片底部不裁切', bottomExport.ok === true && bottomExport.red > 100, JSON.stringify(bottomExport));

    console.log('== export image inline ==');
    await goto('/image-export.md');
    const imageHtml = await evaluate(`(async () => {
      const originalClick = HTMLAnchorElement.prototype.click;
      const originalCreate = URL.createObjectURL;
      let captured = null;
      let blob = null;
      URL.createObjectURL = (value) => { blob = value; return originalCreate.call(URL, value); };
      HTMLAnchorElement.prototype.click = function () { captured = { download: this.download }; };
      document.getElementById('export-html').click();
      document.getElementById('export-single').click();
      const deadline = Date.now() + 10000;
      while ((!captured || !blob) && Date.now() < deadline) await new Promise((resolve) => setTimeout(resolve, 50));
      HTMLAnchorElement.prototype.click = originalClick;
      URL.createObjectURL = originalCreate;
      if (!captured || !blob) return { ok: false };
      const text = await blob.text();
      const doc = new DOMParser().parseFromString(text, 'text/html');
      const article = doc.querySelector('.markdown-body');
      if (!article) return { ok: false, noArticle: true };
      const imgs = Array.from(article.querySelectorAll('img'));
      const byAlt = Object.fromEntries(imgs.map((img) => [img.getAttribute('alt') || '', img]));
      const srcOf = (alt) => byAlt[alt]?.getAttribute('src') || '';
      const pureDataUri = (src) => src.startsWith('data:') && !src.includes('http://') && !src.includes('https://');
      async function matchesOriginal(src, path) {
        if (!src.startsWith('data:') || !src.includes(';base64,')) return false;
        const comma = src.indexOf(',');
        const binary = atob(src.slice(comma + 1));
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
        const expected = new Uint8Array(await (await fetch(path)).arrayBuffer());
        if (bytes.length !== expected.length) return false;
        for (let i = 0; i < bytes.length; i += 1) if (bytes[i] !== expected[i]) return false;
        return true;
      }
      const pngSrc = srcOf('PNG 原图');
      const gifSrc = srcOf('GIF 动画');
      const svgSrc = srcOf('SVG 矢量');
      const jpegSrc = srcOf('JPEG 照片');
      const svgText = svgSrc.startsWith('data:image/svg+xml;base64,')
        ? atob(svgSrc.slice('data:image/svg+xml;base64,'.length))
        : '';
      const gifHeader = gifSrc.startsWith('data:image/gif;base64,')
        ? atob(gifSrc.slice('data:image/gif;base64,'.length, 'data:image/gif;base64,'.length + 16))
        : '';
      const srcset = byAlt['srcset img']?.getAttribute('srcset') || '';
      const sourceSrcset = article.querySelector('picture source')?.getAttribute('srcset') || '';
      const dataUriImg = byAlt['data URI']?.getAttribute('src') || '';
      const rawPic = srcOf('裸 HTML img');
      const pictureImg = srcOf('picture img');
      return {
        ok: true,
        pngMime: pngSrc.startsWith('data:image/png;base64,'),
        gifMime: gifSrc.startsWith('data:image/gif;base64,'),
        svgMime: svgSrc.startsWith('data:image/svg+xml;base64,'),
        jpegMime: jpegSrc.startsWith('data:image/jpeg;base64,'),
        pngBytes: await matchesOriginal(pngSrc, '/pic.png'),
        gifBytes: await matchesOriginal(gifSrc, '/anim.gif'),
        svgBytes: await matchesOriginal(svgSrc, '/vector.svg'),
        jpegBytes: await matchesOriginal(jpegSrc, '/photo.jpg'),
        gifHeader,
        svgHasTag: svgText.includes('<svg'),
        rawPicData: rawPic.startsWith('data:image/png;base64,'),
        pictureImgData: pictureImg.startsWith('data:image/png;base64,'),
        srcsetData: srcset.includes('data:image/png;base64,') && srcset.includes('data:image/svg+xml;base64,'),
        srcsetDescriptors: srcset.includes(' 1x') && srcset.includes(' 2x'),
        sourceSrcsetData: sourceSrcset.includes('data:image/svg+xml;base64,') && sourceSrcset.includes('data:image/png;base64,'),
        dataUriUnchanged: dataUriImg === 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
        allImagesLocal: imgs.every((img) => pureDataUri(img.getAttribute('src') || '')),
      };
    })()`);
    check('图片导出完成', imageHtml.ok === true, JSON.stringify(imageHtml));
    check('PNG 原字节内嵌', imageHtml.pngMime && imageHtml.pngBytes, JSON.stringify(imageHtml));
    check('GIF 保留动画字节与 MIME', imageHtml.gifMime && imageHtml.gifBytes && imageHtml.gifHeader.includes('GIF8'), JSON.stringify(imageHtml));
    check('SVG 保留矢量文本', imageHtml.svgMime && imageHtml.svgBytes && imageHtml.svgHasTag, JSON.stringify(imageHtml));
    check('JPEG 保留原 MIME 与字节', imageHtml.jpegMime && imageHtml.jpegBytes, JSON.stringify(imageHtml));
    check('裸 HTML img 与 picture 内嵌', imageHtml.rawPicData && imageHtml.pictureImgData, JSON.stringify(imageHtml));
    check('srcset 与 source 候选内嵌并保留描述符', imageHtml.srcsetData && imageHtml.srcsetDescriptors && imageHtml.sourceSrcsetData, JSON.stringify(imageHtml));
    check('data URI 图片原样保留', imageHtml.dataUriUnchanged === true, JSON.stringify(imageHtml));
    check('导出图片不指向原服务器', imageHtml.allImagesLocal === true, JSON.stringify(imageHtml));

    await goto('/image-fallback.md');
    const fallbackHtml = await evaluate(`(async () => {
      const originalFetch = window.fetch;
      const originalClick = HTMLAnchorElement.prototype.click;
      const originalCreate = URL.createObjectURL;
      window.fetch = async (url, init) => {
        if (String(url).endsWith('/huge.svg')) {
          return { ok: true, blob: async () => ({ type: 'image/svg+xml', size: 51 * 1024 * 1024 }) };
        }
        return originalFetch.call(window, url, init);
      };
      let captured = null;
      let blob = null;
      URL.createObjectURL = (value) => { blob = value; return originalCreate.call(URL, value); };
      HTMLAnchorElement.prototype.click = function () { captured = { download: this.download }; };
      try {
        document.getElementById('export-html').click();
      document.getElementById('export-single').click();
        const deadline = Date.now() + 10000;
        while ((!captured || !blob) && Date.now() < deadline) await new Promise((resolve) => setTimeout(resolve, 50));
      } finally {
        window.fetch = originalFetch;
        HTMLAnchorElement.prototype.click = originalClick;
        URL.createObjectURL = originalCreate;
      }
      if (!captured || !blob) return { ok: false };
      const text = await blob.text();
      const doc = new DOMParser().parseFromString(text, 'text/html');
      const article = doc.querySelector('.markdown-body');
      const imgs = Array.from(article?.querySelectorAll('img') || []);
      const missing = imgs.find((img) => (img.getAttribute('alt') || '') === '缺失图片');
      const external = imgs.find((img) => (img.getAttribute('alt') || '') === '外链图片');
      const huge = doc.getElementById('oversized-image');
      const after = imgs.find((img) => (img.getAttribute('alt') || '') === '后续图片');
      return {
        ok: true,
        missingAbsolute: (missing?.getAttribute('src') || '').startsWith('http://127.0.0.1:') && (missing?.getAttribute('src') || '').endsWith('/missing.png'),
        externalAbsolute: (external?.getAttribute('src') || '') === 'https://example.invalid/offline.png',
        hugeAbsolute: (huge?.getAttribute('src') || '').endsWith('/huge.svg') && (huge?.getAttribute('src') || '').startsWith('http://'),
        afterEmbedded: (after?.getAttribute('src') || '').startsWith('data:image/png;base64,'),
      };
    })()`);
    check('导出图片失败回退完成', fallbackHtml.ok === true, JSON.stringify(fallbackHtml));
    check('缺失图片保留绝对 URL', fallbackHtml.missingAbsolute === true, JSON.stringify(fallbackHtml));
    check('外链图片失败保留绝对 URL', fallbackHtml.externalAbsolute === true, JSON.stringify(fallbackHtml));
    check('超预算图片保留绝对 URL', fallbackHtml.hugeAbsolute === true, JSON.stringify(fallbackHtml));
    check('超预算后后续图片仍内嵌', fallbackHtml.afterEmbedded === true, JSON.stringify(fallbackHtml));

    console.log('== export raw behavior ==');
    await goto('/raw-behavior.md');
    const rawPreview = await evaluate(`({
      rawScript: window.__miradorRawScript,
      copyButtons: document.querySelectorAll('.markdown-body .copy-btn').length,
    })`);
    check('预览裸 HTML 脚本不执行', rawPreview.rawScript === undefined, JSON.stringify(rawPreview));
    const rawExport = await evaluate(`(async () => {
      const originalClick = HTMLAnchorElement.prototype.click;
      const originalCreate = URL.createObjectURL;
      let captured = null;
      let blob = null;
      URL.createObjectURL = (value) => { blob = value; return originalCreate.call(URL, value); };
      HTMLAnchorElement.prototype.click = function () { captured = { download: this.download }; };
      document.getElementById('export-html').click();
      document.getElementById('export-single').click();
      const deadline = Date.now() + 10000;
      while ((!captured || !blob) && Date.now() < deadline) await new Promise((resolve) => setTimeout(resolve, 50));
      HTMLAnchorElement.prototype.click = originalClick;
      URL.createObjectURL = originalCreate;
      if (!captured || !blob) return { ok: false };
      return { ok: true, text: await blob.text() };
    })()`);
    check('原始行为导出完成', rawExport.ok === true, JSON.stringify({ ok: rawExport.ok }));
    const rawExportPath = join(tmp, 'raw-export.html');
    await writeFile(rawExportPath, rawExport.text);
    const openExported = async (disableScripts) => {
      const { targetId: newTargetId } = await browser.send('Target.createTarget', { url: 'about:blank' });
      const { sessionId: newSessionId } = await browser.send('Target.attachToTarget', { targetId: newTargetId, flatten: true });
      const send = (method, params = {}) => browser.send(method, params, newSessionId);
      await send('Page.enable');
      await send('Runtime.enable');
      if (disableScripts) await send('Emulation.setScriptExecutionDisabled', { value: true });
      await send('Page.navigate', { url: `file://${rawExportPath}` });
      const evalIn = async (expression) => {
        const result = await send('Runtime.evaluate', {
          expression,
          returnByValue: true,
          awaitPromise: true,
          userGesture: true,
        });
        if (result.exceptionDetails) {
          throw new Error(result.exceptionDetails.exception?.description || 'eval failed');
        }
        return result.result.value;
      };
      const deadline = Date.now() + 8000;
      while (Date.now() < deadline) {
        if ((await evalIn('document.readyState')) === 'complete') break;
        await sleep(50);
      }
      await sleep(200);
      return { send, evalIn, close: () => browser.send('Target.closeTarget', { targetId: newTargetId }) };
    };
    const rawPage = await openExported(false);
    const rawCheck = await rawPage.evalIn(`(async () => {
      const clickable = document.getElementById('raw-onclick');
      const clickHref = document.getElementById('raw-js-link')?.getAttribute('href');
      if (clickable) clickable.click();
      const buttons = Array.from(document.querySelectorAll('.markdown-body .copy-btn'));
      const codeBlocks = Array.from(document.querySelectorAll('.markdown-body pre > code'));
      const firstCode = codeBlocks[0]?.textContent || '';
      const secondCode = codeBlocks[1]?.textContent || '';
      const scriptTags = Array.from(document.querySelectorAll('script'));
      const result = {
        rawScript: window.__miradorRawScript,
        clicked: clickable?.dataset.clicked || '',
        frame: Boolean(document.getElementById('raw-frame')),
        form: Boolean(document.getElementById('raw-form')),
        jsHref: clickHref,
        hasNoJsClass: document.documentElement.classList.contains('no-export-js'),
        scriptCount: scriptTags.length,
        externalScript: scriptTags.some((script) => script.hasAttribute('src')),
        copyCount: buttons.length,
        initialLabel: buttons[0]?.querySelector('.copy-label')?.textContent || '',
      };
      if (!buttons[0]) return result;
      Object.defineProperty(window, 'isSecureContext', { value: true, configurable: true });
      Object.defineProperty(navigator, 'clipboard', {
        value: { writeText: async (text) => { window.__copiedClipboard = text; } },
        configurable: true,
      });
      buttons[0].click();
      await new Promise((resolve) => setTimeout(resolve, 60));
      result.clipboardCopied = window.__copiedClipboard === firstCode && firstCode.length > 0;
      result.doneLabel = buttons[0].querySelector('.copy-label')?.textContent || '';
      await new Promise((resolve) => setTimeout(resolve, 1300));
      result.restoredLabel = buttons[0].querySelector('.copy-label')?.textContent || '';
      if (!buttons[1]) return result;
      Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true });
      let fallbackText = '';
      const originalExec = document.execCommand;
      document.execCommand = function (command) {
        const area = document.activeElement;
        fallbackText = area && area.value ? area.value : '';
        return command === 'copy';
      };
      buttons[1].click();
      await new Promise((resolve) => setTimeout(resolve, 60));
      result.fallbackCopied = fallbackText === secondCode && secondCode.length > 0;
      result.fallbackLabel = buttons[1].querySelector('.copy-label')?.textContent || '';
      await new Promise((resolve) => setTimeout(resolve, 1300));
      document.execCommand = function () { return false; };
      buttons[1].click();
      await new Promise((resolve) => setTimeout(resolve, 60));
      result.failLabel = buttons[1].querySelector('.copy-label')?.textContent || '';
      document.execCommand = originalExec;
      return result;
    })()`);
    check('原始 HTML 脚本执行', rawCheck.rawScript === 'raw-ok', JSON.stringify(rawCheck));
    check('原始事件属性保留并生效', rawCheck.clicked === 'yes', JSON.stringify(rawCheck));
    check('原始 iframe/form/javascript 链接保留', rawCheck.frame && rawCheck.form && rawCheck.jsHref === 'javascript:void(0)', JSON.stringify(rawCheck));
    check('导出 HTML 只额外注入导出器脚本', rawCheck.scriptCount === 2 && rawCheck.externalScript === false && rawCheck.hasNoJsClass === false, JSON.stringify(rawCheck));
    check('导出 HTML 重建代码复制按钮', rawCheck.copyCount === 2 && rawCheck.initialLabel === '复制', JSON.stringify(rawCheck));
    check('导出 HTML 剪贴板复制代码', rawCheck.clipboardCopied === true && rawCheck.doneLabel === '已复制', JSON.stringify(rawCheck));
    check('导出 HTML 复制状态恢复', rawCheck.restoredLabel === '复制', JSON.stringify(rawCheck));
    check('导出 HTML execCommand 回退复制', rawCheck.fallbackCopied === true && rawCheck.fallbackLabel === '已复制', JSON.stringify(rawCheck));
    check('导出 HTML 复制失败反馈', rawCheck.failLabel === '复制失败', JSON.stringify(rawCheck));
    await rawPage.send('Emulation.setEmulatedMedia', { media: 'print' });
    const rawPrint = await rawPage.evalIn(`({
      codeBar: getComputedStyle(document.querySelector('.code-bar')).display,
      copyButton: getComputedStyle(document.querySelector('.copy-btn')).display,
    })`);
    check('导出 HTML 打印隐藏代码栏', rawPrint.codeBar === 'none' && rawPrint.copyButton === 'none', JSON.stringify(rawPrint));
    await rawPage.close();
    const noJsPage = await openExported(true);
    const noJsCheck = await noJsPage.evalIn(`(() => {
      const button = document.querySelector('.markdown-body .copy-btn');
      return {
        bodyReadable: (document.querySelector('.markdown-body')?.textContent || '').includes('Python 代码'),
        noJsClass: document.documentElement.classList.contains('no-export-js'),
        rawScript: typeof window.__miradorRawScript,
        copyDisplay: button ? getComputedStyle(button).display : '',
        rawDom: Boolean(document.getElementById('raw-onclick')),
      };
    })()`);
    check('导出 HTML 无 JS 正文可读且复制按钮隐藏', noJsCheck.bodyReadable && noJsCheck.noJsClass && noJsCheck.copyDisplay === 'none' && noJsCheck.rawScript === 'undefined' && noJsCheck.rawDom, JSON.stringify(noJsCheck));
    await noJsPage.close();

    console.log('== export linked docs ==');
    await goto('/doc.md');
    const linkedExport = await evaluate(`(async () => {
      const originalClick = HTMLAnchorElement.prototype.click;
      const originalCreate = URL.createObjectURL;
      let captured = null;
      let blob = null;
      URL.createObjectURL = (value) => { blob = value; return originalCreate.call(URL, value); };
      HTMLAnchorElement.prototype.click = function () { captured = { download: this.download }; };
      document.getElementById('export-html').click();
      document.getElementById('export-single').click();
      const deadline = Date.now() + 15000;
      while ((!captured || !blob) && Date.now() < deadline) await new Promise((resolve) => setTimeout(resolve, 50));
      HTMLAnchorElement.prototype.click = originalClick;
      URL.createObjectURL = originalCreate;
      if (!captured || !blob) return { ok: false };
      return { ok: true, text: await blob.text() };
    })()`);
    check('链接内嵌导出完成', linkedExport.ok === true, JSON.stringify({ ok: linkedExport.ok }));
    const linkedExportPath = join(tmp, 'linked-export.html');
    await writeFile(linkedExportPath, linkedExport.text);
    const openLinkedTarget = async (disableScripts) => {
      const { targetId: newTargetId } = await browser.send('Target.createTarget', { url: 'about:blank' });
      const { sessionId: newSessionId } = await browser.send('Target.attachToTarget', { targetId: newTargetId, flatten: true });
      const send = (method, params = {}) => browser.send(method, params, newSessionId);
      await send('Page.enable');
      await send('Runtime.enable');
      if (disableScripts) await send('Emulation.setScriptExecutionDisabled', { value: true });
      await send('Page.navigate', { url: `file://${linkedExportPath}` });
      const evalIn = async (expression) => {
        const result = await send('Runtime.evaluate', {
          expression,
          returnByValue: true,
          awaitPromise: true,
          userGesture: true,
        });
        if (result.exceptionDetails) {
          throw new Error(result.exceptionDetails.exception?.description || 'eval failed');
        }
        return result.result.value;
      };
      const deadline = Date.now() + 8000;
      while (Date.now() < deadline) {
        if ((await evalIn('document.readyState')) === 'complete') break;
        await sleep(50);
      }
      await sleep(250);
      return { send, evalIn, close: () => browser.send('Target.closeTarget', { targetId: newTargetId }) };
    };
    const linkedPage = await openLinkedTarget(false);
    const linkedCheck = await linkedPage.evalIn(`(async () => {
      const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
      const linkByText = (text) => [...document.querySelectorAll('.markdown-body a')].find((a) => a.textContent.trim() === text);
      const rootLinks = Object.fromEntries([...document.querySelectorAll('.markdown-body a')].map((a) => [a.textContent.trim(), a.getAttribute('href') || '']));
      const rootState = {
        heading: document.querySelector('.markdown-body h1')?.textContent || '',
        links: rootLinks,
        sameAnchorHref: rootLinks['A 文档'] === rootLinks['A 根相对'],
        codeCopyCount: document.querySelectorAll('.markdown-body .copy-btn').length,
      };
      linkByText('A 文档').click();
      await wait(250);
      const aState = {
        hash: location.hash,
        heading: document.querySelector('.markdown-body h1')?.textContent || '',
        links: Object.fromEntries([...document.querySelectorAll('.markdown-body a')].map((a) => [a.textContent.trim(), a.getAttribute('href') || ''])),
        imageLocal: (document.querySelector('.markdown-body img')?.getAttribute('src') || '').startsWith('data:image/png;base64,'),
        highlighted: Boolean(document.querySelector('.markdown-body pre > code')?.classList.contains('hljs')),
        copyCount: document.querySelectorAll('.markdown-body .copy-btn').length,
        shell: Boolean(document.querySelector('.topbar, .island-head, .toc-island')),
      };
      history.back();
      await wait(250);
      const backToRoot = {
        heading: document.querySelector('.markdown-body h1')?.textContent || '',
        hash: location.hash,
      };
      history.forward();
      await wait(250);
      const forwardToA = {
        heading: document.querySelector('.markdown-body h1')?.textContent || '',
        hash: location.hash,
      };
      linkByText('根锚点').click();
      await wait(250);
      const backRootState = {
        hash: location.hash,
        heading: document.querySelector('.markdown-body h1')?.textContent || '',
        rootSection: Boolean(document.getElementById('root-section')),
      };
      linkByText('B HTML').click();
      await wait(300);
      const b = document.getElementById('html-to-a');
      const bState = {
        hash: location.hash,
        heading: document.querySelector('h1')?.textContent || '',
        bodyBg: getComputedStyle(document.body).backgroundColor,
        localColor: getComputedStyle(document.querySelector('.local-rule')).color,
        importedPad: getComputedStyle(document.querySelector('.imported')).paddingLeft,
        heroBg: getComputedStyle(document.querySelector('.hero')).backgroundImage,
        pageScript: window.__htmlPageScript,
        domReady: window.__htmlPageDomReady,
        loadReady: window.__htmlPageLoad,
        imgSrc: document.getElementById('html-img')?.getAttribute('src') || '',
        imgSrcset: document.getElementById('html-img')?.getAttribute('srcset') || '',
        sourceSrcset: document.querySelector('picture source')?.getAttribute('srcset') || '',
        pictureSrc: document.getElementById('html-picture')?.getAttribute('src') || '',
        audioSrc: document.getElementById('html-audio')?.getAttribute('src') || '',
        videoSrc: document.getElementById('html-video')?.getAttribute('src') || '',
        frame: Boolean(document.getElementById('html-frame')),
        codeBarCount: document.querySelectorAll('.code-bar').length,
        copyCount: document.querySelectorAll('.copy-btn').length,
        markdownBodies: document.querySelectorAll('.markdown-body').length,
        links: {
          toA: document.getElementById('html-to-a')?.getAttribute('href') || '',
          toRoot: document.getElementById('html-to-root')?.getAttribute('href') || '',
          toAnchor: document.getElementById('html-to-anchor')?.getAttribute('href') || '',
          external: document.getElementById('html-external')?.getAttribute('href') || '',
        },
      };
      document.getElementById('html-to-a').click();
      await wait(300);
      const backMarkdown = {
        hash: location.hash,
        heading: document.querySelector('.markdown-body h1')?.textContent || '',
        copyCount: document.querySelectorAll('.markdown-body .copy-btn').length,
        bodyBg: getComputedStyle(document.body).backgroundColor,
        hasHtmlHeading: Boolean(document.getElementById('html-section')),
      };
      location.hash = rootLinks['C HTML'];
      await wait(300);
      const cState = {
        heading: document.querySelector('h1')?.textContent || '',
        headScript: window.__cHtmlScript,
        bodyScript: window.__cBodyScript,
      };
      return { rootState, aState, backToRoot, forwardToA, backRootState, bState, backMarkdown, cState, bLinkExists: Boolean(b) };
    })()`);
    check('根文档链接在文件内跳转', linkedCheck.rootState.heading === '根文档'
      && linkedCheck.rootState.links['A 文档'].startsWith('#p')
      && linkedCheck.rootState.sameAnchorHref === true
      && linkedCheck.rootState.links['B HTML'].startsWith('#p'), JSON.stringify(linkedCheck.rootState));
    check('非文档缺失外链保持绝对 URL', linkedCheck.rootState.links['缺失文档'].endsWith('/missing.md')
      && linkedCheck.rootState.links['外链'] === 'https://example.com/'
      && linkedCheck.rootState.links['非文档图片'].endsWith('/img/pixel.png'), JSON.stringify(linkedCheck.rootState));
    check('内嵌 Markdown 保留正文样式与锚点', linkedCheck.aState.heading === 'A 文档'
      && linkedCheck.aState.hash.startsWith('#p')
      && !linkedCheck.aState.hash.includes('/') && !linkedCheck.aState.hash.includes('a.md')
      && linkedCheck.aState.shell === false
      && linkedCheck.aState.links['根文档'] === '#p1'
      && linkedCheck.aState.links['B HTML'].startsWith('#p'), JSON.stringify(linkedCheck.aState));
    check('内嵌 Markdown 图片与高亮复制', linkedCheck.aState.imageLocal === true
      && linkedCheck.aState.highlighted === true && linkedCheck.aState.copyCount === 1, JSON.stringify(linkedCheck.aState));
    check('内嵌文档浏览器后退前进', linkedCheck.backToRoot.heading === '根文档'
      && linkedCheck.backToRoot.hash === ''
      && linkedCheck.forwardToA.heading === 'A 文档'
      && linkedCheck.forwardToA.hash.startsWith('#p'), JSON.stringify({ backToRoot: linkedCheck.backToRoot, forwardToA: linkedCheck.forwardToA }));
    check('跨页锚点跳转与返回根文档', linkedCheck.backRootState.heading === '根文档'
      && linkedCheck.backRootState.rootSection === true
      && linkedCheck.backRootState.hash.endsWith('-root-section'), JSON.stringify(linkedCheck.backRootState));
    check('内嵌 HTML 完整文档与脚本执行', linkedCheck.bState.heading === '内嵌 HTML 页'
      && linkedCheck.bState.bodyBg === 'rgb(244, 247, 251)'
      && linkedCheck.bState.localColor === 'rgb(12, 88, 144)'
      && linkedCheck.bState.importedPad === '70px'
      && linkedCheck.bState.heroBg.includes('data:image/svg+xml')
      && linkedCheck.bState.pageScript === 'html-script-ok'
      && linkedCheck.bState.domReady === 'ready'
      && linkedCheck.bState.loadReady === 'load'
      && linkedCheck.bState.frame === true, JSON.stringify(linkedCheck.bState));
    check('内嵌 HTML 子资源离线内嵌', linkedCheck.bState.imgSrc.startsWith('data:image/png;base64,')
      && linkedCheck.bState.imgSrcset.includes('data:image/png;base64,')
      && linkedCheck.bState.imgSrcset.includes('data:image/svg+xml;base64,')
      && linkedCheck.bState.sourceSrcset.includes('data:image/svg+xml;base64,')
      && linkedCheck.bState.pictureSrc.startsWith('data:image/png;base64,'), JSON.stringify(linkedCheck.bState));
    check('内嵌 HTML 音视频不内嵌且无复制 UI', linkedCheck.bState.audioSrc.endsWith('/media/tone.wav')
      && linkedCheck.bState.audioSrc.startsWith('http://')
      && linkedCheck.bState.videoSrc.endsWith('/media/clip.mp4')
      && linkedCheck.bState.videoSrc.startsWith('http://')
      && linkedCheck.bState.codeBarCount === 0
      && linkedCheck.bState.copyCount === 0
      && linkedCheck.bState.markdownBodies === 0, JSON.stringify(linkedCheck.bState));
    check('内嵌 HTML 链接改写为内部 hash', linkedCheck.bState.links['toA'].startsWith('#p')
      && linkedCheck.bState.links['toA'].endsWith('-section-a')
      && linkedCheck.bState.links['toRoot'] === '#p1'
      && linkedCheck.bState.links['toAnchor'].endsWith('-html-section')
      && linkedCheck.bState.links['external'] === 'https://example.com/', JSON.stringify(linkedCheck.bState.links));
    check('从 HTML 页切回 Markdown 恢复样式与复制', linkedCheck.backMarkdown.heading === 'A 文档'
      && linkedCheck.backMarkdown.copyCount === 1
      && linkedCheck.backMarkdown.bodyBg === 'rgb(248, 249, 251)'
      && linkedCheck.backMarkdown.hasHtmlHeading === false, JSON.stringify(linkedCheck.backMarkdown));
    check('内嵌 HTML 的 head 与 body 脚本都执行', linkedCheck.cState.heading === 'C 内嵌页'
      && linkedCheck.cState.headScript === 'c-ok'
      && linkedCheck.cState.bodyScript === 'c-body-ok', JSON.stringify(linkedCheck.cState));
    await linkedPage.close();
    const linkedNoJs = await openLinkedTarget(true);
    const linkedNoJsState = await linkedNoJs.evalIn(`({
      rootReadable: (document.querySelector('.markdown-body')?.textContent || '').includes('根文档'),
      noJsClass: document.documentElement.classList.contains('no-export-js'),
    })`);
    check('链接内嵌导出无 JS 根正文可读', linkedNoJsState.rootReadable && linkedNoJsState.noJsClass, JSON.stringify(linkedNoJsState));
    await linkedNoJs.close();

    await goto('/export-dir.md');
    const dirExport = await evaluate(`(async () => {
      const originalClick = HTMLAnchorElement.prototype.click;
      const originalCreate = URL.createObjectURL;
      let captured = null;
      let blob = null;
      URL.createObjectURL = (value) => { blob = value; return originalCreate.call(URL, value); };
      HTMLAnchorElement.prototype.click = function () { captured = { download: this.download }; };
      document.getElementById('export-html').click();
      document.getElementById('export-single').click();
      const deadline = Date.now() + 10000;
      while ((!captured || !blob) && Date.now() < deadline) await new Promise((resolve) => setTimeout(resolve, 50));
      HTMLAnchorElement.prototype.click = originalClick;
      URL.createObjectURL = originalCreate;
      if (!captured || !blob) return { ok: false };
      const text = await blob.text();
      const prefix = 'var __MIRADOR_PAGES_LIST = ';
      const start = text.indexOf(prefix) + prefix.length;
      const end = text.indexOf(';\\n(function () {', start);
      if (start < prefix.length || end < 0) return { ok: false, reason: 'runtime pages missing' };
      const pages = JSON.parse(text.slice(start, end));
      const dirPage = pages.find((page) => page.id > 1 && page.html.includes('<h1>sub/</h1>'));
      const rootHtml = pages.find((page) => page.id === 1)?.html || '';
      const dirLinks = dirPage ? [...dirPage.html.matchAll(/href="([^"]+)"/g)].map((match) => match[1]).filter((href) => href.startsWith('#')) : [];
      return { ok: true, pageCount: pages.length, hasDir: Boolean(dirPage), dirLinks, rootHasDirLink: /href="#p\\d+"/.test(text) };
    })()`);
    check('导出目录链接内嵌为目录页', dirExport.ok === true && dirExport.hasDir === true && dirExport.dirLinks.length > 0 && dirExport.rootHasDirLink === true, JSON.stringify(dirExport));

    await goto('/italic-export.md');
    const italicExport = await evaluate(`(async () => {
      const originalClick = HTMLAnchorElement.prototype.click;
      const originalCreate = URL.createObjectURL;
      let captured = null;
      let blob = null;
      URL.createObjectURL = (value) => { blob = value; return originalCreate.call(URL, value); };
      HTMLAnchorElement.prototype.click = function () { captured = { download: this.download }; };
      document.getElementById('export-html').click();
      document.getElementById('export-single').click();
      const deadline = Date.now() + 8000;
      while ((!captured || !blob) && Date.now() < deadline) await new Promise((resolve) => setTimeout(resolve, 50));
      HTMLAnchorElement.prototype.click = originalClick;
      URL.createObjectURL = originalCreate;
      if (!captured || !blob) return { ok: false };
      const text = await blob.text();
      return {
        ok: true,
        italicFaces: text.includes('font-style: italic') ? 1 : 0,
        fonts: text.split('data:font/woff2;base64,').length - 1,
      };
    })()`);
    check('含斜体与代码的文档内嵌三套字体', italicExport.ok === true && italicExport.italicFaces === 1 && italicExport.fonts === 3, JSON.stringify(italicExport));

    console.log('== export linked limits ==');
    await goto('/many.md');
    const manyExport = await evaluate(`(async () => {
      const originalClick = HTMLAnchorElement.prototype.click;
      const originalCreate = URL.createObjectURL;
      let captured = null;
      let blob = null;
      URL.createObjectURL = (value) => { blob = value; return originalCreate.call(URL, value); };
      HTMLAnchorElement.prototype.click = function () { captured = { download: this.download }; };
      document.getElementById('export-html').click();
      document.getElementById('export-single').click();
      const deadline = Date.now() + 15000;
      while ((!captured || !blob) && Date.now() < deadline) await new Promise((resolve) => setTimeout(resolve, 50));
      HTMLAnchorElement.prototype.click = originalClick;
      URL.createObjectURL = originalCreate;
      const toast = document.getElementById('mirador-toast')?.textContent || '';
      if (!captured || !blob) return { ok: false };
      const text = await blob.text();
      const doc = new DOMParser().parseFromString(text, 'text/html');
      const first = [...doc.querySelectorAll('a')].find((a) => a.textContent.trim() === 'm000');
      const last = [...doc.querySelectorAll('a')].find((a) => a.textContent.trim() === 'm200');
      const data = text.includes('__MIRADOR_PAGES_LIST');
      return {
        ok: true,
        toast,
        data,
        firstHash: first?.getAttribute('href') || '',
        lastAbsolute: (last?.getAttribute('href') || '').endsWith('/many-200.md') && (last?.getAttribute('href') || '').startsWith('http://'),
        firstEmbedded: (doc.body.textContent || '').includes('Many 0'),
      };
    })()`);
    check('超过 200 篇链接文档降级绝对 URL', manyExport.ok === true && manyExport.firstHash.startsWith('#p')
      && manyExport.lastAbsolute === true, JSON.stringify(manyExport));
    check('超篇数给出离线包提示', manyExport.toast.includes('建议改用导出离线包'), JSON.stringify(manyExport));

    await goto('/deep.md');
    const deepExport = await evaluate(`(async () => {
      const originalClick = HTMLAnchorElement.prototype.click;
      const originalCreate = URL.createObjectURL;
      let captured = null;
      let blob = null;
      URL.createObjectURL = (value) => { blob = value; return originalCreate.call(URL, value); };
      HTMLAnchorElement.prototype.click = function () { captured = { download: this.download }; };
      document.getElementById('export-html').click();
      document.getElementById('export-single').click();
      const deadline = Date.now() + 15000;
      while ((!captured || !blob) && Date.now() < deadline) await new Promise((resolve) => setTimeout(resolve, 50));
      HTMLAnchorElement.prototype.click = originalClick;
      URL.createObjectURL = originalCreate;
      const toast = document.getElementById('mirador-toast')?.textContent || '';
      if (!captured || !blob) return { ok: false };
      const text = await blob.text();
      const marker = 'var __MIRADOR_PAGES_LIST = ';
      const startIdx = text.indexOf(marker);
      const endIdx = text.indexOf(';\\n(function', startIdx);
      let pages = [];
      if (startIdx >= 0 && endIdx > startIdx) { try { pages = JSON.parse(text.slice(startIdx + marker.length, endIdx)); } catch {} }
      const doc16 = pages.find((page) => (page.html || '').includes('Deep 16'));
      const lastLink = doc16 ? [...new DOMParser().parseFromString(doc16.html, 'text/html').querySelectorAll('a')].find((a) => a.textContent.trim() === 'next') : null;
      return {
        ok: true,
        pageCount: pages.length,
        toast,
        lastLink: lastLink?.getAttribute('href') || '',
      };
    })()`);
    check('默认 16 层深度上限生效', deepExport.ok === true && deepExport.pageCount === 17
      && deepExport.lastLink.endsWith('/deep-17.md') && deepExport.lastLink.startsWith('http://'), JSON.stringify(deepExport));
    check('超深度给出离线包提示', deepExport.toast.includes('建议改用导出离线包'), JSON.stringify(deepExport));
    await goto('/page.md');

    console.log('== appearance ==');
    await evaluate('document.getElementById("appearance-toggle").click()');
    check('外观浮层打开', await waitFor('!document.getElementById("appearance-pop").hidden && document.getElementById("appearance-toggle").getAttribute("aria-expanded") === "true"', 1000));
    check('仅保留 Material 3 风格', (await evaluate('document.querySelectorAll("[data-style-opt]").length')) === 0 && (await evaluate('document.querySelector("#appearance-pop .appearance-opt[disabled]")?.textContent.includes("Material 3")')) === true);
    await evaluate('document.querySelector("[data-theme-opt=light]").click()');
    check('明暗切到浅色', (await evaluate('document.documentElement.dataset.themeMode')) === 'light');
    check('明暗状态反馈', await waitFor('document.getElementById("appearance-status")?.classList.contains("is-visible") && document.getElementById("appearance-status").textContent === "主题：浅色"', 1000));
    await evaluate('document.querySelector("[data-theme-opt=dark]").click()');
    check('明暗切到深色', (await evaluate('document.documentElement.dataset.themeMode')) === 'dark');
    await evaluate('document.querySelector("[data-theme-opt=system]").click()');
    check('明暗回到系统', (await evaluate('document.documentElement.dataset.themeMode')) === 'system');
    check('明暗选中态互斥', (await evaluate('document.querySelectorAll("[data-theme-opt][aria-checked=\\"true\\"]").length')) === 1);
    const materialPalette = await evaluate(`(() => {
      const root = getComputedStyle(document.documentElement);
      return {
        bg: root.getPropertyValue('--bg').trim(),
        surface: root.getPropertyValue('--surface').trim(),
        accent: root.getPropertyValue('--accent').trim(),
        style: document.documentElement.dataset.style || '',
      };
    })()`);
    check('Material 3 雾蓝灰浅色色板', materialPalette.bg === '#F8F9FB' && materialPalette.surface === '#F8F9FB' && materialPalette.accent === '#4F5F73' && materialPalette.style === '', JSON.stringify(materialPalette));
    const draculaPalette = await evaluate(`(() => {
      document.documentElement.dataset.theme = 'dark';
      const root = getComputedStyle(document.documentElement);
      const result = {
        bg: root.getPropertyValue('--bg').trim(),
        surface: root.getPropertyValue('--surface').trim(),
        accent: root.getPropertyValue('--accent').trim(),
        container: root.getPropertyValue('--md-sys-color-surface-container-highest').trim(),
      };
      delete document.documentElement.dataset.theme;
      return result;
    })()`);
    check('Material 3 雾蓝灰深色色板', draculaPalette.bg === '#121417' && draculaPalette.surface === '#121417' && draculaPalette.accent === '#B9C8DD' && draculaPalette.container === '#343840', JSON.stringify(draculaPalette));
    const resilientPrefs = await evaluate(`(() => {
      const original = Storage.prototype.setItem;
      Storage.prototype.setItem = () => { throw new Error('blocked'); };
      const out = [];
      document.querySelector('[data-theme-opt=dark]').click();
      out.push(document.documentElement.dataset.themeMode);
      document.querySelector('[data-theme-opt=light]').click();
      out.push(document.documentElement.dataset.themeMode);
      document.querySelector('[data-theme-opt=dark]').click();
      out.push(document.documentElement.dataset.themeMode);
      document.querySelector('[data-theme-opt=system]').click();
      out.push(document.documentElement.dataset.themeMode);
      Storage.prototype.setItem = original;
      return out;
    })()`);
    check('写入失败偏好仍切换', JSON.stringify(resilientPrefs) === JSON.stringify(['dark', 'light', 'dark', 'system']), JSON.stringify(resilientPrefs));
    await evaluate('document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }))');
    check('Esc 关闭外观浮层', (await evaluate('document.getElementById("appearance-pop").hidden')) === true);
    await evaluate('document.getElementById("appearance-toggle").click()');
    await evaluate('document.body.click()');
    check('点击外部关闭外观浮层', (await evaluate('document.getElementById("appearance-pop").hidden')) === true);
    check('外观按钮说明当前状态', /Material 3/.test(await evaluate('document.getElementById("appearance-toggle").getAttribute("aria-label")')));
    const beforeNavWidth = await evaluate('document.querySelector(".doc-card").getBoundingClientRect().width');
    await evaluate('document.getElementById("nav-toggle").click()');
    check('导航打开', await waitFor('document.documentElement.dataset.navOpen === "1" && getComputedStyle(document.getElementById("nav-panel")).display !== "none"', 2000));
    check('导航不挤压正文', Math.abs((await evaluate('document.querySelector(".doc-card").getBoundingClientRect().width')) - beforeNavWidth) < 1);
    const lightChevron = await evaluate(`(() => {
      const icon = document.querySelector('#nav-panel .nav-chevron');
      const style = getComputedStyle(icon);
      return { classes: icon.getAttribute('class'), icon: icon.dataset.icon, family: style.fontFamily, color: style.color };
    })()`);
    check(
      '导航三角使用 Material Symbols',
      lightChevron.classes?.split(/\s+/).includes('icon') && lightChevron.icon === 'chevron_right' && /Material Symbols Rounded/.test(lightChevron.family),
      JSON.stringify(lightChevron),
    );
    await evaluate('document.documentElement.dataset.theme = "dark"');
    await sleep(50);
    const darkChevron = await evaluate(`(() => {
      const icon = document.querySelector('#nav-panel .nav-chevron');
      const style = getComputedStyle(icon);
      const probe = document.createElement('span');
      probe.style.color = getComputedStyle(document.documentElement).getPropertyValue('--muted').trim();
      document.body.appendChild(probe);
      const muted = getComputedStyle(probe).color;
      probe.remove();
      return { color: style.color, muted, family: style.fontFamily };
    })()`);
    check(
      '深色导航三角颜色跟随主题',
      /Material Symbols Rounded/.test(darkChevron.family) && darkChevron.color === darkChevron.muted,
      JSON.stringify(darkChevron),
    );
    await evaluate('delete document.documentElement.dataset.theme');
    await evaluate('document.getElementById("nav-close").click()');
    check('导航关闭', await waitFor('document.documentElement.dataset.navOpen === "0"', 2000));
    await goto('/search?__mirador=search&q=batchneedle');
    check('渐进搜索首批 40 个文件', await waitFor('document.querySelectorAll(".result-group").length === 40', 3000));
    check('渐进搜索显示继续按钮', (await evaluate('!!document.querySelector(".search-more")')) === true);
    await evaluate('document.querySelector(".search-more").click()');
    check('渐进搜索追加到 45 个文件', await waitFor('document.querySelectorAll(".result-group").length === 45', 5000));
    check(
      '渐进搜索结果不重复',
      (await evaluate(`(() => {
        const paths = [...document.querySelectorAll('.result-group .result-head .path > span:not(.icon)')].map((node) => node.textContent);
        return new Set(paths).size === 45;
      })()`)) === true,
    );
    check(
      '渐进搜索计数更新',
      (await evaluate(`(() => {
        const badges = [...document.querySelectorAll('.search-head .page-meta .badge')].map((node) => node.textContent.trim());
        return badges[0].includes('45 个文件') && badges[1].includes('45 条结果');
      })()`)) === true,
    );
    check('渐进搜索完成后移除按钮', (await evaluate('!document.querySelector(".search-more")')) === true);

    await page.send('Emulation.setDeviceMetricsOverride', { width: 800, height: 600, deviceScaleFactor: 1, mobile: false });
    await goto('/page.md');
    await evaluate('document.getElementById("nav-toggle").click()');
    check('移动端导航抽屉', await waitFor('document.documentElement.dataset.navOpen === "1" && getComputedStyle(document.getElementById("nav-panel")).display !== "none"', 2000));
    check('移动端导航遮罩', (await evaluate('getComputedStyle(document.getElementById("nav-scrim")).display')) === 'block');
    await evaluate('document.getElementById("nav-scrim").click()');
    check('移动端遮罩关闭导航', await waitFor('document.documentElement.dataset.navOpen === "0"', 2000));
    await page.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
    await goto('/page.md');
    check('390 无横向溢出', (await evaluate('document.documentElement.scrollWidth <= innerWidth + 1')) === true);
    for (const path of ['/', '/AGENTS.md', '/AGENTS.md?raw=1']) {
      await goto(path);
      const tip = await evaluate(`(() => {
        const button = document.getElementById('appearance-toggle');
        const cs = getComputedStyle(button, '::after');
        const rect = button.getBoundingClientRect();
        const width = parseFloat(cs.width) || 0;
        const right = cs.right === 'auto'
          ? rect.left + (parseFloat(cs.left) || 0) + width
          : rect.left + rect.width - (parseFloat(cs.right) || 0);
        return {
          document: document.documentElement.scrollWidth,
          viewport: innerWidth,
          tipRight: Math.round(right),
          tip: button.dataset.tip,
        };
      })()`);
      check(`390 顶栏提示不超出视口 ${path}`, tip.tipRight <= tip.viewport, JSON.stringify(tip));
      check(`390 顶栏提示不撑宽页面 ${path}`, tip.document <= tip.viewport + 1, JSON.stringify(tip));
    }
    await goto('/');
    const longRow = await evaluate(`(() => {
      const link = [...document.querySelectorAll('.dir-row .nm')].find((node) => node.textContent.includes('非常长的名称'));
      if (!link) return null;
      const row = link.closest('.dir-row').getBoundingClientRect();
      const style = getComputedStyle(link);
      return { height: Math.round(row.height), clamp: style.webkitLineClamp, title: link.getAttribute('title') };
    })()`);
    check(
      '390 长文件名两行截断',
      longRow !== null && longRow.height <= 72 && longRow.clamp === '2' && longRow.title?.includes('非常长的名称'),
      JSON.stringify(longRow),
    );
    check('390 目录表头隐藏大小时间', (await evaluate(`(() => {
      const head = document.querySelector('.dir-head');
      return Boolean(head) && getComputedStyle(head.querySelector('.head-size')).display === 'none' &&
        getComputedStyle(head.querySelector('.head-time')).display === 'none' &&
        getComputedStyle(head.querySelector('.head-name')).display !== 'none';
    })()`)) === true);
    await goto('/icon-test/');
    check('390 文件类型图标不溢出', (await evaluate(`(() => {
      const row = [...document.querySelectorAll('.dir-row')].find((node) => node.dataset.file === 'note.md');
      const icon = row?.querySelector('.file-icon svg');
      const rect = icon?.getBoundingClientRect();
      return document.documentElement.scrollWidth <= innerWidth + 1 &&
        Boolean(rect) && Math.round(rect.width) === 22 &&
        Math.round(rect.left) >= 0 && Math.round(rect.right) <= innerWidth;
    })()`)) === true);
    await goto('/page.md');
    const narrowProse = await evaluate(`(() => {
      const prose = document.querySelector('.doc-prose');
      const body = document.querySelector('.doc-prose .markdown-body');
      const p = prose.getBoundingClientRect();
      const b = body.getBoundingClientRect();
      return {
        leftGap: Math.round(b.left - p.left),
        rightGap: Math.round(p.right - b.right),
        width: Math.round(b.width),
      };
    })()`);
    check(
      '390 正文铺满主岛',
      narrowProse.leftGap <= 1 && narrowProse.rightGap <= 1 && narrowProse.width > 340,
      JSON.stringify(narrowProse),
    );
    const wideTable = await evaluate(`(() => {
      const wrap = document.createElement('div');
      wrap.className = 'table-scroll';
      const table = document.createElement('table');
      const long = 'x'.repeat(60);
      table.innerHTML = '<tbody><tr>' + Array.from({ length: 10 }, () => '<td>' + long + '</td>').join('') + '</tr></tbody>';
      wrap.appendChild(table);
      document.querySelector('.doc-prose .markdown-body').appendChild(wrap);
      const style = getComputedStyle(wrap);
      const result = {
        overflowX: style.overflowX,
        display: getComputedStyle(table).display,
        scrollable: wrap.scrollWidth > wrap.clientWidth + 1,
        exceeds: wrap.scrollWidth > 340,
      };
      wrap.remove();
      return result;
    })()`);
    check(
      '390 宽表格横向滚动',
      wideTable.overflowX === 'auto' && wideTable.display === 'table' && wideTable.scrollable && wideTable.exceeds,
      JSON.stringify(wideTable),
    );
    const tableColumns = await evaluate(`(() => {
      const wrap = document.createElement('div');
      wrap.className = 'table-scroll';
      const table = document.createElement('table');
      table.innerHTML = '<thead><tr><th>名称</th><th>状态</th><th>说明</th></tr></thead><tbody><tr><td>alpha</td><td>正常</td><td>' + 'https://example.com/' + 'a'.repeat(120) + '</td></tr></tbody>';
      wrap.appendChild(table);
      document.querySelector('.doc-prose .markdown-body').appendChild(wrap);
      const cells = table.querySelectorAll('tbody td');
      const second = cells[1].getBoundingClientRect();
      const third = cells[2].getBoundingClientRect();
      const range = document.createRange();
      range.selectNodeContents(cells[1]);
      const secondLines = range.getClientRects().length;
      const body = document.querySelector('.doc-prose .markdown-body').getBoundingClientRect();
      const result = {
        secondWidth: Math.round(second.width),
        secondLines,
        thirdWidth: Math.round(third.width),
        inside: Math.round(third.right) <= Math.round(body.right) + 1,
      };
      wrap.remove();
      return result;
    })()`);
    check(
      '表格短列不被压成竖排',
      tableColumns.secondWidth >= 45 && tableColumns.secondLines === 1 && tableColumns.thirdWidth > tableColumns.secondWidth && tableColumns.inside,
      JSON.stringify(tableColumns),
    );

    await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    await goto('/page.md');
    const reducedMotion = await evaluate(`(() => {
      const card = document.querySelector('.content-card');
      const style = getComputedStyle(card);
      return {
        matches: matchMedia('(prefers-reduced-motion: reduce)').matches,
        animation: style.animationName,
        transition: style.transitionDuration,
      };
    })()`);
    check(
      '减少动态效果关闭卡片动画',
      reducedMotion.matches && reducedMotion.animation === 'none' && reducedMotion.transition === '0s',
      JSON.stringify(reducedMotion),
    );
    await page.send('Emulation.setEmulatedMedia', { media: '', features: [] });
    await goto('/page.md');

    console.log('== shell alignment ==');
    await page.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
    await goto('/sub/');
    await waitFor('document.querySelector(".card-scrollbar") !== null', 3000);
    const dirRail = await evaluate(`(() => {
      const rail = document.querySelector('.card-scrollbar');
      const card = document.querySelector('.content-card');
      if (!rail) return null;
      const r = rail.getBoundingClientRect();
      const c = card.getBoundingClientRect();
      return { native: getComputedStyle(card).scrollbarWidth, top: Math.round(r.top), bottom: Math.round(r.bottom), cardTop: Math.round(c.top), cardBottom: Math.round(c.bottom) };
    })()`);
    check(
      '目录页滚动条在岛内',
      dirRail !== null && dirRail.native === 'none' && dirRail.top >= dirRail.cardTop + 4 && dirRail.bottom <= dirRail.cardBottom - 6,
      JSON.stringify(dirRail),
    );
    const dirShell = await evaluate(`(() => {
      const card = document.querySelector('.content-card').getBoundingClientRect();
      const bar = document.querySelector('.topbar').getBoundingClientRect();
      return { cardLeft: Math.round(card.left), cardRight: Math.round(card.right), barLeft: Math.round(bar.left), barRight: Math.round(bar.right), cardWidth: Math.round(card.width), barWidth: Math.round(bar.width) };
    })()`);
    check(
      '目录主岛与顶栏左右对齐',
      Math.abs(dirShell.cardLeft - dirShell.barLeft) <= 1 && Math.abs(dirShell.cardRight - dirShell.barRight) <= 1 && Math.abs(dirShell.cardWidth - dirShell.barWidth) <= 2,
      JSON.stringify(dirShell),
    );
    const rootGap = await evaluate(`(() => {
      const bar = document.querySelector('.topbar').getBoundingClientRect();
      const card = document.querySelector('.content-card').getBoundingClientRect();
      const gap = document.querySelector('.gap-crumb')?.getBoundingClientRect();
      return { distance: Math.round(card.top - bar.bottom), gapHeight: gap ? Math.round(gap.height) : 0 };
    })()`);
    await goto('/sub/');
    await waitFor('document.querySelector(".card-scrollbar") !== null', 3000);
    const subGap = await evaluate(`(() => {
      const bar = document.querySelector('.topbar').getBoundingClientRect();
      const card = document.querySelector('.content-card').getBoundingClientRect();
      const gap = document.querySelector('.gap-crumb')?.getBoundingClientRect();
      return { distance: Math.round(card.top - bar.bottom), gapHeight: gap ? Math.round(gap.height) : 0 };
    })()`);
    check(
      '根目录与子目录主岛顶部间距一致',
      rootGap.distance === subGap.distance && rootGap.gapHeight === subGap.gapHeight && rootGap.distance === 38,
      JSON.stringify({ rootGap, subGap }),
    );
    await goto('/page.md');
    await goto('/page.md');
    check('1440 常驻目录岛', await waitFor('document.body?.dataset.hasToc === "1" && getComputedStyle(document.getElementById("toc-island")).display === "flex"', 3000));
    const docShell = await evaluate(`(() => {
      const cardEl = document.querySelector('.doc-card');
      const card = cardEl.getBoundingClientRect();
      const bar = document.querySelector('.topbar').getBoundingClientRect();
      const toc = document.getElementById('toc-island').getBoundingClientRect();
      const prose = document.querySelector('.markdown-body').getBoundingClientRect();
      return {
        cardLeft: Math.round(card.left), cardRight: Math.round(card.right),
        innerLeft: Math.round(card.left + cardEl.clientLeft),
        innerRight: Math.round(card.left + cardEl.clientLeft + cardEl.clientWidth),
        barLeft: Math.round(bar.left), barRight: Math.round(bar.right),
        tocLeft: Math.round(toc.left), tocRight: Math.round(toc.right), tocWidth: Math.round(toc.width),
        proseLeft: Math.round(prose.left), proseRight: Math.round(prose.right), proseWidth: Math.round(prose.width),
        animation: getComputedStyle(document.getElementById('shell')).animationName,
      };
    })()`);
    check('主岛左侧与顶栏对齐', Math.abs(docShell.cardLeft - docShell.barLeft) <= 1, JSON.stringify(docShell));
    check('目录岛与顶栏右对齐', Math.abs(docShell.tocRight - docShell.barRight) <= 1 && docShell.tocWidth >= 180, JSON.stringify(docShell));
    check('主岛为目录岛让出宽度', Math.abs(docShell.tocLeft - docShell.cardRight) === 32, JSON.stringify(docShell));
    check(
      '正文在主岛内居中',
      Math.abs((docShell.proseLeft - docShell.innerLeft) - (docShell.innerRight - docShell.proseRight)) <= 1,
      JSON.stringify(docShell),
    );
    check('文档正文保持宽阅读行', docShell.proseWidth >= 1000, JSON.stringify(docShell));
    check('文档分栏已启用', (await evaluate('document.body.dataset.split === "1"')) === true, JSON.stringify(docShell));
    await page.send('Emulation.setDeviceMetricsOverride', { width: 2560, height: 1440, deviceScaleFactor: 1, mobile: false });
    await goto('/page.md');
    check('2560 常驻目录岛', await waitFor('document.body?.dataset.hasToc === "1" && getComputedStyle(document.getElementById("toc-island")).display === "flex"', 3000));
    const wideShell = await evaluate(`(() => {
      const cardEl = document.querySelector('.doc-card');
      const card = cardEl.getBoundingClientRect();
      const bar = document.querySelector('.topbar').getBoundingClientRect();
      const toc = document.getElementById('toc-island').getBoundingClientRect();
      const prose = document.querySelector('.markdown-body').getBoundingClientRect();
      return {
        cardLeft: Math.round(card.left), cardRight: Math.round(card.right),
        innerLeft: Math.round(card.left + cardEl.clientLeft),
        innerRight: Math.round(card.left + cardEl.clientLeft + cardEl.clientWidth),
        barLeft: Math.round(bar.left), barRight: Math.round(bar.right),
        tocLeft: Math.round(toc.left), tocRight: Math.round(toc.right),
        proseLeft: Math.round(prose.left), proseRight: Math.round(prose.right),
      };
    })()`);
    check(
      '2560 主岛铺到目录岛前',
      wideShell.cardLeft === wideShell.barLeft &&
        wideShell.tocRight === wideShell.barRight &&
        Math.abs(wideShell.tocLeft - wideShell.cardRight) === 32,
      JSON.stringify(wideShell),
    );
    check('2560 正文保持 1200 阅读行', wideShell.proseRight - wideShell.proseLeft === 1200, JSON.stringify(wideShell));
    check(
      '2560 正文在主岛内居中',
      Math.abs((wideShell.proseLeft - wideShell.innerLeft) - (wideShell.innerRight - wideShell.proseRight)) <= 1,
      JSON.stringify(wideShell),
    );
    check(
      '2560 页面无横向溢出',
      (await evaluate('document.documentElement.scrollWidth <= innerWidth + 1')) === true,
      JSON.stringify(wideShell),
    );
    await page.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
    await goto('/page.md');
    await waitFor('document.body?.dataset.hasToc === "1"', 3000);
    const fixedShell = await evaluate(`(() => {
      const card = document.querySelector('.content-card');
      const bar = document.querySelector('.topbar');
      const head = document.querySelector(".island-head");
      const before = { card: Math.round(card.getBoundingClientRect().top), bar: Math.round(bar.getBoundingClientRect().top), head: Math.round(head.getBoundingClientRect().top), bottom: Math.round(card.getBoundingClientRect().bottom) };
      card.scrollTop = 40;
      const after = { card: Math.round(card.getBoundingClientRect().top), bar: Math.round(bar.getBoundingClientRect().top), head: Math.round(head.getBoundingClientRect().top) };
      const style = getComputedStyle(card);
      return { before, after, winY: window.scrollY, scroll: card.scrollTop, viewport: innerHeight, overscrollX: style.overscrollBehaviorX, overscrollY: style.overscrollBehaviorY };
    })()`);
    check(
      '主岛固定只滚动内容',
      fixedShell.before.card === fixedShell.after.card && fixedShell.before.bar === fixedShell.after.bar && fixedShell.winY === 0 && fixedShell.scroll > 0,
      JSON.stringify(fixedShell),
    );
    check('主岛高度适配视口', fixedShell.before.bottom === fixedShell.viewport - 16, JSON.stringify(fixedShell));
    check('页头岛固定不随正文滚动', fixedShell.before.head === fixedShell.after.head, JSON.stringify(fixedShell));
    check('主岛放行横向回退手势', fixedShell.overscrollX === 'auto', JSON.stringify(fixedShell));
    check('主岛关闭纵向回弹', fixedShell.overscrollY === 'none', JSON.stringify(fixedShell));
    await page.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
    await goto('/page.md');
    check('1280 仍为目录岛', await waitFor('document.body?.dataset.hasToc === "1" && getComputedStyle(document.getElementById("toc-island")).display === "flex"', 3000));
    check('1280 目录岛最小宽度', Math.round(await evaluate('document.getElementById("toc-island").getBoundingClientRect().width')) >= 160);

    console.log('== three columns ==');
    await page.send('Emulation.setDeviceMetricsOverride', { width: 1200, height: 900, deviceScaleFactor: 1, mobile: false });
    await goto('/page.md');
    check('正文与 TOC 两列', (await evaluate('getComputedStyle(document.getElementById("shell")).gridTemplateColumns.split(" ").length')) === 2);
    check('1200 无横向溢出', (await evaluate('document.documentElement.scrollWidth <= innerWidth + 1')) === true);
    check('TOC 细轨可见', (await evaluate('getComputedStyle(document.querySelector(".toc-rail")).display')) !== 'none');
    check('TOC 细轨与返回顶部错开', (await evaluate('getComputedStyle(document.querySelector(".totop")).right')) === '46px');
    check('正文面使用宽布局', (await evaluate('Math.round(document.querySelector(".doc-card").getBoundingClientRect().width)')) >= 1000);
    check('TOC 当前项', await waitFor('!!document.querySelector(".toc-tick.is-active")', 3000));
    check(
      'TOC 刻度覆盖 h1–h6',
      (await evaluate(`(() => {
        const ticks = [...document.querySelectorAll('.toc-tick')];
        return ticks.length === 7 && ['is-h1', 'is-h2', 'is-h3', 'is-h4', 'is-h5', 'is-h6'].every((cls) => ticks.some((tick) => tick.classList.contains(cls)));
      })()`)) === true,
    );
    const tickWidths = await evaluate(`(() => {
      const width = (cls) => parseFloat(getComputedStyle(document.querySelector('.toc-tick.' + cls), '::before').width);
      return ['is-h2', 'is-h3', 'is-h4', 'is-h5', 'is-h6'].map(width);
    })()`);
    check('TOC 刻度逐级变窄', tickWidths.every((value, index) => index === 0 || value < tickWidths[index - 1]), JSON.stringify(tickWidths));
    await evaluate('document.documentElement.dataset.theme = "dark"');
    await sleep(250);
    const darkTick = await evaluate(`(() => {
      const tick = document.querySelector('.toc-tick:not(.is-active)');
      const root = getComputedStyle(document.documentElement);
      const probe = document.createElement('span');
      probe.style.color = root.getPropertyValue('--border-strong').trim();
      document.body.appendChild(probe);
      const expected = getComputedStyle(probe).color;
      probe.remove();
      return { token: root.getPropertyValue('--border-strong').trim(), expected, mark: getComputedStyle(tick, '::before').backgroundColor };
    })()`);
    check('深色 TOC 刻度用 --border-strong', darkTick.token !== '' && darkTick.mark === darkTick.expected, JSON.stringify(darkTick));
    await evaluate('delete document.documentElement.dataset.theme');
    check('TOC 面板初始关闭', (await evaluate('document.querySelector(".toc-pop") === null')) === true);
    await evaluate('document.querySelector(".toc-tick.is-h1").dispatchEvent(new PointerEvent("pointerenter", { bubbles: false }))');
    check('TOC 悬停刻度显示标题', await waitFor('document.querySelector(".toc-tip")?.textContent === "Probe"', 2000));
    check(
      'TOC 悬停标题横向可读',
      (await evaluate('(() => { const t = document.querySelector(".toc-tip"); if (!t) return false; const r = t.getBoundingClientRect(); return r.width > r.height; })()')) === true,
    );
    check(
      'TOC 悬停标题在视口内',
      (await evaluate('(() => { const t = document.querySelector(".toc-tip"); if (!t) return false; const r = t.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight; })()')) === true,
    );
    await evaluate('document.querySelector(".toc-tick.is-h1").dispatchEvent(new PointerEvent("pointerleave", { bubbles: false }))');
    check('TOC 移出隐藏标题', await waitFor('document.querySelector(".toc-tip") === null', 2000));
    check('TOC 悬停细轨不展开面板', (await evaluate('document.querySelector(".toc-pop") === null')) === true);
    await evaluate('document.querySelector(".toc-rail-btn").click()');
    check('TOC 可固定', await waitFor('document.querySelector(".toc-pop") !== null', 2000));
    await evaluate('document.getElementById("toc-rail").dispatchEvent(new PointerEvent("pointerleave"))');
    await sleep(250);
    check('TOC 固定后移出不收起', (await evaluate('document.querySelector(".toc-pop") !== null')) === true);
    await evaluate('document.querySelector(".toc-close").click()');
    check('TOC 固定可关闭', await waitFor('document.querySelector(".toc-pop") === null', 2000));
    await evaluate('document.getElementById("toc-rail").querySelector(".toc-rail-btn").click()');
    check('TOC 面板可展开', await waitFor('document.querySelectorAll(".toc-pop .toc-link").length === 7', 2000));
    const tocPopGeometry = await evaluate(`(() => {
      const pop = document.querySelector('.toc-pop');
      const link = pop?.querySelector('.toc-link');
      if (!pop || !link) return null;
      const pr = pop.getBoundingClientRect();
      const lr = link.getBoundingClientRect();
      const hit = document.elementFromPoint(lr.left + lr.width / 2, lr.top + lr.height / 2);
      return {
        inViewport: pr.left >= 0 && pr.right <= innerWidth && pr.top >= 0 && pr.bottom <= innerHeight,
        hitInside: Boolean(hit && link.contains(hit)),
        left: Math.round(pr.left),
        right: Math.round(pr.right),
      };
    })()`);
    check('TOC 面板在视口内且可点击', tocPopGeometry?.inViewport === true && tocPopGeometry?.hitInside === true, JSON.stringify(tocPopGeometry));
    check('TOC 面板无标题噪声', (await evaluate('document.querySelector(".toc-pop-head")?.textContent.trim() === ""')) === true);
    check(
      'TOC 面板当前项使用选中底色',
      (await evaluate('getComputedStyle(document.querySelector(".toc-pop .toc-link.active")).backgroundColor')) === 'rgb(225, 230, 238)',
    );
    await evaluate('document.querySelectorAll(".toc-pop .toc-link")[3].focus()');
    check(
      'TOC 焦点无蓝色整框',
      (await evaluate('(() => { const s = getComputedStyle(document.querySelectorAll(".toc-pop .toc-link")[3]); return s.outlineStyle === "none"; })()')) === true,
    );
    await scrollContentToBottom();
    await evaluate('document.querySelectorAll(".toc-pop .toc-link")[0].click()');
    check(
      'TOC 点击 h1 跳转',
      await waitFor(
        '(() => { const top = document.querySelectorAll(".markdown-body h1,.markdown-body h2,.markdown-body h3,.markdown-body h4,.markdown-body h5,.markdown-body h6")[0].getBoundingClientRect().top; const head = document.querySelector(".island-head").getBoundingClientRect().bottom; return top >= head + 8 && top <= head + 50; })()',
        3000,
      ),
    );
    await evaluate('document.getElementById("toc-rail").querySelector(".toc-rail-btn").click()');
    await waitFor('document.querySelectorAll(".toc-pop .toc-link").length === 7', 2000);
    await scrollContentToBottom();
    await evaluate('document.querySelectorAll(".toc-pop .toc-link")[1].click()');
    check(
      'TOC 点击 h2 跳转',
      await waitFor(
        '(() => { const top = document.querySelectorAll(".markdown-body h1,.markdown-body h2,.markdown-body h3,.markdown-body h4,.markdown-body h5,.markdown-body h6")[1].getBoundingClientRect().top; const head = document.querySelector(".island-head").getBoundingClientRect().bottom; return top >= head + 8 && top <= head + 50; })()',
        3000,
      ),
    );
    await evaluate('document.getElementById("toc-rail").querySelector(".toc-rail-btn").click()');
    await waitFor('document.querySelectorAll(".toc-pop .toc-link").length === 7', 2000);
    await evaluate(`(() => {
      const card = document.querySelector('.content-card');
      const t = document.querySelectorAll('.markdown-body h1,.markdown-body h2,.markdown-body h3,.markdown-body h4,.markdown-body h5,.markdown-body h6')[6];
      if (card && getComputedStyle(card).overflowY === 'auto') {
        card.scrollTop += t.getBoundingClientRect().top - card.getBoundingClientRect().top - (document.querySelector(".island-head").getBoundingClientRect().height + 20);
      } else {
        window.scrollTo(0, t.getBoundingClientRect().top + scrollY - 20);
      }
    })()`);
    check('TOC 定位到 Section B', await waitFor('(() => { const top = document.querySelectorAll(".markdown-body h1,.markdown-body h2,.markdown-body h3,.markdown-body h4,.markdown-body h5,.markdown-body h6")[6].getBoundingClientRect().top; const head = document.querySelector(".island-head").getBoundingClientRect().bottom; return top >= head + 8 && top <= head + 50; })()', 3000));
    await evaluate('window.dispatchEvent(new Event("scroll")); window.dispatchEvent(new Event("resize"))');
    const tocActive = await waitFor('document.querySelector(".toc-tick.is-active")?.getAttribute("data-target") === document.querySelectorAll(".markdown-body h1,.markdown-body h2,.markdown-body h3,.markdown-body h4,.markdown-body h5,.markdown-body h6")[6].id', 3000);
    check(
      'TOC 跟随滚动',
      tocActive,
      await evaluate(`(() => {
        const card = document.querySelector('.content-card');
        const y = card && getComputedStyle(card).overflowY === 'auto' ? card.scrollTop : window.scrollY;
        return JSON.stringify({ y, active: document.querySelector('.toc-tick.is-active')?.getAttribute('data-target'), top: document.querySelectorAll('.markdown-body h1,.markdown-body h2,.markdown-body h3,.markdown-body h4,.markdown-body h5,.markdown-body h6')[6].getBoundingClientRect().top });
      })()`),
    );
    await evaluate('document.querySelector(".toc-close").click()');
    check('TOC 面板可收起', await waitFor('document.querySelector(".toc-pop") === null', 2000));
    await evaluate('document.querySelector(".toc-rail-btn").click()');
    await waitFor('document.querySelector(".toc-pop") !== null', 2000);
    await evaluate('document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }))');
    check('TOC Esc 关闭', await waitFor('document.querySelector(".toc-pop") === null', 2000));
    await evaluate('document.querySelector(".toc-rail-btn").click()');
    await waitFor('document.querySelector(".toc-pop") !== null', 2000);
    await evaluate('document.querySelector(".doc-prose p").click()');
    check('TOC 点外部关闭', await waitFor('document.querySelector(".toc-pop") === null', 2000));

    console.log('== toc island ==');
    await page.send('Emulation.setDeviceMetricsOverride', { width: 1600, height: 900, deviceScaleFactor: 1, mobile: false });
    await goto('/page.md');
    check('1600 常驻目录岛', (await evaluate('getComputedStyle(document.getElementById("toc-island")).display')) === 'flex');
    check('1600 目录岛宽度', Math.round(await evaluate('document.getElementById("toc-island").getBoundingClientRect().width')) >= 180);
    check('1600 正文卡片撑满可用宽度', Math.round(await evaluate('document.querySelector(".doc-card").getBoundingClientRect().width')) > 1240);
    check('1600 细轨按钮隐藏', (await evaluate('getComputedStyle(document.querySelector(".toc-rail-btn")).display')) === 'none');
    check(
      '1600 返回顶部在目录岛',
      (await evaluate('getComputedStyle(document.querySelector(".totop")).display')) === 'none' &&
        (await evaluate('!!document.querySelector("#toc-island .toc-top")')) === true,
    );
    check('1600 目录岛标题文本', (await evaluate('document.querySelector("#toc-island .toc-link")?.textContent')) === 'Probe');
    check(
      '1600 回顶固定在岛底',
      (await evaluate(`(() => {
        const island = document.getElementById('toc-island').getBoundingClientRect();
        const button = document.querySelector('#toc-island .toc-top').getBoundingClientRect();
        return Math.abs(island.bottom - button.bottom) <= 1 && button.top > island.top + 100;
      })()`)) === true,
    );
    check(
      '1600 目录岛无标题徽标',
      (await evaluate('!document.querySelector("#toc-island .toc-island-head") && !document.querySelector("#toc-island .toc-island-count")')) === true,
    );
    check(
      '1600 当前项使用选中底色',
      (await evaluate('getComputedStyle(document.querySelector("#toc-island .toc-link.active")).backgroundColor')) === 'rgb(225, 230, 238)',
    );
    await scrollContentToBottom();
    await evaluate('document.querySelector("#toc-island .toc-link").click()');
    check(
      '1600 目录岛点击 h1 跳转',
      await waitFor(
        '(() => { const top = document.querySelectorAll(".markdown-body h1,.markdown-body h2,.markdown-body h3,.markdown-body h4,.markdown-body h5,.markdown-body h6")[0].getBoundingClientRect().top; const head = document.querySelector(".island-head").getBoundingClientRect().bottom; return top >= head + 8 && top <= head + 50; })()',
        3000,
      ),
    );
    check(
      '1600 目录岛 active 跟随',
      await waitFor('document.querySelector("#toc-island .toc-link.active")?.getAttribute("data-target") === document.querySelectorAll(".markdown-body h1,.markdown-body h2,.markdown-body h3,.markdown-body h4,.markdown-body h5,.markdown-body h6")[0].id', 3000),
    );

    await goto('/multi-h1.md');
    check('多 h1 文档目录项', (await evaluate('document.querySelectorAll("#toc-island .toc-link").length')) === 13);
    await scrollContentTo(0);
    await evaluate('document.querySelectorAll("#toc-island .toc-link")[3].click()');
    check(
      '多 h1 从顶部点 h1 B',
      await waitFor(
        '(() => { const top = document.querySelectorAll(".markdown-body h1,.markdown-body h2,.markdown-body h3,.markdown-body h4,.markdown-body h5,.markdown-body h6")[3].getBoundingClientRect().top; const head = document.querySelector(".island-head").getBoundingClientRect().bottom; return top >= head + 8 && top <= head + 50; })()',
        3000,
      ),
    );
    await scrollContentTo(0);
    await evaluate('document.querySelectorAll("#toc-island .toc-link")[11].click()');
    check(
      '多 h1 从顶部点 h1 D',
      await waitFor(
        `(() => {
          const card = document.querySelector('.content-card');
          const inner = card && getComputedStyle(card).overflowY === 'auto';
          const h = document.querySelectorAll('.markdown-body h1,.markdown-body h2,.markdown-body h3,.markdown-body h4,.markdown-body h5,.markdown-body h6')[11];
          const top = h.getBoundingClientRect().top;
          const y = inner ? card.scrollTop : scrollY;
          const vh = inner ? card.clientHeight : innerHeight;
          const sh = inner ? card.scrollHeight : document.body.scrollHeight;
          const nearBottom = Math.abs((y + vh) - sh) < 4;
          const head = document.querySelector(".island-head").getBoundingClientRect().bottom; return (top >= head + 8 && top <= head + 50) || (nearBottom && top > 0 && top < vh);
        })()`,
        3000,
      ),
    );
    await scrollContentToBottom();
    await evaluate('document.querySelectorAll("#toc-island .toc-link")[0].click()');
    check(
      '多 h1 从底部点 h1 A',
      await waitFor(
        '(() => { const top = document.querySelectorAll(".markdown-body h1,.markdown-body h2,.markdown-body h3,.markdown-body h4,.markdown-body h5,.markdown-body h6")[0].getBoundingClientRect().top; const head = document.querySelector(".island-head").getBoundingClientRect().bottom; return top >= head + 8 && top <= head + 50; })()',
        3000,
      ),
    );
    await goto('/toc-tail.md');
    await scrollContentToBottom();
    await sleep(200);
    check('尾部标题滚到底部时最后一项激活', await waitFor('document.querySelector("#toc-island .toc-link.active")?.textContent === "清理"', 2000));
    await scrollContentTo(0);
    await evaluate('document.querySelectorAll("#toc-island .toc-link")[1].click()');
    await sleep(250);
    check('尾部标题第一次点击保持激活', (await evaluate('document.querySelector("#toc-island .toc-link.active")?.textContent')) === '已知限制');

    await goto('/long.md');
    check(
      '1600 长文档目录岛可滚动',
      (await evaluate('(() => { const list = document.querySelector(".toc-island-list"); return Boolean(list) && list.scrollHeight > list.clientHeight + 1; })()')) === true,
    );
    await scrollContentToBottom();
    check(
      '1600 长文档当前项在岛内',
      await waitFor(`(() => {
        const list = document.querySelector('.toc-island-list');
        const link = list?.querySelector('.toc-link.active');
        if (!list || !link) return false;
        const lb = list.getBoundingClientRect();
        const ab = link.getBoundingClientRect();
        return ab.top >= lb.top - 1 && ab.bottom <= lb.bottom + 1;
      })()`, 3000),
    );
    await page.send('Emulation.setDeviceMetricsOverride', { width: 1200, height: 900, deviceScaleFactor: 1, mobile: false });

    await goto('/long.md');
    check('长文档刻度数完整', (await evaluate('document.querySelectorAll(".toc-tick").length')) === 61);
    check(
      '长文档细轨可滚动',
      (await evaluate('(() => { const ticks = document.querySelector(".toc-ticks"); return ticks.scrollHeight > ticks.clientHeight + 1; })()')) === true,
    );
    await evaluate('(() => { const target = [...document.querySelectorAll(".markdown-body h2")].pop(); target.scrollIntoView({ block: "start" }); })()');
    await evaluate('window.dispatchEvent(new Event("scroll"))');
    check(
      '长文档当前刻度自动可见',
      await waitFor(`(() => {
        const box = document.querySelector('.toc-ticks');
        const tick = document.querySelector('.toc-tick.is-active');
        const last = [...document.querySelectorAll('.markdown-body h2')].pop();
        if (!box || !tick || !last) return false;
        const rect = tick.getBoundingClientRect();
        const boxRect = box.getBoundingClientRect();
        return tick.dataset.target === last.id && rect.top >= boxRect.top - 1 && rect.bottom <= boxRect.bottom + 1;
      })()`, 3000),
    );

    await goto('/page.md');
    const articleWidth = await evaluate('document.querySelector(".doc-card").getBoundingClientRect().width');
    check('导航默认关闭', (await evaluate('document.documentElement.dataset.navOpen === undefined && getComputedStyle(document.getElementById("nav-panel")).display === "none"')) === true);
    await evaluate('document.getElementById("nav-toggle").click()');
    check('导航树加载完成', await waitFor('document.querySelectorAll("#nav-panel .nav-file").length > 0', 3000));
    check('导航浮层不挤压正文', Math.abs((await evaluate('document.querySelector(".doc-card").getBoundingClientRect().width')) - articleWidth) < 1);
    check('导航浮岛位置', (await evaluate('Math.round(document.getElementById("nav-panel").getBoundingClientRect().top)')) === 84);
    await evaluate('document.querySelector(".doc-prose p").click()');
    check('导航点外部关闭', await waitFor('document.documentElement.dataset.navOpen !== "1"', 2000));
    await evaluate('document.getElementById("nav-toggle").click()');
    await waitFor('document.querySelectorAll("#nav-panel .nav-file").length > 0', 3000);
    await evaluate('document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }))');
    check('导航 Esc 关闭', await waitFor('document.documentElement.dataset.navOpen !== "1"', 2000));
    await evaluate('document.getElementById("nav-toggle").click()');
    await waitFor('document.querySelectorAll("#nav-panel .nav-file").length > 0', 3000);
    check('导航包含根文件', await evaluate(`!!Array.from(document.querySelectorAll('#nav-panel a.nav-file')).find((a) => a.getAttribute('href') === '/img.png')`));
    check('导航无分组文字', (await evaluate('(() => { const t = document.querySelector("#nav-panel .nav-tree").textContent; return !t.includes("文件") && !t.includes("目录"); })()')) === true);
    check('导航初始不预载深层文件', (await evaluate(`!Array.from(document.querySelectorAll('#nav-panel a.nav-file')).some((a) => a.getAttribute('href') === '/level1/level2/level3/level4/deep.md')`)) === true);
    check('导航当前文件高亮', (await evaluate('document.querySelector("#nav-panel .nav-file.is-active")?.textContent')) === 'page.md');
    await evaluate(`[...document.querySelectorAll('#nav-panel .nav-dir > .nav-row')].find((b) => b.textContent.trim() === 'level1')?.click()`);
    check('一级目录直接展开', await waitFor(`[...document.querySelectorAll('#nav-panel .nav-dir > .nav-row')].some((b) => b.textContent.trim() === 'level2')`, 2000));
    await evaluate(`[...document.querySelectorAll('#nav-panel .nav-dir > .nav-row')].find((b) => b.textContent.trim() === 'level2')?.click()`);
    check('二级目录直接展开', await waitFor(`[...document.querySelectorAll('#nav-panel .nav-dir > .nav-row')].some((b) => b.textContent.trim() === 'level3')`, 2000));
    check('第三层目录不预载子项', (await evaluate(`!Array.from(document.querySelectorAll('#nav-panel a.nav-file')).some((a) => a.getAttribute('href') === '/level1/level2/level3/sibling.md')`)) === true);
    await evaluate(`[...document.querySelectorAll('#nav-panel .nav-dir > .nav-row')].find((b) => b.textContent.trim() === 'level3')?.click()`);
    check('第三层展开触发懒加载', await waitFor(`!!Array.from(document.querySelectorAll('#nav-panel a.nav-file')).find((a) => a.getAttribute('href') === '/level1/level2/level3/sibling.md')`, 2000));
    check('懒加载请求带 dir', await waitFor(`performance.getEntriesByType('resource').some((entry) => entry.name.includes('/_nav?') && entry.name.includes('dir=level1%2Flevel2%2Flevel3'))`, 2000));
    check('懒加载仍只到一层', (await evaluate(`!Array.from(document.querySelectorAll('#nav-panel a.nav-file')).some((a) => a.getAttribute('href') === '/level1/level2/level3/level4/deep.md')`)) === true);
    await evaluate(`(() => { const row = [...document.querySelectorAll('#nav-panel .nav-dir > .nav-row')].find((b) => b.textContent.trim() === 'level4'); row?.dispatchEvent(new PointerEvent('pointerenter')); })()`);
    check('悬停预热下一层', await waitFor(`performance.getEntriesByType('resource').some((entry) => entry.name.includes('/_nav?') && entry.name.includes('dir=level1%2Flevel2%2Flevel3%2Flevel4'))`, 2000));
    await evaluate(`[...document.querySelectorAll('#nav-panel .nav-dir > .nav-row')].find((b) => b.textContent.trim() === 'level4')?.click()`);
    check('预热后展开第四层', await waitFor(`!!Array.from(document.querySelectorAll('#nav-panel a.nav-file')).find((a) => a.getAttribute('href') === '/level1/level2/level3/level4/deep.md')`, 2000));
    const level4Requests = await evaluate(`performance.getEntriesByType('resource').filter((entry) => entry.name.includes('/_nav?') && entry.name.includes('dir=level1%2Flevel2%2Flevel3%2Flevel4')).length`);
    check('悬停与点击合并请求', level4Requests === 1, String(level4Requests));

    await evaluate('localStorage.removeItem("mirador-nav-expanded")');
    await goto('/page.md');
    await evaluate('document.getElementById("nav-toggle").click()');
    await waitFor('document.querySelectorAll("#nav-panel .nav-file").length > 0', 3000);
    await evaluate(`[...document.querySelectorAll('#nav-panel .nav-dir > .nav-row')].find((b) => b.textContent.trim() === 'sub')?.click()`);
    check('目录行只展开', await waitFor(`(() => { const row = [...document.querySelectorAll('#nav-panel .nav-dir > .nav-row')].find((b) => b.textContent.trim() === 'sub'); return row?.getAttribute('aria-expanded') === 'true' && document.body.dataset.currentPath === 'page.md'; })()`, 2000));
    check('目录展开显示文件', await evaluate(`!!Array.from(document.querySelectorAll('#nav-panel a.nav-file')).find((a) => a.getAttribute('href') === '/sub/page.md')`));
    await evaluate('document.getElementById("nav-close").click()');
    await goto('/page.md');
    await evaluate('document.getElementById("nav-toggle").click()');
    await waitFor('document.querySelectorAll("#nav-panel .nav-file").length > 0', 3000);
    check('展开状态记忆', await waitFor(`(() => { const row = [...document.querySelectorAll('#nav-panel .nav-dir > .nav-row')].find((b) => b.textContent.trim() === 'sub'); return row?.getAttribute('aria-expanded') === 'true'; })()`, 2000));
    await evaluate(`Array.from(document.querySelectorAll('#nav-panel a.nav-file')).find((a) => a.getAttribute('href') === '/sub/page.md').click()`);
    check('点击文件导航', await waitFor('document.body?.dataset.currentPath === "sub/page.md"', 5000));
    check('文件导航后导航收起', (await evaluate('document.documentElement.dataset.navOpen !== "1"')) === true);
    check('新页面导航空闲预取', await waitFor('performance.getEntriesByType("resource").some((entry) => entry.name.includes("/_nav?__mirador=nav") && entry.responseEnd > 0)', 3000));
    await evaluate('document.getElementById("nav-toggle").click()');
    check('新页面打开无全局加载中', (await evaluate('document.querySelector("#nav-panel > .nav-status") === null')) === true);
    await waitFor('document.querySelectorAll("#nav-panel .nav-file").length > 0', 3000);
    check('当前路径自动展开', await waitFor(`(() => { const row = [...document.querySelectorAll('#nav-panel .nav-dir > .nav-row')].find((b) => b.textContent.trim() === 'sub'); return row?.getAttribute('aria-expanded') === 'true' && document.querySelector('#nav-panel .nav-file.is-active')?.textContent === 'page.md'; })()`, 2000));

    await goto('/level1/level2/level3/level4/deep.md');
    check('深层页预取带 active 脊柱', await waitFor(`performance.getEntriesByType('resource').some((entry) => entry.name.includes('/_nav?') && entry.name.includes('active=level1%2Flevel2%2Flevel3%2Flevel4%2Fdeep.md'))`, 3000));
    await evaluate('document.getElementById("nav-toggle").click()');
    await waitFor('document.querySelectorAll("#nav-panel .nav-file").length > 0', 3000);
    check('深层当前文件自动高亮', await waitFor(`document.querySelector('#nav-panel .nav-file.is-active')?.getAttribute('href') === '/level1/level2/level3/level4/deep.md'`, 2000));
    check('深层祖先自动展开', await waitFor(`(() => { const rows = [...document.querySelectorAll('#nav-panel .nav-dir > .nav-row')]; return ['level1', 'level2', 'level3', 'level4'].every((name) => rows.find((b) => b.textContent.trim() === name)?.getAttribute('aria-expanded') === 'true'); })()`, 2000));
    check('脊柱不触发逐级请求', (await evaluate(`performance.getEntriesByType('resource').every((entry) => !entry.name.includes('/_nav?') || !entry.name.includes('dir='))`)) === true);
    await evaluate('document.getElementById("nav-close").click()');
    await goto('/single.md');
    check('无标题时不显示 TOC' , await waitFor('document.getElementById("toc-rail")?.hidden === true && document.getElementById("toc-slot")?.hidden === true', 2000));
    check('无标题时正文单列', (await evaluate('getComputedStyle(document.getElementById("shell")).gridTemplateColumns.split(" ").length')) === 1);
    await goto('/page.md');
    await scrollContentTo(500);
    await sleep(250);
    check('顶栏 sticky', (await evaluate('Math.round(document.querySelector(".topbar").getBoundingClientRect().top)')) === 12);
    check('TOC 细轨 sticky', (await evaluate('(() => { const rail = document.querySelector(".toc-rail").getBoundingClientRect().top; const shell = document.getElementById("shell").getBoundingClientRect().top; return Math.round(rail) === Math.round(shell); })()')) === true);
    await page.send('Emulation.setDeviceMetricsOverride', { width: 1000, height: 320, deviceScaleFactor: 1, mobile: false });
    await goto('/page.md');
    check('1000 单列', (await evaluate('getComputedStyle(document.getElementById("shell")).gridTemplateColumns.split(" ").length')) === 1);
    check('1000 细轨隐藏', (await evaluate('getComputedStyle(document.querySelector(".toc-rail")).display')) === 'none');
    check('1000 内联目录', (await evaluate('getComputedStyle(document.querySelector(".toc-inline")).display')) !== 'none');
    check('1000 无横向溢出', (await evaluate('document.documentElement.scrollWidth <= innerWidth + 1')) === true);
    await page.send('Emulation.setDeviceMetricsOverride', { width: 1200, height: 900, deviceScaleFactor: 1, mobile: false });

    console.log('== chunked source ==');
    await goto('/plain.txt');
    check('无语言源码不自动高亮', (await evaluate('document.querySelectorAll("pre code.hljs").length')) === 0);
    await goto('/small.rs');
    check('小源码按语言高亮', await waitFor('document.querySelectorAll(".source .code code.hljs span").length > 0', 3000));
    await goto('/small.rs#L3');
    check('小源码行锚点高亮', await waitFor('document.querySelector(".source .gutter a.target") !== null', 3000));
    const smallTarget = await evaluate(`(() => {
      const overlay = document.querySelector('.source-target-line');
      const anchor = document.getElementById('L3');
      return { overlay: Boolean(overlay), target: anchor?.classList.contains('target') === true };
    })()`);
    check('小源码有目标行底色', smallTarget.overlay && smallTarget.target, JSON.stringify(smallTarget));    const smallSource = await evaluate(`(() => {
      const gutter = document.querySelector('.source .gutter');
      const code = document.querySelector('.source .code code');
      const anchors = [...(gutter?.querySelectorAll('a') || [])];
      return {
        last: anchors.at(-1)?.textContent,
        lines: code ? code.textContent.replace(/\\n$/, '').split('\\n').length : 0,
        gutterLineHeight: gutter ? getComputedStyle(gutter).lineHeight : '',
        codeLineHeight: code ? getComputedStyle(code).lineHeight : '',
        gutterFont: gutter ? getComputedStyle(gutter).fontFamily : '',
        codeFont: code ? getComputedStyle(code).fontFamily : '',
      };
    })()`);
    check('行号行高与代码一致', smallSource.gutterLineHeight === smallSource.codeLineHeight, JSON.stringify(smallSource));
    check('小源码行号与代码同用 Roboto Mono', smallSource.gutterFont.includes('Roboto Mono') && smallSource.gutterFont === smallSource.codeFont, JSON.stringify(smallSource));
    check('末行也有行号', smallSource.lines > 0 && String(smallSource.lines) === smallSource.last, JSON.stringify(smallSource));
    await goto('/page.md?raw=1');
    const mdSource = await evaluate(`(() => {
      const spans = [...document.querySelectorAll('.source .code code .hljs-emphasis, .source .code code .hljs-strong')];
      const bold = [...document.querySelectorAll('.source .code code .hljs-strong')].some((el) => el.textContent.includes('粗体'));
      const wrap = document.querySelector('.source-wrap').getBoundingClientRect();
      const minimap = document.querySelector('.minimap').getBoundingClientRect();
      return {
        multiline: spans.filter((el) => (el.textContent || '').includes('\\n')).length,
        bold,
        wrapRight: Math.round(wrap.right),
        minimapLeft: Math.round(minimap.left),
      };
    })()`);
    check('Markdown 源码高亮不跨行', mdSource.multiline === 0, JSON.stringify(mdSource));
    check('Markdown 粗体按行识别', mdSource.bold === true, JSON.stringify(mdSource));
    check('源码内容止于缩略图左侧', mdSource.wrapRight <= mdSource.minimapLeft, JSON.stringify(mdSource));
    await goto('/big.txt');
    check('源码全文分块容器', (await evaluate('document.querySelectorAll(".source-chunked .source-chunk").length')) === 31);
    check('源码页挂载 minimap 岛', await waitFor('window.__miradorIslands?.mounted.includes("minimap")', 3000));
    const minimap = await evaluate(`(() => {
      const host = document.querySelector('.minimap');
      const canvas = host?.querySelector('canvas');
      const view = host?.querySelector('.minimap-view');
      return host && canvas && view ? {
        width: Math.round(host.getBoundingClientRect().width),
        height: Math.round(host.getBoundingClientRect().height),
        drawn: canvas.width > 0 && canvas.height > 0,
        viewHeight: parseFloat(view.style.height) || 0,
        lines: Number(host.dataset.lines),
        windowStart: Number(host.dataset.windowStart),
        nativeScrollbar: getComputedStyle(document.querySelector('.content-card')).scrollbarWidth,
        rail: (() => {
          const rail = document.querySelector('.card-scrollbar');
          if (!rail) return null;
          const rect = rail.getBoundingClientRect();
          const card = document.querySelector('.content-card').getBoundingClientRect();
          const head = document.querySelector('.island-head').getBoundingClientRect();
          return {
            top: Math.round(rect.top),
            bottom: Math.round(rect.bottom),
            headBottom: Math.round(head.bottom),
            cardBottom: Math.round(card.bottom),
            opacity: getComputedStyle(rail).opacity,
          };
        })(),
      } : null;
    })()`);
    check('minimap 有图形与视口框', minimap !== null && minimap.width === 120 && minimap.height > 100 && minimap.drawn && minimap.viewHeight > 0, JSON.stringify(minimap));
    check('minimap 按完整行数创建', minimap.lines === 15001, JSON.stringify(minimap));
    check('minimap 从第一行开始', minimap.windowStart === 0, JSON.stringify(minimap));
    check(
      '滚动条在正文区内',
      minimap.nativeScrollbar === 'none' &&
        minimap.rail !== null &&
        minimap.rail.top >= minimap.rail.headBottom - 1 &&
        minimap.rail.bottom <= minimap.rail.cardBottom - 6,
      JSON.stringify(minimap),
    );
    check('滚动条默认隐藏', minimap.rail?.opacity === '0', JSON.stringify(minimap));
    const minimapBounds = await evaluate(`(() => {
      const host = document.querySelector('.minimap').getBoundingClientRect();
      const head = document.querySelector('.island-head').getBoundingClientRect();
      return { hostTop: Math.round(host.top), headBottom: Math.round(head.bottom) };
    })()`);
    check('minimap 不覆盖页头', minimapBounds.hostTop >= minimapBounds.headBottom - 1, JSON.stringify(minimapBounds));
    const minimapInside = await evaluate(`(() => {
      const host = document.querySelector('.minimap').getBoundingClientRect();
      const card = document.querySelector('.content-card').getBoundingClientRect();
      return {
        hostLeft: Math.round(host.left),
        hostRight: Math.round(host.right),
        hostBottom: Math.round(host.bottom),
        cardLeft: Math.round(card.left),
        cardRight: Math.round(card.right),
        cardBottom: Math.round(card.bottom),
      };
    })()`);
    check(
      'minimap 不超出主岛',
      minimapInside.hostLeft >= minimapInside.cardLeft &&
        minimapInside.hostRight <= minimapInside.cardRight - 6 &&
        minimapInside.hostBottom <= minimapInside.cardBottom - 6,
      JSON.stringify(minimapInside),
    );
    const totopGap = await evaluate(`(() => {
      const totop = document.querySelector('.totop')?.getBoundingClientRect();
      const minimap = document.querySelector('.minimap')?.getBoundingClientRect();
      return totop && minimap ? { totopRight: Math.round(totop.right), minimapLeft: Math.round(minimap.left) } : null;
    })()`);
    check('回顶按钮让开 minimap', totopGap !== null && totopGap.totopRight <= totopGap.minimapLeft - 12 && totopGap.totopRight >= totopGap.minimapLeft - 16, JSON.stringify(totopGap));
    const findAvoidsMinimap = await evaluate(`(() => {
      document.getElementById('find-open')?.click();
      const panel = document.querySelector('.find-panel')?.getBoundingClientRect();
      const minimap = document.querySelector('.minimap')?.getBoundingClientRect();
      document.querySelector('.find-close')?.click();
      return panel && minimap ? { panelRight: Math.round(panel.right), minimapLeft: Math.round(minimap.left) } : null;
    })()`);
    check('查找框让开 minimap', findAvoidsMinimap !== null && findAvoidsMinimap.panelRight <= findAvoidsMinimap.minimapLeft - 12 && findAvoidsMinimap.panelRight >= findAvoidsMinimap.minimapLeft - 16, JSON.stringify(findAvoidsMinimap));
    await evaluate('document.querySelector(".content-card").scrollTop = 2000');
    await sleep(150);
    const minimapMoved = await evaluate('parseFloat(document.querySelector(".minimap-view").style.top)');
    check('minimap 视口跟随滚动', minimapMoved > 0, String(minimapMoved));
    const minimapJump = await evaluate(`(() => {
      const host = document.querySelector('.minimap');
      const rect = host.getBoundingClientRect();
      const card = document.querySelector('.content-card');
      const before = card.scrollTop;
      host.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, button: 0, pointerId: 1, clientX: rect.left + 10, clientY: rect.top + rect.height * 0.8 }));
      return { before, after: card.scrollTop, max: card.scrollHeight - card.clientHeight };
    })()`);
    check('minimap 点击跳转', minimapJump.after > minimapJump.before && minimapJump.after > minimapJump.max * 0.6, JSON.stringify(minimapJump));
    const fullView = await evaluate(`(() => {
      const host = document.querySelector('.minimap');
      const card = document.querySelector('.content-card');
      card.scrollTop = 2000;
      return { start: Number(host.dataset.windowStart), lines: Number(host.dataset.lines) };
    })()`);
    await sleep(200);
    const shiftedStart = await evaluate('Number(document.querySelector(".minimap").dataset.windowStart)');
    check('minimap 窗口随滚动移动', shiftedStart > 0 && shiftedStart < 200 && fullView.lines === 15001, JSON.stringify({ ...fullView, shiftedStart }));
    check(
      '滚动条滚动时显示',
      await waitFor(`(() => {
        const rail = document.querySelector('.card-scrollbar');
        return getComputedStyle(rail).opacity === '1' && rail.classList.contains('is-scrolling');
      })()`, 2000),
    );
    const minimapDrag = await evaluate(`(() => {
      const host = document.querySelector('.minimap');
      const view = document.querySelector('.minimap-view');
      const card = document.querySelector('.content-card');
      const hostRect = host.getBoundingClientRect();
      const viewRect = view.getBoundingClientRect();
      const before = card.scrollTop;
      host.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, button: 0, pointerId: 2, clientX: hostRect.left + 10, clientY: viewRect.top + 10 }));
      host.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerId: 2, clientX: hostRect.left + 10, clientY: Math.max(hostRect.top + 2, viewRect.top - 80) }));
      host.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 2, clientX: hostRect.left + 10, clientY: Math.max(hostRect.top + 2, viewRect.top - 80) }));
      return { before, after: card.scrollTop };
    })()`);
    check('minimap 拖动定位', minimapDrag.after < minimapDrag.before, JSON.stringify(minimapDrag));
    const railDrag = await evaluate(`(() => {
      const rail = document.querySelector('.card-scrollbar');
      const card = document.querySelector('.content-card');
      const rect = rail.getBoundingClientRect();
      card.scrollTop = (card.scrollHeight - card.clientHeight) * 0.8;
      const before = card.scrollTop;
      rail.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, button: 0, pointerId: 3, clientX: rect.left + 5, clientY: rect.top + rect.height * 0.8 }));
      rail.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerId: 3, clientX: rect.left + 5, clientY: rect.top + rect.height * 0.3 }));
      rail.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 3, clientX: rect.left + 5, clientY: rect.top + rect.height * 0.3 }));
      return { before, after: card.scrollTop };
    })()`);
    check('滚动条拖动定位', railDrag.after < railDrag.before, JSON.stringify(railDrag));
    await goto('/small.rs');
    await waitFor('document.querySelectorAll(".source .code code.hljs span").length > 0', 3000);
    await sleep(350);
    const minimapColors = await evaluate(`(() => {
      const canvas = document.querySelector('.minimap canvas');
      const context = canvas.getContext('2d');
      const data = context.getImageData(0, 0, canvas.width, canvas.height).data;
      const colors = new Set();
      for (let i = 0; i < data.length; i += 4) {
        if (data[i + 3] === 0) continue;
        colors.add(data[i] + ',' + data[i + 1] + ',' + data[i + 2]);
      }
      return { colors: colors.size };
    })()`);
    check('minimap 使用语法颜色', minimapColors.colors >= 4, JSON.stringify(minimapColors));
    const dprBefore = await evaluate(`(() => {
      const canvas = document.querySelector('.minimap canvas');
      return { width: canvas.width, client: canvas.clientWidth, dpr: devicePixelRatio };
    })()`);
    await page.send('Emulation.setDeviceMetricsOverride', {
      width: 1200, height: 320, deviceScaleFactor: 2, mobile: false,
    });
    await sleep(250);
    const dprAfter = await evaluate(`(() => {
      const canvas = document.querySelector('.minimap canvas');
      return { width: canvas.width, client: canvas.clientWidth, dpr: devicePixelRatio };
    })()`);
    check(
      'minimap dpr 变化重建画布',
      dprBefore.dpr === 1 && dprAfter.dpr === 2 && dprAfter.width === Math.round(dprAfter.client * 2),
      JSON.stringify({ dprBefore, dprAfter }),
    );
    await page.send('Emulation.setDeviceMetricsOverride', {
      width: 1200, height: 320, deviceScaleFactor: 1, mobile: false,
    });
    await sleep(150);
    await goto('/page.md?raw=1');
    const schemeHash = () => evaluate(`(() => {
      const canvas = document.querySelector('.minimap canvas');
      if (!canvas) return 0;
      const data = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
      let hash = 0;
      for (let i = 0; i < data.length; i += 97) hash = (hash * 31 + data[i]) | 0;
      return hash;
    })()`);
    const schemeBefore = await schemeHash();
    await page.send('Emulation.setEmulatedMedia', {
      features: [{ name: 'prefers-color-scheme', value: 'dark' }],
    });
    await sleep(300);
    const schemeAfter = await schemeHash();
    check('minimap 跟随系统明暗重绘', schemeBefore !== schemeAfter, JSON.stringify({ schemeBefore, schemeAfter }));
    await page.send('Emulation.setEmulatedMedia', { features: [] });
    const chunkedStarted = Date.now();
    await goto('/big.txt');
    await waitFor('document.querySelector(".source-chunk") !== null', 3000);
    const sourceCard = await evaluate(`(() => {
      const card = document.querySelector('.content-card');
      const gutter = document.querySelector('.source-chunk .gutter');
      const style = getComputedStyle(gutter);
      return {
        shadow: getComputedStyle(card).boxShadow,
        fontSize: style.fontSize,
        border: style.borderRightWidth,
        position: style.position,
        fontFamily: style.fontFamily,
      };
    })()`);
    check('源码页主岛无阴影', sourceCard.shadow === 'none', JSON.stringify(sourceCard));
    check('行号 12px 且无分隔线', sourceCard.fontSize === '12px' && sourceCard.border === '0px', JSON.stringify(sourceCard));
    check('大源码行号使用 Roboto Mono', sourceCard.fontFamily.includes('Roboto Mono'), JSON.stringify(sourceCard));
    check('行号列横向吸顶', sourceCard.position === 'sticky', JSON.stringify(sourceCard));
    check('源码页只挂 source 岛', await waitFor('window.__miradorIslands?.mounted.includes("source") && !window.__miradorIslands.mounted.includes("toc")', 3000));
    check('源码末行在页面内', (await evaluate('document.querySelector(".source-chunked")?.textContent.includes("line 15000")')) === true);
    check('源码全文提示', (await evaluate('document.querySelector(".source-note")?.textContent.includes("15001 行") && document.querySelector(".source-note")?.textContent.includes("加载完整内容")')) === true);
    check('源码提示无实现说明', (await evaluate('!document.querySelector(".source-note")?.textContent.includes("浏览器按可视区域")')) === true);
    check('源码分块按需绘制', (await evaluate('getComputedStyle(document.querySelector(".source-chunk")).contentVisibility')) === 'auto');
    check('源码分块加载 < 3000ms', Date.now() - chunkedStarted < 3000);
    const noReplaceChildren = await page.send('Page.addScriptToEvaluateOnNewDocument', {
      source: 'delete Element.prototype.replaceChildren;',
    });
    await goto('/big.txt');
    check(
      '缺 replaceChildren 仍有行号',
      await waitFor('document.querySelector(".source-chunk .gutter a")?.textContent === "1"', 3000),
    );
    await page.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: noReplaceChildren.identifier });
    const degradedApis = await page.send('Page.addScriptToEvaluateOnNewDocument', {
      source: `delete Element.prototype.replaceChildren;
        delete window.ResizeObserver;
        delete window.IntersectionObserver;
        delete window.requestIdleCallback;
        delete HTMLDialogElement.prototype.showModal;
        try { Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true }); } catch (error) {}`,
    });
    await goto('/big.txt');
    check(
      '缺失可选 API 时源码页仍挂载',
      await waitFor('document.querySelector(".source-chunk .gutter a")?.textContent === "1" && window.__miradorIslands?.mounted.includes("source")', 3000),
    );
    check('缺失可选 API 时源码页无岛屿错误', (await evaluate('(window.__miradorIslands?.errors || []).length')) === 0);
    await goto('/page.md');
    check(
      '缺失可选 API 时文档页仍可用',
      await waitFor('window.__miradorIslands?.mounted.includes("toc") && document.querySelectorAll(".toc-link").length > 0', 3000),
    );
    check('缺失可选 API 时文档页无岛屿错误', (await evaluate('(window.__miradorIslands?.errors || []).length')) === 0);
    await page.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: degradedApis.identifier });
    await goto('/big.txt');
    await scrollContentToBottom();
    check('源码滚动到末行', await waitFor('!!document.getElementById("L15001")', 3000));
    await goto('/big.txt#L12000');
    check('源码行锚点', await waitFor('!!document.querySelector(".source-chunk .gutter a.target")', 3000));
    check('源码行高亮', (await evaluate('!!document.querySelector(".source-target-line")')) === true);
    check('源码锚点滚动', (await currentScrollTop()) > 0);
    await goto('/wide.txt');
    check('源码长行横向滚动', await waitFor('document.querySelector(".source-wrap").scrollWidth > document.querySelector(".source-wrap").clientWidth + 100', 3000));
    await goto('/big.rs');
    check('大源码按块着色', await waitFor('document.querySelectorAll(".source-chunk code.hljs").length > 0', 3000));
    check('大源码着色有界', (await evaluate('document.querySelectorAll(".source-chunk code.hljs").length')) < 10);
    const initialHighlights = await evaluate('document.querySelectorAll(".source-chunk code.hljs").length');
    const scrolledTo = await scrollContentToBottom();
    const afterScroll = await waitFor(
      `document.querySelectorAll(".source-chunk code.hljs").length > ${initialHighlights}`,
      4000,
    );
    check(
      '大源码滚动后继续着色',
      afterScroll,
      JSON.stringify({
        initialHighlights,
        scrolledTo,
        finalHighlights: await evaluate('document.querySelectorAll(".source-chunk code.hljs").length'),
        cardScroll: await currentScrollTop(),
        rendered: await evaluate('[...document.querySelectorAll(".source-chunk")].filter((c) => c.getBoundingClientRect().top < innerHeight + 500).length'),
      }),
    );
    check('大源码高亮队列清空', await waitFor('document.querySelectorAll(".source-chunk[data-highlight-queued]").length === 0', 4000));
    await goto('/large-single.js?raw=1');
    check('大单块源码不分块', (await evaluate('!document.querySelector(".source-chunked")')) === true);
    check(
      '大单块源码 Worker 高亮',
      await waitFor('document.querySelector(".source .code code.hljs") !== null', 4000),
    );
    check('大单块源码请求 Worker', requests.some((url) => url.includes('/_assets/hlworker.js')));
    await goto('/big.txt', liteBase);
    await waitFor('window.__miradorIslands?.mounted.includes("scrollbar")', 3000);
    const liteSource = await evaluate(`(() => {
      const wrap = document.querySelector('.source-wrap');
      const mounted = window.__miradorIslands?.mounted || [];
      return {
        lite: wrap?.getAttribute('data-source-lite'),
        bodyLite: document.body.dataset.sourceLite,
        highlightReq: performance.getEntriesByType('resource').some((entry) => entry.name.includes('/_assets/highlight.')),
        sourceMounted: mounted.includes('source'),
        minimapMounted: mounted.includes('minimap'),
        minimap: Boolean(document.querySelector('.minimap')),
        findOpen: Boolean(document.getElementById('find-open')),
        findPanel: Boolean(document.getElementById('find-panel')),
        anchors: document.querySelectorAll('.gutter a, #L1').length,
        notice: document.querySelector('.source-lite-notice')?.textContent || '',
      };
    })()`);
    check(
      '轻量源码已关闭高亮/minimap/查找/行锚点',
      liteSource.lite === '1' && liteSource.bodyLite === '1' &&
        liteSource.highlightReq === false && liteSource.sourceMounted === false &&
        liteSource.minimapMounted === false && liteSource.minimap === false &&
        liteSource.findOpen === false && liteSource.findPanel === false &&
        liteSource.anchors === 0 && liteSource.notice.includes('轻量源码模式'),
      JSON.stringify(liteSource),
    );
    const liteRail = await evaluate(`(() => {
      const rail = document.querySelector('.card-scrollbar');
      const card = document.querySelector('.content-card');
      const head = document.querySelector('.island-head');
      if (!rail || !card || !head) return null;
      const r = rail.getBoundingClientRect();
      return {
        native: getComputedStyle(card).scrollbarWidth,
        top: Math.round(r.top),
        bottom: Math.round(r.bottom),
        headBottom: Math.round(head.getBoundingClientRect().bottom),
        cardBottom: Math.round(card.getBoundingClientRect().bottom),
        opacity: getComputedStyle(rail).opacity,
      };
    })()`);
    check(
      '轻量源码滚动条在正文区内',
      liteRail !== null && liteRail.native === 'none' && liteRail.top >= liteRail.headBottom - 1 &&
        liteRail.bottom <= liteRail.cardBottom - 6 && liteRail.opacity === '0',
      JSON.stringify(liteRail),
    );
    await evaluate('document.querySelector(".content-card").scrollTop = 400');
    check(
      '轻量源码滚动条滚动时显示',
      await waitFor('getComputedStyle(document.querySelector(".card-scrollbar")).opacity === "1"', 2000),
    );
    await goto('/huge-code.md');
    check('超大代码块标记未高亮', await waitFor('document.querySelector(".code-block .lang")?.textContent.includes("高亮已关闭")', 3000));
    check('超大代码块不着色', (await evaluate('document.querySelectorAll(".code-block code.hljs").length')) === 0);
    await goto('/page.md');

    console.log('== search ==');
    await goto('/page.md');
    check('搜索岛已水合', await waitFor('window.__miradorIslands?.mounted.includes("search")', 3000));
    await evaluate('document.dispatchEvent(new KeyboardEvent("keydown", { key: "/", bubbles: true }))');
    check('搜索快捷键打开', await waitFor('document.getElementById("search-pop")?.hidden === false', 2000));
    await evaluate('document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }))');
    check('搜索 Esc 关闭', await waitFor('document.getElementById("search-pop")?.hidden === true', 2000));
    await evaluate('document.getElementById("search-open").click()');
    check('搜索弹层打开', await waitFor('document.getElementById("search-pop")?.hidden === false', 2000));
    const searchHints = await evaluate('Array.from(document.querySelectorAll(".search-hint .kbd")).map((node) => node.textContent)');
    check('搜索键帽统一', searchHints.length === 2 && searchHints[0] === 'Enter' && searchHints[1] === 'Esc', JSON.stringify(searchHints));
    await evaluate('document.getElementById("search-input").focus()');
    await page.send('Input.insertText', { text: 'Probe' });
    await page.send('Input.dispatchKeyEvent', {
      type: 'keyDown', key: 'Enter', code: 'Enter', text: '\r', unmodifiedText: '\r',
      windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13,
    });
    await page.send('Input.dispatchKeyEvent', {
      type: 'keyUp', key: 'Enter', code: 'Enter',
      windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13,
    });
    check('搜索 Enter 提交', await waitFor('document.body?.dataset.page === "search"', 5000));
    check('搜索命中分组', (await evaluate('document.querySelectorAll(".result-group").length')) > 0);
    check('搜索词高亮', await waitFor('document.querySelectorAll(".hit-snippet mark").length > 0', 3000));
    const searchMarkStyle = await evaluate(`(() => {
      const mark = document.querySelector('.hit-snippet mark');
      const style = mark ? getComputedStyle(mark) : null;
      return { bg: style?.backgroundColor || '', color: style?.color || '' };
    })()`);
    check('搜索命中高亮统一使用 primary-container', searchMarkStyle.bg === 'rgb(221, 229, 240)' && searchMarkStyle.color === 'rgb(27, 39, 54)', JSON.stringify(searchMarkStyle));
    check('搜索页有独立表单', (await evaluate('!!document.querySelector(".search-page-form input")')) === true);
    check('搜索页面包屑完整', await crumbsComplete('.gap-crumb .crumbs', '搜索'));
    check('搜索页头显示查询', (await evaluate('document.querySelector(".search-head h1")?.textContent')) === '搜索 “Probe”');
    check('搜索页头结果徽标', (await evaluate('(() => { const text = document.querySelector(".search-head .page-meta")?.textContent || ""; return text.includes("个文件") && text.includes("条结果"); })()')) === true);
    check('搜索摘要用结果计数', (await evaluate(`(() => {
      const text = document.querySelector('.search-head .page-meta')?.textContent || '';
      return text.includes('条结果') && !text.includes('命中') && !text.includes('实时扫描');
    })()`)) === true);
    check('搜索无命中字样', (await evaluate('!document.body.innerText.includes("命中")')) === true);
    check('搜索无文件名命中行', (await evaluate('!document.body.innerText.includes("文件名命中")')) === true);
    const groupHref = await evaluate(`document.querySelector('.result-group .result-head')?.getAttribute('href')`);
    check('文件标题整行链接', groupHref === '/page.md', groupHref);
    check('搜索结果无源码行入口', (await evaluate('!document.body.innerText.includes("源码 Ln")')) === true);
    check('搜索结果无打开文档', (await evaluate('!document.body.innerText.includes("打开文档")')) === true);
    check('搜索页 H1 无下划线', (await evaluate('getComputedStyle(document.querySelector(".search-head h1")).borderBottomWidth')) === '0px');
    const searchGeom = await evaluate(`(() => {
      const cardEl = document.querySelector('.content-card');
      const card = cardEl.getBoundingClientRect();
      const head = document.querySelector('.search-head').getBoundingClientRect();
      const title = document.querySelector('.search-head h1').getBoundingClientRect();
      const form = document.querySelector('.search-page-form').getBoundingClientRect();
      return { cardX: card.x, cardRight: card.x + cardEl.clientLeft + cardEl.clientWidth, headX: head.x, headRight: head.right, titleX: title.x, formX: form.x, formRight: form.right };
    })()`);
    check('搜索页头平铺', Math.round(searchGeom.titleX - searchGeom.headX) <= 32 && Math.abs(searchGeom.headX - searchGeom.cardX) <= 2 && Math.abs(searchGeom.headRight - searchGeom.cardRight) <= 2, JSON.stringify(searchGeom));
    check('搜索页头表单在右侧', searchGeom.formX > searchGeom.titleX && searchGeom.formRight >= searchGeom.headRight - 40, JSON.stringify(searchGeom));
    await waitFor('document.querySelector(".card-scrollbar") !== null', 3000);
    const searchRail = await evaluate(`(() => {
      const rail = document.querySelector('.card-scrollbar');
      const card = document.querySelector('.content-card');
      if (!rail) return null;
      const r = rail.getBoundingClientRect();
      const c = card.getBoundingClientRect();
      return { native: getComputedStyle(card).scrollbarWidth, top: Math.round(r.top), bottom: Math.round(r.bottom), cardTop: Math.round(c.top), cardBottom: Math.round(c.bottom) };
    })()`);
    check(
      '搜索页滚动条在岛内',
      searchRail !== null && searchRail.native === 'none' && searchRail.top >= searchRail.cardTop + 4 && searchRail.bottom <= searchRail.cardBottom - 6,
      JSON.stringify(searchRail),
    );
    const docHit = await evaluate(`(() => {
      const link = document.querySelector('.result-group .hit[href*="#L"]');
      return link ? link.getAttribute('href') : null;
    })()`);
    check('Markdown 命中行是链接', /^\/page\.md#L\d+$/.test(docHit || ''), docHit);
    await goto(`/search?__mirador=search&q=${encodeURIComponent('末尾段落')}`);
    const lateHit = await evaluate(`(() => {
      const link = document.querySelector('.result-group .hit[href*="#L"]');
      return link ? link.getAttribute('href') : null;
    })()`);
    check('Markdown 后段行链接', /^\/page\.md#L\d+$/.test(lateHit || ''), lateHit);
    await goto(lateHit || '/page.md');
    check('渲染页行定位高亮', await waitFor('!!document.querySelector(".line-target")', 2000));
    check('渲染页滚动到命中行', (await currentScrollTop()) > 0);
    await goto('/search?__mirador=search&q=' + encodeURIComponent('第 60 段'));
    const midHit = await evaluate(`(() => {
      const link = document.querySelector('.result-group .hit[href*="#L"]');
      return link ? link.getAttribute('href') : null;
    })()`);
    await goto(midHit || '/page.md');
    check('搜索结果跳到 Markdown 行', await waitFor('!!document.querySelector(".line-target")', 2000));
    const jumpLine = Number.parseInt((midHit || '').split('#L')[1] || '0', 10);
    const jumpPos = await evaluate(`(() => {
      const target = document.querySelector('.line-target');
      const anchor = document.getElementById('L${jumpLine}');
      const head = document.querySelector('.island-head');
      return target && head ? {
        target: Math.round((anchor || target).getBoundingClientRect().top),
        block: Math.round(target.getBoundingClientRect().top),
        anchor: Boolean(anchor),
        headBottom: Math.round(head.getBoundingClientRect().bottom),
      } : null;
    })()`);
    check(
      '行定位停在页头下方',
      jumpPos !== null && jumpPos.anchor === true && jumpPos.target >= jumpPos.headBottom + 4 && jumpPos.target <= jumpPos.headBottom + 20,
      JSON.stringify(jumpPos),
    );
    await goto('/page.md');
    check('Markdown 代码行锚点', await waitFor('document.querySelector("pre code .src-line") !== null', 3000));
    await goto('/search?__mirador=search&q=plain');
    const textHit = await evaluate(`(() => {
      const group = Array.from(document.querySelectorAll('.result-group')).find((node) => node.textContent.includes('plain.txt'));
      const link = group?.querySelector('.hit[href*="#L"]');
      return link ? { text: link.textContent, href: link.getAttribute('href') } : null;
    })()`);
    check('文本命中行可点击', /^\/plain\.txt#L\d+$/.test(textHit?.href || '') && !textHit?.text.includes('打开'), JSON.stringify(textHit));
    await page.send('Emulation.setDeviceMetricsOverride', { width: 800, height: 600, deviceScaleFactor: 1, mobile: false });
    await goto('/page.md');
    await evaluate('document.getElementById("search-open").click()');
    check('窄屏搜索直达搜索页', await waitFor('document.body?.dataset.page === "search"', 5000));
    check('窄屏搜索页头紧凑', (await evaluate(`(() => {
      const title = document.querySelector('.search-head h1').getBoundingClientRect();
      const form = document.querySelector('.search-page-form').getBoundingClientRect();
      return form.top - title.bottom < 80;
    })()`)) === true);
    await page.send('Emulation.setDeviceMetricsOverride', { width: 1200, height: 320, deviceScaleFactor: 1, mobile: false });

    console.log('== encodings ==');
    await goto('/gbk.md');
    check('GBK Markdown 文本', (await evaluate('document.querySelector("article.markdown-body h1")?.textContent')) === '中文标题');
    check('GBK Markdown 标签', (await evaluate('document.querySelector(".island-meta")?.textContent'))?.includes('GBK') === true);
    await goto('/gbk.txt');
    check('GBK 源码文本', (await evaluate('document.querySelector(".source code")?.textContent'))?.includes('编码测试 GBK 文本') === true);
    check('GBK 源码编码标签', (await evaluate('document.querySelector(".source-encoding")?.textContent')) === 'GBK');
    await goto('/utf16le.txt');
    check('UTF-16 源码文本', (await evaluate('document.querySelector(".source code")?.textContent'))?.includes('UTF-16LE 文本') === true);
    check('UTF-16 编码标签', (await evaluate('document.querySelector(".source-encoding")?.textContent')) === 'UTF-16LE BOM');
    await goto(`/search?__mirador=search&q=${encodeURIComponent('中文')}`);
    check('GBK 搜索命中', (await evaluate('document.querySelector(".result-group .hit")?.getAttribute("href")')) === '/gbk.md#L1');

    console.log('== directory and raw pages ==');
    await goto('/');
    const align = await evaluate(`(() => {
      const rects = (selector) => [...document.querySelectorAll(selector)].map((el) => Math.round(el.getBoundingClientRect().x));
      const width = (selector) => [...document.querySelectorAll(selector)].map((el) => Math.round(el.getBoundingClientRect().width));
      const sizes = rects('.dir-row .meta-size');
      const times = rects('.dir-row .meta-time');
      const actions = width('.dir-row .row-actions');
      const targetSizes = [...document.querySelectorAll('.dir-row .row-actions > .dl:not(.more-btn)')].map((el) => Math.round(el.getBoundingClientRect().width));
      return {
        sizes, times, actions, targetSizes,
        sizesAligned: sizes.length > 1 && sizes.every((x) => x === sizes[0]),
        timesAligned: times.length > 1 && times.every((x) => x === times[0]),
        actionsAligned: actions.length > 1 && actions.every((x) => x === actions[0]),
        targetsBig: targetSizes.length > 0 && targetSizes.every((x) => x >= 36),
      };
    })()`);
    check('目录大小列对齐', align.sizesAligned, JSON.stringify(align));
    check('目录时间列对齐', align.timesAligned, JSON.stringify(align));
    check('目录操作列等宽', align.actionsAligned, JSON.stringify(align));
    check('目录操作点击区足够大', align.targetsBig, JSON.stringify(align));
    check('文件夹有打包下载入口', (await evaluate('!!document.querySelector(".dir-row a[data-zip]")')) === true);
    check('文件夹下载 hover 只有下载', (await evaluate('document.querySelector(".dir-row a[data-zip]")?.getAttribute("data-tip")')) === '下载');
    check('目录页不加载 highlight.js', (await evaluate(`!document.querySelector('script[src*="/_assets/highlight.js"]')`)) === true);

    console.log('== file type icons ==');
    await goto('/icon-test/');
    const iconRows = await evaluate(`(() => [...document.querySelectorAll('.dir-row[data-file]')].map((row) => {
      const svg = row.querySelector('.file-icon svg');
      const box = row.querySelector('.file-icon');
      const painted = svg?.querySelector('[fill]:not([fill="none"])');
      const fontIcon = svg ? null : row.querySelector('.file-icon .icon.material-symbols-rounded');
      const mark = svg || fontIcon;
      return {
        file: row.dataset.file,
        cls: mark?.getAttribute('class') || '',
        icon: fontIcon?.dataset.icon || '',
        boxCls: box?.className || '',
        fill: painted ? getComputedStyle(painted).fill : (fontIcon ? 'font' : ''),
        bg: box ? getComputedStyle(box).backgroundColor : '',
        fg: box ? getComputedStyle(box).color : '',
        box: Math.round(mark?.getBoundingClientRect().width || 0),
        external: Boolean(svg?.querySelector('image, script')),
        source: Boolean(row.querySelector('a[href*="?raw=1"]')),
        media: row.dataset.media || '',
      };
    }))()`);
    const expectedIcons = {
      'note.md': 'markdown',
      'data.json': 'json',
      'app.mjs': 'javascript',
      'app.ts': 'typescript',
      'script.py': 'python',
      'main.go': 'go',
      'lib.rs': 'rust',
      'Main.java': 'java',
      'Main.kt': 'kotlin',
      'base.c': 'c',
      'base.cpp': 'cpp',
      'Program.cs': 'csharp',
      'app.rb': 'ruby',
      'index.php': 'php',
      'tool.lua': 'lua',
      'run.sh': 'console',
      'page.html': 'html',
      'site.css': 'css',
      'site.scss': 'sass',
      'theme.less': 'less',
      'data.xml': 'xml',
      'config.yml': 'yaml',
      'Cargo.toml': 'toml',
      'settings.ini': 'settings',
      'Dockerfile': 'docker',
      'Makefile': 'makefile',
      'archive.zip': 'zip',
      'library.jar': 'jar',
      'book.epub': 'epub',
      'report.pdf': 'pdf',
      'UPPER.PDF': 'pdf',
      'letter.docx': 'word',
      'slides.pptx': 'powerpoint',
      'sheet.xlsx': 'table',
      'photo.png': 'image',
      'diagram.svg': 'svg',
      'song.mp3': 'audio',
      'clip.mp4': 'video',
      'font.woff2': 'font',
      'notes.txt': 'document',
      'schema.sql': 'database',
    };
    const byFile = Object.fromEntries(iconRows.map((row) => [row.file, row]));
    const wrongIcons = Object.entries(expectedIcons).filter(([file, icon]) => {
      const row = byFile[file];
      return !row || !row.cls.split(/\s+/).includes(`file-type-icon-${icon}`) || row.box !== 22;
    });
    check('代表后缀显示对应类型图标', wrongIcons.length === 0 && Object.entries(expectedIcons).every(([file, icon]) => byFile[file]?.cls.includes(`file-type-icon-${icon}`)), JSON.stringify(wrongIcons));
    const tileBg = byFile['note.md']?.bg;
    const tileFg = byFile['note.md']?.fg;
    const wrongTiles = iconRows.filter((row) => row.bg !== tileBg || row.fg !== tileFg);
    check('文件图标使用统一中性容器', tileBg === 'rgb(224, 227, 232)' && Boolean(tileFg) && wrongTiles.length === 0, JSON.stringify({ tileBg, tileFg, wrongTiles }));
    check('类型图标内联无外链且保留填充色', iconRows.filter((row) => expectedIcons[row.file]).every((row) => !row.external && row.fill !== '' && row.fill !== 'none' && row.fill !== 'rgba(0, 0, 0, 0)'), JSON.stringify(iconRows.filter((row) => expectedIcons[row.file] && (row.external || row.fill === '' || row.fill === 'none'))));
    check('未知与无后缀回退通用图标', ['unknown.xyz', 'README'].every((file) => {
      const row = byFile[file];
      return row && row.cls.split(/\s+/).includes('icon') && row.icon === 'draft' && !row.cls.includes('file-type-icon') && row.box === 22;
    }), JSON.stringify([byFile['unknown.xyz'], byFile['README']]));
    check('类型图标保留目录行行为', byFile['page.html']?.source === true && byFile['photo.png']?.media === 'image' && byFile['clip.mp4']?.media === 'video' && byFile['song.mp3']?.media === 'audio');
    const folderIcon = await evaluate(`(() => {
      const row = document.querySelector('.dir-row[data-kind="dir"]');
      const icon = row?.querySelector('.file-icon');
      const svg = icon?.querySelector('svg');
      const symbol = icon?.querySelector('.icon.material-symbols-rounded');
      return { folder: icon?.classList.contains('folder'), symbol: symbol?.dataset.icon, colored: Boolean(svg), link: Boolean(row?.querySelector('a[data-zip]')), bg: getComputedStyle(icon).backgroundColor, fg: getComputedStyle(icon).color };
    })()`);
    check('文件夹图标保持线性样式', folderIcon.folder === true && folderIcon.symbol === 'folder' && folderIcon.colored === false && folderIcon.link === true, JSON.stringify(folderIcon));
    check('文件夹与文件图标共用中性容器', folderIcon.bg === tileBg && folderIcon.fg === tileFg, JSON.stringify({ folderIcon, tileBg, tileFg }));
    const darkIcon = await evaluate(`(() => {
      document.documentElement.dataset.theme = 'dark';
      const row = document.querySelector('.dir-row[data-file="lib.rs"]');
      const path = row.querySelector('.file-icon svg [fill]:not([fill="none"])');
      const box = row.querySelector('.file-icon');
      const result = { fill: getComputedStyle(path).fill, bg: getComputedStyle(box).backgroundColor };
      document.documentElement.dataset.theme = 'light';
      return result;
    })()`);
    check('深色主题保留中性图标对比', darkIcon.bg === 'rgb(52, 56, 64)' && darkIcon.fill !== 'none' && darkIcon.fill !== 'rgba(0, 0, 0, 0)' && darkIcon.fill !== darkIcon.bg, JSON.stringify(darkIcon));

    console.log('== directory header and sorting ==');
    await goto('/sort-test/');
    const dirSortNames = () => evaluate(`[...document.querySelectorAll('.dir-list > .dir-row .nm')].map((node) => node.textContent)`);
    const sameOrder = (actual, expected) => JSON.stringify(actual) === JSON.stringify(expected);
    const headState = await evaluate(`(() => {
      const head = document.querySelector('.dir-head');
      if (!head) return null;
      const text = head.textContent.replace(/\\s+/g, ' ').trim();
      const sortable = [...head.querySelectorAll('.dir-sort')].map((button) => button.dataset.sort);
      const rowSize = document.querySelector('.dir-row .meta-size')?.getBoundingClientRect();
      const headSize = head.querySelector('.head-size')?.getBoundingClientRect();
      const rowTime = document.querySelector('.dir-row .meta-time')?.getBoundingClientRect();
      const headTime = head.querySelector('.head-time')?.getBoundingClientRect();
      return {
        text,
        sortable,
        sizeAligned: Boolean(rowSize && headSize) && Math.abs(rowSize.right - headSize.right) <= 1,
        timeAligned: Boolean(rowTime && headTime) && Math.abs(rowTime.right - headTime.right) <= 1,
        ariaSorts: [...head.querySelectorAll('[aria-sort]')].map((el) => el.getAttribute('aria-sort')),
        activeSortMarks: [...head.querySelectorAll('.head-col')].filter((col) => {
          const mark = col.querySelector('.sort-mark');
          return mark && getComputedStyle(mark, '::after').content !== 'none';
        }).length,
      };
    })()`);
    check('目录有表头', Boolean(headState) && ['名称', '大小', '修改时间', '操作'].every((label) => headState.text.includes(label)), JSON.stringify(headState));
    check('表头可按名称/大小/时间排序', sameOrder(headState?.sortable, ['name', 'size', 'time']), JSON.stringify(headState));
    check('表头列与目录行对齐', headState?.sizeAligned === true && headState?.timeAligned === true, JSON.stringify(headState));
    check(
      '默认名称升序但表头无选中态',
      sameOrder(headState?.ariaSorts, ['none', 'none', 'none']) && headState?.activeSortMarks === 0,
      JSON.stringify(headState),
    );
    check('日期与大小列使用等宽数字', (await evaluate(`(() => {
      const time = getComputedStyle(document.querySelector('.dir-row .meta-time')).fontVariantNumeric;
      const size = getComputedStyle(document.querySelector('.dir-row .meta-size')).fontVariantNumeric;
      return time === 'tabular-nums' && size === 'tabular-nums';
    })()`)) === true);
    const folderMeta = await evaluate(`(() => [...document.querySelectorAll('.dir-row[data-kind="dir"]')].map((row) => ({
      name: row.querySelector('.nm')?.textContent,
      size: row.querySelector('.meta-size')?.textContent,
      time: row.querySelector('.meta-time')?.textContent,
    })))()`);
    check(
      '文件夹行显示时间',
      folderMeta.length === 2 && folderMeta.every((item) => /\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(item.time || '') && item.size === '—'),
      JSON.stringify(folderMeta),
    );
    const defaultOrder = await dirSortNames();
    check('目录默认按名称排序', sameOrder(defaultOrder, ['alpha-folder', 'beta-folder', 'a-small.txt', 'b-large.txt', 'c-medium.txt']), JSON.stringify(defaultOrder));
    await evaluate('document.querySelector(".dir-head [data-sort=\\"size\\"]").click()');
    const sizeAsc = await dirSortNames();
    check('按大小升序', sameOrder(sizeAsc, ['alpha-folder', 'beta-folder', 'a-small.txt', 'c-medium.txt', 'b-large.txt']), JSON.stringify(sizeAsc));
    check('表头显示大小升序', (await evaluate('document.querySelector(".dir-head .head-size")?.getAttribute("aria-sort")')) === 'ascending');
    await evaluate('document.querySelector(".dir-head [data-sort=\\"size\\"]").click()');
    const sizeDesc = await dirSortNames();
    check('按大小降序', sameOrder(sizeDesc, ['alpha-folder', 'beta-folder', 'b-large.txt', 'c-medium.txt', 'a-small.txt']), JSON.stringify(sizeDesc));
    check('表头显示大小降序', (await evaluate('document.querySelector(".dir-head .head-size")?.getAttribute("aria-sort")')) === 'descending');
    check('排序后表头仍在首位', (await evaluate('document.querySelector(".dir-list")?.firstElementChild?.classList.contains("dir-head")')) === true);
    await evaluate('document.querySelector(".dir-head [data-sort=\\"time\\"]").click()');
    const timeAsc = await dirSortNames();
    check('按时间升序', sameOrder(timeAsc, ['beta-folder', 'alpha-folder', 'b-large.txt', 'a-small.txt', 'c-medium.txt']), JSON.stringify(timeAsc));
    check('表头显示时间升序', (await evaluate('document.querySelector(".dir-head .head-time")?.getAttribute("aria-sort")')) === 'ascending');
    await evaluate('document.querySelector(".dir-head [data-sort=\\"time\\"]").click()');
    const timeDesc = await dirSortNames();
    check('按时间降序', sameOrder(timeDesc, ['alpha-folder', 'beta-folder', 'c-medium.txt', 'a-small.txt', 'b-large.txt']), JSON.stringify(timeDesc));
    check('表头显示时间降序', (await evaluate('document.querySelector(".dir-head .head-time")?.getAttribute("aria-sort")')) === 'descending');
    await evaluate('document.querySelector(".dir-head [data-sort=\\"name\\"]").click()');
    const nameAsc = await dirSortNames();
    check('按名称重新升序', sameOrder(nameAsc, ['alpha-folder', 'beta-folder', 'a-small.txt', 'b-large.txt', 'c-medium.txt']), JSON.stringify(nameAsc));
    check('非当前排序列状态清空', (await evaluate('document.querySelector(".dir-head .head-size")?.getAttribute("aria-sort")')) === 'none');
    await goto('/sort-test/');
    check('刷新后表头恢复无选中', (await evaluate(`[...document.querySelectorAll('.dir-head [aria-sort]')].every((el) => el.getAttribute('aria-sort') === 'none')`)) === true);
    await evaluate('document.querySelector(".dir-head [data-sort=\\"name\\"]").click()');
    const firstClickNameDesc = await dirSortNames();
    check(
      '默认点击名称直接降序',
      sameOrder(firstClickNameDesc, ['beta-folder', 'alpha-folder', 'c-medium.txt', 'b-large.txt', 'a-small.txt']),
      JSON.stringify(firstClickNameDesc),
    );
    check('名称降序表头状态', (await evaluate('document.querySelector(".dir-head .head-name")?.getAttribute("aria-sort")')) === 'descending');
    await evaluate('document.querySelector(".dir-head [data-sort=\\"name\\"]").click()');
    const secondClickNameAsc = await dirSortNames();
    check(
      '名称再次点击回升序',
      sameOrder(secondClickNameAsc, ['alpha-folder', 'beta-folder', 'a-small.txt', 'b-large.txt', 'c-medium.txt']),
      JSON.stringify(secondClickNameAsc),
    );
    check('名称升序表头状态', (await evaluate('document.querySelector(".dir-head .head-name")?.getAttribute("aria-sort")')) === 'ascending');
    await evaluate('document.querySelector(".dir-head [data-sort=\\"name\\"]").click()');
    const thirdClickNameDesc = await dirSortNames();
    check('名称第三次点击再降序', sameOrder(thirdClickNameDesc, firstClickNameDesc), JSON.stringify(thirdClickNameDesc));

    await goto('/sub/');
    check('目录页回到顶部按钮', (await evaluate('document.querySelectorAll(".totop").length')) === 1);
    check('目录页无分组标题', (await evaluate('!document.querySelector(".dir-section h2") && !!document.querySelector(".dir-list")')) === true);
    check('目录页只保留面包屑', (await evaluate('!document.querySelector(".page-head") && !!document.querySelector(".gap-crumb .crumbs")')) === true);
    check('目录列表居中留白', (await evaluate(`(() => {
      const cardEl = document.querySelector('.content-card');
      const card = cardEl.getBoundingClientRect();
      const list = document.querySelector('.dir-list').getBoundingClientRect();
      const innerLeft = card.left + cardEl.clientLeft;
      const innerRight = innerLeft + cardEl.clientWidth;
      return Math.round(list.width) <= 1100 && Math.abs((list.left - innerLeft) - (innerRight - list.right)) <= 1;
    })()`)) === true);
    check('目录页面包屑完整', await crumbsComplete('.gap-crumb .crumbs', 'sub'));
    check('目录页面包屑显示目录名', (await evaluate('document.querySelector(".gap-crumb .crumbs")?.textContent'))?.includes('sub') === true);
    check('目录页无项目统计', (await evaluate('!(document.querySelector(".island-meta")?.textContent || "").includes("个项目")')) === true);
    check('目录页可滚动', (await evaluate('(() => { const card = document.querySelector(".content-card"); return card && getComputedStyle(card).overflowY === "auto" ? card.scrollHeight > card.clientHeight : document.documentElement.scrollHeight > innerHeight; })()')) === true);
    await scrollContentTo(500);
    await sleep(100);
    check('目录页已滚动', (await currentScrollTop()) > 0);
    await evaluate('document.querySelector(".totop").click()');
    check('点击回到顶部', await waitFor('(() => { const card = document.querySelector(".content-card"); return card && getComputedStyle(card).overflowY === "auto" ? card.scrollTop === 0 : window.scrollY === 0; })()', 3000));

    await goto('/page.md?raw=1');
    check('源码页回到顶部按钮', (await evaluate('document.querySelectorAll(".totop").length')) === 1);
    check('源码页标题文件名', (await evaluate('document.querySelector(".topbar-title h1")?.textContent')) === 'page.md');
    check('源码页浏览器标题', (await evaluate('document.title')) === 'page.md · 源码 · mirador');
    check('源码页类型标签', (await evaluate('document.querySelector(".source-kind")?.textContent.trim()')) === 'Markdown');
    check('源码页信息标签', (await evaluate('(() => { const text = document.querySelector(".island-meta")?.textContent || ""; return text.includes("KB") && text.includes("行") && !text.includes("更新于"); })()')) === true);
    check('源码页预览按钮', (await evaluate(`(() => { const link = [...document.querySelectorAll('.island-actions .action')].find((a) => a.getAttribute('data-tip') === '预览'); return link?.getAttribute('href')?.includes('page.md') === true; })()`)) === true);
    check('源码页无下载按钮', (await evaluate(`document.querySelectorAll('.island-actions a.action[href*="?download=1"]').length`)) === 0);
    check('源码页功能区为 sticky 顶栏', (await evaluate(`(() => {
      const cardEl = document.querySelector('.content-card');
      const card = cardEl.getBoundingClientRect();
      const head = document.querySelector('.island-head').getBoundingClientRect();
      return Math.abs(head.x - card.x) <= 2 && Math.abs(head.width - cardEl.clientWidth) <= 2 && getComputedStyle(document.querySelector('.island-head')).position === 'sticky';
    })()`)) === true);
    check('源码页行锚点', (await evaluate('document.querySelector("#L1")?.textContent')) === '1');
    check('源码页原始内容', (await evaluate('document.querySelector(".source code").textContent')).startsWith('# Probe'));
    check('源码页加载 highlight.js', (await evaluate(`!!document.querySelector('script[src*="/_assets/highlight.js"]')`)) === true);
    check('源码页面包屑完整', await crumbsComplete('.gap-crumb .crumbs', 'page.md'));
    await goto('/small.rs?raw=1');
    check('源码页短文件铺满主岛', (await evaluate(`(() => {
      const card = document.querySelector('.content-card').getBoundingClientRect();
      const wrap = document.querySelector('.source-wrap').getBoundingClientRect();
      return Math.abs(wrap.bottom - card.bottom) <= 2 && !document.querySelector('.source-note');
    })()`)) === true);
    check('源码页短文件左侧行号', (await evaluate('document.querySelectorAll(".gutter a").length')) === 5);

    console.log('== return to file position ==');
    await goto('/page.md');
    check(
      '文件页面包屑 URL 不变',
      (await evaluate('document.querySelector(".gap-crumb .crumbs a:last-of-type")?.getAttribute("href")')) === '/',
    );
    await evaluate('document.querySelector(".gap-crumb .crumbs a:last-of-type").click()');
    await sleep(400);
    check(
      '点击面包屑返回目录（无 URL 锚点）',
      await waitFor('document.body.dataset.page === "dir" && location.hash === ""', 3000),
    );
    check(
      '返回目录后高亮来源文件',
      await waitFor('!!document.querySelector(".dir-row.is-return[data-file=\\"page.md\\"]")', 2000),
    );
    check(
      '返回文件行在视口内',
      (await evaluate(`(() => {
        const row = document.querySelector('.dir-row.is-return');
        const card = document.querySelector('.content-card')?.getBoundingClientRect();
        if (!row || !card) return false;
        const rect = row.getBoundingClientRect();
        return rect.top >= card.top && rect.bottom <= card.bottom;
      })()`)) === true,
    );
    await goto('/sub/page.md');
    check(
      '子目录面包屑 URL 不变',
      (await evaluate('document.querySelector(".gap-crumb .crumbs a:last-of-type")?.getAttribute("href")')) === '/sub/',
    );
    await evaluate('document.querySelector(".gap-crumb .crumbs a:last-of-type").click()');
    await sleep(400);
    check(
      '长目录返回无 URL 锚点',
      await waitFor('document.body.dataset.page === "dir" && location.hash === ""', 3000),
    );
    const subReturn = await evaluate(`(() => {
      const card = document.querySelector('.content-card');
      const row = document.querySelector('.dir-row.is-return');
      if (!card || !row) return null;
      const rect = row.getBoundingClientRect();
      const box = card.getBoundingClientRect();
      return {
        file: row.dataset.file,
        scrollTop: Math.round(card.scrollTop),
        inView: rect.top >= box.top && rect.bottom <= box.bottom,
      };
    })()`);
    check(
      '长目录滚动到来源文件',
      subReturn?.file === 'page.md' && subReturn.scrollTop > 0 && subReturn.inView,
      JSON.stringify(subReturn),
    );
    await goto('/sub/');
    await scrollContentTo(320);
    const savedScroll = await currentScrollTop();
    await evaluate('document.querySelector(".dir-row[data-file=\\"page.md\\"] .nm").click()');
    await sleep(600);
    check('点击文件进入预览', await waitFor('document.body.dataset.page === "doc"', 3000));
    await evaluate('history.back()');
    await sleep(900);
    const restoredScroll = await currentScrollTop();
    check(
      '后退恢复目录滚动位置',
      Math.abs(restoredScroll - savedScroll) <= 2,
      `${savedScroll} -> ${restoredScroll}`,
    );

    console.log('== html trusted ==');
    await goto('/page.html');
    check('HTML 信任目录是原文', (await evaluate('document.querySelector("h1")?.textContent')) === 'HTML Probe');
    check('HTML 信任目录无外壳', (await evaluate('!document.querySelector(".html-toolbar") && !document.querySelector("iframe")')) === true);
    check('HTML 信任目录不是 mirador 页', (await evaluate('document.body.dataset.page === undefined')) === true);
    check('HTML 信任目录脚本同源运行', (await evaluate('document.body.dataset.script')) === 'yes');
    check(
      'HTML 信任目录 localStorage 可用',
      (await evaluate('(() => { try { localStorage.setItem("mdv", "1"); return localStorage.getItem("mdv") === "1"; } catch { return false; } })()')) === true,
    );
    check(
      'HTML 信任目录同源 fetch 可用',
      (await evaluate('fetch("/page.md").then((response) => response.status).catch(() => 0)')) === 200,
    );
    await goto('/page.html?view=1');
    check('HTML 信任目录 view=1 也是原文', (await evaluate('document.querySelector("h1")?.textContent')) === 'HTML Probe');
    check('HTML 信任目录 view=1 无外壳', (await evaluate('!document.querySelector(".html-toolbar") && !document.querySelector("iframe")')) === true);
    await goto('/page.html?raw=1');
    check('HTML 源码页动作区', (await evaluate('!!document.querySelector("#find-panel") && !document.querySelector(".html-toolbar")')) === true);
    check('HTML 源码页无 iframe', (await evaluate('!document.querySelector("iframe")')) === true);
    check('HTML 源码行锚点', (await evaluate('document.querySelector("#L1")?.textContent')) === '1');

    console.log('== html untrusted second origin ==');
    const gotoUntrusted = async (path) => {
      requests.length = 0;
      await page.send('Page.navigate', { url: `${untrustedBase}${path}` });
      const deadline = Date.now() + 8000;
      while (Date.now() < deadline) {
        if ((await evaluate('document.readyState')) === 'complete') break;
        await sleep(50);
      }
      await sleep(300);
    };
    await gotoUntrusted('/page.html');
    check('未信任 HTML 跳到第二 origin', (await evaluate('location.origin')) === htmlBase);
    check('未信任 HTML 不是 mirador 外壳', (await evaluate('document.body.dataset.page === undefined')) === true);
    check('未信任 HTML 无 iframe/工具栏', (await evaluate('!document.querySelector("iframe") && !document.querySelector(".html-toolbar")')) === true);
    check('未信任 HTML 原文标题', (await evaluate('document.querySelector("h1")?.textContent')) === 'HTML Probe');
    check('未信任 HTML 脚本运行', (await evaluate('document.body.dataset.script')) === 'yes');
    check('未信任 HTML 相对 CSS 生效', (await evaluate('getComputedStyle(document.body).backgroundColor')) === 'rgb(1, 2, 3)');
    check(
      '未信任 HTML localStorage 可用',
      (await evaluate('(() => { try { localStorage.setItem("mdv", "1"); return localStorage.getItem("mdv") === "1"; } catch { return false; } })()')) === true,
    );
    check(
      '未信任 HTML sessionStorage 可用',
      (await evaluate('(() => { try { sessionStorage.setItem("mdv", "1"); return sessionStorage.getItem("mdv") === "1"; } catch { return false; } })()')) === true,
    );
    check('未信任 HTML 同源 fetch 原始文件', (await evaluate('fetch("/page.md").then((response) => response.status).catch(() => 0)')) === 200);
    check('第二 origin 不暴露 mirador 导航', (await evaluate('fetch("/_nav?__mirador=nav").then((response) => response.status).catch(() => 0)')) === 404);
    check('第二 origin 不暴露 mirador 资产', (await evaluate('fetch("/_assets/app.js").then((response) => response.status).catch(() => 0)')) === 404);

    await gotoUntrusted('/origin.html');
    check('第二 origin module 脚本', await waitFor('document.getElementById("origin-module")?.textContent === "module: ok"', 3000));
    check('第二 origin sessionStorage', await waitFor('document.getElementById("origin-storage")?.textContent === "storage: ok"', 3000));
    check('第二 origin fetch', await waitFor('document.getElementById("origin-fetch")?.textContent === "fetch: ok"', 3000));
    check('第二 origin service worker', await waitFor('document.getElementById("origin-sw")?.textContent === "sw: registered"', 5000));
    check('第二 origin 相对 CSS', (await evaluate('getComputedStyle(document.body).backgroundColor')) === 'rgb(4, 5, 6)');

    await gotoUntrusted('/page.html?raw=1');
    check('未信任 HTML 源码页在主 origin', (await evaluate('location.origin')) === untrustedBase);
    check('未信任 HTML 源码动作区', (await evaluate('!!document.querySelector("#find-panel") && !document.querySelector(".html-toolbar")')) === true);
    check(
      '未信任 HTML 源码页预览指向第二 origin',
      (await evaluate(`(() => { const link = [...document.querySelectorAll('.island-actions .action')].find((a) => a.getAttribute('data-tip') === '预览'); return link?.getAttribute('href'); })()`)) === `${htmlBase}/page.html`,
    );
    check('未信任 HTML 源码页无 iframe', (await evaluate('!document.querySelector("iframe")')) === true);
    check('未信任 HTML 源码行锚点', (await evaluate('document.querySelector("#L1")?.textContent')) === '1');
    await gotoUntrusted('/evil.svg');
    check('SVG 直开脚本不执行', (await evaluate('document.documentElement.getAttribute("data-x") === null')) === true);

    console.log('== archives ==');
    await goto('/sample.zip/');
    check('压缩包页面只保留面包屑', (await evaluate('!document.querySelector(".page-head") && !!document.querySelector(".gap-crumb .crumbs")')) === true);
    check('压缩包页面面包屑', (await evaluate('document.querySelector(".gap-crumb .crumbs")?.textContent'))?.includes('sample.zip'));
    check('压缩包下载入口', (await evaluate('[...document.querySelectorAll(".island-actions .action")].some((a) => a.textContent.includes("下载压缩包"))')) === true);
    check('包内目录入口', (await evaluate(`document.querySelector('a[href="/sample.zip/docs/"]') !== null`)) === true);
    await goto('/sample.zip/docs/a.md');
    check('包内 Markdown 渲染', (await evaluate('document.querySelector("article.markdown-body h1")?.textContent')) === 'Archive A');
    check('包内相对图片', (await evaluate('document.querySelector("article.markdown-body img")?.getAttribute("src")')) === '/sample.zip/docs/pic.png');
    await goto('/sample.zip/docs/page.html');
    check('包内 HTML trusted 原文', (await evaluate('document.querySelector("h1")?.textContent')) === 'Archive HTML');
    check('包内 HTML trusted 无外壳', (await evaluate('!document.querySelector("iframe") && !document.querySelector(".html-toolbar")')) === true);
    await goto('/sample.zip/docs/a.md?raw=1');
    check('包内源码行锚点', (await evaluate('document.querySelector("#L1")?.textContent')) === '1');
    await gotoUntrusted('/sample.zip/docs/page.html');
    check('包内 HTML untrusted 第二 origin', (await evaluate('location.origin')) === htmlBase);
    check('包内 HTML untrusted 原文', (await evaluate('document.querySelector("h1")?.textContent')) === 'Archive HTML');
    check(
      '包内 HTML untrusted 无外壳',
      (await evaluate('!document.querySelector("iframe") && !document.querySelector(".html-toolbar")')) === true,
    );

    await goto('/sample.tar.bz2/docs/a.md');
    check('tar.bz2 包内渲染', (await evaluate('document.querySelector("article.markdown-body h1")?.textContent')) === 'Archive A');
    await goto('/sample.jar/');
    check('JAR 页面面包屑', (await evaluate('document.querySelector(".gap-crumb .crumbs")?.textContent'))?.includes('sample.jar'));
    await goto('/sample.jar/META-INF/MANIFEST.MF');
    check('JAR 清单源码页', (await evaluate('document.querySelector("h1")?.textContent')) === 'MANIFEST.MF');
    check('JAR 清单内容', (await evaluate('document.body.textContent'))?.includes('Manifest-Version'));
    check('JAR 清单标签', (await evaluate('document.body.textContent'))?.includes('Manifest'));
    await goto('/sample.epub/');
    check('EPUB 页面面包屑', (await evaluate('document.querySelector(".gap-crumb .crumbs")?.textContent'))?.includes('sample.epub'));
    await goto('/sample.epub/OEBPS/chapter1.xhtml');
    check('EPUB 章节源码页', (await evaluate('document.querySelector("h1")?.textContent')) === 'chapter1.xhtml');
    check('EPUB 章节内容', (await evaluate('document.body.textContent'))?.includes('xhtmlneedle'));
    check('EPUB 章节行锚点', (await evaluate('document.querySelector("#L1")?.textContent')) === '1');
    await goto('/sample.cbz/');
    check('CBZ 页面面包屑', (await evaluate('document.querySelector(".gap-crumb .crumbs")?.textContent'))?.includes('sample.cbz'));
    await goto('/sample.cbz/page-01.png');
    check('CBZ 图片内联', (await evaluate('document.contentType')) === 'image/png');
    await goto('/encrypted.zip/');
    const encrypted = await evaluate(`(() => ({ page: document.body.dataset.page, text: document.body.innerText }))()`);
    check('加密压缩包被拒绝', encrypted.page === 'other' && encrypted.text.includes('请求无法处理'), JSON.stringify(encrypted));
    await goto('/cp437.zip/');
    check('CP437 压缩包文件名', (await evaluate('document.body.innerText.includes("café.txt")')) === true);
    await goto('/page.xhtml');
    check('xhtml 源码页', (await evaluate('document.querySelector("h1")?.textContent')) === 'page.xhtml');
    check('xhtml 源码内容', (await evaluate('document.body.textContent'))?.includes('xhtmlneedle'));
    check('xhtml 源码标签', (await evaluate('document.body.textContent'))?.includes('XHTML'));

    console.log('== media viewer ==');
    await goto('/');
    check('媒体行带类型标记', await waitFor('document.querySelectorAll(".dir-row[data-media]").length >= 4', 3000));
    const mediaRows = await evaluate(`(() => [...document.querySelectorAll('.dir-row[data-media]')].map((row) => ({
      kind: row.dataset.media,
      src: row.dataset.mediaSrc,
      label: row.dataset.mediaName,
    })))()`);
    check('媒体类型齐全', ['image', 'video', 'audio'].every((kind) => mediaRows.some((row) => row.kind === kind)), JSON.stringify(mediaRows));
    check('媒体预览岛已挂载', await waitFor('window.__miradorIslands?.mounted.includes("media")', 3000));

    await evaluate(`[...document.querySelectorAll('.dir-row[data-media="image"] .nm')].find((a) => a.getAttribute('href') === '/wide.png').click()`);
    check('目录图片打开预览岛', await waitFor('document.querySelector("dialog.media-viewer")?.open === true', 2000));
    check('目录图片地址正确', (await evaluate('document.querySelector(".media-image")?.getAttribute("src")')) === '/wide.png');
    await evaluate('document.querySelector("[data-media=close]").click()');
    await waitFor('document.querySelector("dialog.media-viewer")?.open === false', 2000);

    const downloadGuard = await evaluate(`(() => {
      const link = document.querySelector('.dir-row[data-media="image"] a[href*="download=1"]');
      let prevented = null;
      const guard = (event) => { prevented = event.defaultPrevented; event.preventDefault(); link.removeEventListener('click', guard); };
      link.addEventListener('click', guard);
      link.click();
      return { prevented, open: document.querySelector('dialog.media-viewer')?.open === true };
    })()`);
    check('下载链接不打开预览岛', downloadGuard.open === false && downloadGuard.prevented === false, JSON.stringify(downloadGuard));

    await evaluate(`[...document.querySelectorAll('.dir-row[data-media="video"] .nm')][0].click()`);
    check('视频打开预览岛', await waitFor('document.querySelector("dialog.media-viewer")?.open === true', 2000));
    await sleep(120);
    const videoState = await evaluate(`(() => {
      const video = document.querySelector('video.media-video');
      return {
        has: Boolean(video),
        controls: video?.controls === true,
        src: video?.getAttribute('src'),
        autoplay: video?.autoplay === true,
        paused: video?.paused === true,
        buttons: [...document.querySelectorAll('.media-btn')].map((b) => b.getAttribute('aria-label')).join(','),
      };
    })()`);
    check('视频用原生控件', videoState.has && videoState.controls && videoState.src === '/clip.mp4', JSON.stringify(videoState));
    check('视频默认暂停不自动播放', videoState.autoplay === false && videoState.paused === true, JSON.stringify(videoState));
    check('视频隐藏图片工具', videoState.buttons === '网页全屏,全屏,关闭', JSON.stringify(videoState));
    const mediaFocus = await evaluate(`(() => {
      const dialog = document.querySelector('dialog.media-viewer');
      const video = document.querySelector('video.media-video');
      return {
        active: document.activeElement?.tagName,
        dialogOutline: dialog ? getComputedStyle(dialog).outlineStyle : '',
        videoOutline: video ? getComputedStyle(video).outlineStyle : '',
      };
    })()`);
    check(
      '预览岛与视频打开无蓝色描边',
      mediaFocus.active === 'DIALOG' && mediaFocus.dialogOutline === 'none' && mediaFocus.videoOutline === 'none',
      JSON.stringify(mediaFocus),
    );
    await page.send('Input.dispatchKeyEvent', {
      type: 'keyDown', key: ' ', code: 'Space', text: ' ', unmodifiedText: ' ',
      windowsVirtualKeyCode: 32, nativeVirtualKeyCode: 32,
    });
    await page.send('Input.dispatchKeyEvent', {
      type: 'keyUp', key: ' ', code: 'Space',
      windowsVirtualKeyCode: 32, nativeVirtualKeyCode: 32,
    });
    await sleep(180);
    const playing = await evaluate('document.querySelector("video.media-video")?.paused === false');
    await page.send('Input.dispatchKeyEvent', {
      type: 'keyDown', key: ' ', code: 'Space', text: ' ', unmodifiedText: ' ',
      windowsVirtualKeyCode: 32, nativeVirtualKeyCode: 32,
    });
    await page.send('Input.dispatchKeyEvent', {
      type: 'keyUp', key: ' ', code: 'Space',
      windowsVirtualKeyCode: 32, nativeVirtualKeyCode: 32,
    });
    await sleep(120);
    const pausedAgain = await evaluate('document.querySelector("video.media-video")?.paused === true');
    check('空格切换视频播放与暂停', playing === true && pausedAgain === true, JSON.stringify({ playing, pausedAgain }));
    await evaluate('document.querySelector("video.media-video")?.focus()');
    await page.send('Input.dispatchKeyEvent', {
      type: 'keyDown', key: ' ', code: 'Space', text: ' ', unmodifiedText: ' ',
      windowsVirtualKeyCode: 32, nativeVirtualKeyCode: 32,
    });
    await page.send('Input.dispatchKeyEvent', {
      type: 'keyUp', key: ' ', code: 'Space',
      windowsVirtualKeyCode: 32, nativeVirtualKeyCode: 32,
    });
    await sleep(180);
    const focusPlaying = await evaluate('document.querySelector("video.media-video")?.paused === false');
    await page.send('Input.dispatchKeyEvent', {
      type: 'keyDown', key: ' ', code: 'Space', text: ' ', unmodifiedText: ' ',
      windowsVirtualKeyCode: 32, nativeVirtualKeyCode: 32,
    });
    await page.send('Input.dispatchKeyEvent', {
      type: 'keyUp', key: ' ', code: 'Space',
      windowsVirtualKeyCode: 32, nativeVirtualKeyCode: 32,
    });
    await sleep(120);
    const focusPaused = await evaluate(`(() => {
      const dialog = document.querySelector('dialog.media-viewer');
      const video = document.querySelector('video.media-video');
      return {
        paused: video?.paused === true,
        active: document.activeElement?.tagName,
        dialogOutline: dialog ? getComputedStyle(dialog).outlineStyle : '',
        videoOutline: video ? getComputedStyle(video).outlineStyle : '',
      };
    })()`);
    check(
      '视频聚焦后空格只切换一次且无蓝框',
      focusPlaying === true && focusPaused.paused === true && focusPaused.active === 'VIDEO' &&
        focusPaused.dialogOutline === 'none' && focusPaused.videoOutline === 'none',
      JSON.stringify({ focusPlaying, focusPaused }),
    );
    const videoGeo = await evaluate(`(() => {
      const video = document.querySelector('video.media-video');
      const stage = document.querySelector('.media-stage');
      video.style.width = '1920px';
      video.style.height = 'auto';
      const v = video.getBoundingClientRect();
      const s = stage.getBoundingClientRect();
      return {
        dx: Math.abs((v.left + v.right) / 2 - (s.left + s.right) / 2),
        dy: Math.abs((v.top + v.bottom) / 2 - (s.top + s.bottom) / 2),
        inside: v.left >= s.left + 15 && v.right <= s.right - 15 + 1 && v.top >= s.top + 15 && v.bottom <= s.bottom - 15 + 1,
        width: Math.round(v.width),
        height: Math.round(v.height),
      };
    })()`);
    check(
      '大视频预览居中且落在舞台内',
      videoGeo.dx <= 1 && videoGeo.dy <= 1 && videoGeo.inside,
      JSON.stringify(videoGeo),
    );
    await evaluate('document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }))');
    check('Esc 关闭视频预览', await waitFor('document.querySelector("dialog.media-viewer")?.open === false', 2000));

    await evaluate(`[...document.querySelectorAll('.dir-row[data-media="audio"] .nm')][0].click()`);
    check('音频打开预览岛', await waitFor('document.querySelector("dialog.media-viewer")?.open === true', 2000));
    await sleep(120);
    const audioState = await evaluate(`(() => {
      const audio = document.querySelector('audio.media-audio');
      return {
        has: Boolean(audio),
        controls: audio?.controls === true,
        src: audio?.getAttribute('src'),
        autoplay: audio?.autoplay === true,
        paused: audio?.paused === true,
        name: document.querySelector('.media-name')?.textContent,
      };
    })()`);
    check('音频用原生控件', audioState.has && audioState.controls && audioState.src === '/tone.wav', JSON.stringify(audioState));
    check('音频默认暂停不自动播放', audioState.autoplay === false && audioState.paused === true, JSON.stringify(audioState));
    const audioGeo = await evaluate(`(() => {
      const card = document.querySelector('.media-audio-card');
      const stage = document.querySelector('.media-stage');
      const audio = document.querySelector('audio.media-audio');
      const c = card.getBoundingClientRect();
      const s = stage.getBoundingClientRect();
      const a = audio.getBoundingClientRect();
      return {
        dx: Math.abs((c.left + c.right) / 2 - (s.left + s.right) / 2),
        dy: Math.abs((c.top + c.bottom) / 2 - (s.top + s.bottom) / 2),
        cardInside: c.left >= s.left - 1 && c.right <= s.right + 1 && c.top >= s.top - 1 && c.bottom <= s.bottom + 1,
        audioInside: a.left >= c.left - 1 && a.right <= c.right + 1 && a.top >= c.top - 1 && a.bottom <= c.bottom + 1,
      };
    })()`);
    check(
      '音频卡片居中且控件不溢出',
      audioGeo.dx <= 1 && audioGeo.dy <= 1 && audioGeo.cardInside && audioGeo.audioInside,
      JSON.stringify(audioGeo),
    );
    await evaluate('document.querySelector("[data-media=close]").click()');
    await waitFor('document.querySelector("dialog.media-viewer")?.open === false', 2000);

    await page.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
    await goto('/');
    await evaluate(`[...document.querySelectorAll('.dir-row[data-media="image"] .nm')].find((a) => a.getAttribute('href') === '/wide.png').click()`);
    check('窄屏图片预览打开', await waitFor('document.querySelector("dialog.media-viewer")?.open === true', 2000));
    await sleep(350);
    const mobileImage = await evaluate(`(() => {
      const toolbar = document.querySelector('.media-toolbar');
      const actions = document.querySelector('.media-actions');
      const name = document.querySelector('.media-name');
      const tr = toolbar.getBoundingClientRect();
      const ar = actions.getBoundingClientRect();
      const nr = name.getBoundingClientRect();
      const buttons = [...document.querySelectorAll('.media-btn')].map((button) => button.getBoundingClientRect());
      const stage = document.querySelector('.media-stage').getBoundingClientRect();
      const image = document.querySelector('.media-image').getBoundingClientRect();
      return {
        toolbarOverflow: toolbar.scrollWidth <= toolbar.clientWidth + 1,
        actionsInside: ar.left >= tr.left - 1 && ar.right <= tr.right + 1,
        buttonsInside: buttons.every((r) => r.left >= tr.left - 1 && r.right <= tr.right + 1 && r.top >= tr.top - 1 && r.bottom <= tr.bottom + 1),
        nameVisible: nr.width > 20 && nr.right <= tr.right + 1,
        closeVisible: buttons.at(-1).right <= tr.right + 1,
        buttonMin: buttons.every((r) => r.width >= 32 && r.height >= 32),
        imageCentered: Math.abs((image.left + image.right) / 2 - (stage.left + stage.right) / 2) <= 1 &&
          Math.abs((image.top + image.bottom) / 2 - (stage.top + stage.bottom) / 2) <= 1,
        imageInside: image.left >= stage.left - 1 && image.right <= stage.right + 1 && image.top >= stage.top - 1 && image.bottom <= stage.bottom + 1,
      };
    })()`);
    check(
      '窄屏媒体工具条与图片不溢出',
      mobileImage.toolbarOverflow && mobileImage.actionsInside && mobileImage.buttonsInside &&
        mobileImage.nameVisible && mobileImage.closeVisible && mobileImage.buttonMin &&
        mobileImage.imageCentered && mobileImage.imageInside,
      JSON.stringify(mobileImage),
    );
    await evaluate('document.querySelector("[data-media=close]").click()');
    await waitFor('document.querySelector("dialog.media-viewer")?.open === false', 2000);
    await evaluate(`[...document.querySelectorAll('.dir-row[data-media="audio"] .nm')][0].click()`);
    check('窄屏音频预览打开', await waitFor('document.querySelector("dialog.media-viewer")?.open === true', 2000));
    await sleep(350);
    const mobileAudio = await evaluate(`(() => {
      const card = document.querySelector('.media-audio-card');
      const audio = document.querySelector('audio.media-audio');
      const stage = document.querySelector('.media-stage');
      const c = card.getBoundingClientRect();
      const a = audio.getBoundingClientRect();
      const s = stage.getBoundingClientRect();
      return {
        centered: Math.abs((c.left + c.right) / 2 - (s.left + s.right) / 2) <= 1 &&
          Math.abs((c.top + c.bottom) / 2 - (s.top + s.bottom) / 2) <= 1,
        inside: c.left >= s.left - 1 && c.right <= s.right + 1 && c.top >= s.top - 1 && c.bottom <= s.bottom + 1,
        audioInside: a.left >= c.left - 1 && a.right <= c.right + 1,
      };
    })()`);
    check(
      '窄屏音频卡片居中且不溢出',
      mobileAudio.centered && mobileAudio.inside && mobileAudio.audioInside,
      JSON.stringify(mobileAudio),
    );
    await evaluate('document.querySelector("[data-media=close]").click()');
    await waitFor('document.querySelector("dialog.media-viewer")?.open === false', 2000);
    await page.send('Emulation.setDeviceMetricsOverride', { width: 1200, height: 320, deviceScaleFactor: 1, mobile: false });

    const rawMedia = await evaluate(`(async () => {
      const image = await fetch('/wide.png');
      const video = await fetch('/clip.mp4');
      return { image: image.ok && image.headers.get('content-type') === 'image/png', video: video.ok && video.headers.get('content-type') === 'video/mp4' };
    })()`);
    check('媒体 URL 仍返回原字节', rawMedia.image === true && rawMedia.video === true, JSON.stringify(rawMedia));

    console.log('== audit fixes ==');
    await page.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
    await goto('/page.md');
    const topbarBg = await evaluate(`getComputedStyle(document.querySelector('.topbar')).backgroundColor`);
    check('顶栏背景使用已定义 token', topbarBg !== 'rgba(0, 0, 0, 0)' && topbarBg !== 'transparent', topbarBg);

    const captureCopyText = () => evaluate(`(async () => {
      const descriptor = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
      let copied = '';
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: { writeText: (text) => { copied = text; return Promise.resolve(); } },
      });
      try {
        document.getElementById('copy-file').click();
        const deadline = Date.now() + 2500;
        while (!copied && Date.now() < deadline) await new Promise((resolve) => setTimeout(resolve, 30));
      } finally {
        if (descriptor) Object.defineProperty(navigator, 'clipboard', descriptor);
        else delete navigator.clipboard;
      }
      return copied;
    })()`);
    await goto('/gbk.txt');
    check('GBK 源码页复制入口就绪', await waitFor('window.__miradorIslands?.mounted.includes("filetools")', 3000));
    const gbkCopied = await captureCopyText();
    check('复制 GBK 全文按检测编码解码', gbkCopied.includes('编码测试 GBK 文本'), JSON.stringify(gbkCopied));
    await goto('/utf16le.txt');
    check('UTF-16 源码页复制入口就绪', await waitFor('window.__miradorIslands?.mounted.includes("filetools")', 3000));
    const utf16Copied = await captureCopyText();
    check('复制 UTF-16 全文正确解码', utf16Copied.includes('UTF-16LE 文本'), JSON.stringify(utf16Copied));

    await goto('/page.md');
    check('查找 Unicode 夹具就绪', await waitFor('window.__miradorIslands?.mounted.includes("filetools")', 3000));
    await evaluate(`(() => {
      const p = document.createElement('p');
      p.id = 'probe-unicode';
      p.textContent = 'İstanbul Probe';
      document.querySelector('.markdown-body').appendChild(p);
      document.getElementById('find-open').click();
      const input = document.getElementById('find-input');
      input.value = 'Probe';
      input.dispatchEvent(new Event('input', { bubbles: true }));
    })()`);
    const findUnicode = await waitFor(
      `document.querySelector('#probe-unicode mark.find-hit')?.textContent === 'Probe' && document.getElementById('find-count')?.textContent !== '0/0'`,
      3000,
    );
    check('查找 İ 变长折叠不错位', findUnicode, await evaluate('document.getElementById("find-count")?.textContent || ""'));
    await evaluate('document.querySelector(".find-close")?.click()');

    await goto('/page.md');
    await evaluate('document.getElementById("nav-toggle").click()');
    await waitFor('document.documentElement.dataset.navOpen === "1"', 2000);
    await evaluate(`document.dispatchEvent(new KeyboardEvent('keydown', { key: '/', bubbles: true }))`);
    check('导航打开时搜索框可聚焦', await waitFor('!document.getElementById("search-pop").hidden && document.activeElement?.id === "search-input"', 2000));
    const searchFocus = await evaluate(`(() => {
      document.getElementById('search-input').dispatchEvent(new MouseEvent('click', { bubbles: true }));
      return { active: document.activeElement?.id, navOpen: document.documentElement.dataset.navOpen };
    })()`);
    check('点搜索框不被导航抢回焦点', searchFocus.active === 'search-input' && searchFocus.navOpen === '0', JSON.stringify(searchFocus));
    await evaluate('document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }))');

    await page.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
    await goto('/page.md');
    await waitFor('window.__miradorIslands?.mounted.includes("toc")', 3000);
    await scrollContentTo(0);
    await sleep(120);
    const initialToc = await evaluate('document.querySelector(".toc-tick.is-active")?.getAttribute("data-target") || ""');
    await page.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
    await sleep(300);
    await evaluate(`(() => {
      const card = document.querySelector('.content-card');
      const headings = document.querySelectorAll('.markdown-body h1,.markdown-body h2,.markdown-body h3,.markdown-body h4,.markdown-body h5,.markdown-body h6');
      const last = headings[6];
      const head = document.querySelector('.island-head');
      card.scrollTop += last.getBoundingClientRect().top - card.getBoundingClientRect().top - (head ? head.getBoundingClientRect().height : 0) - 10;
    })()`);
    const tocRebound = await waitFor(
      `document.querySelector('.toc-tick.is-active')?.getAttribute('data-target') === document.querySelectorAll('.markdown-body h1,.markdown-body h2,.markdown-body h3,.markdown-body h4,.markdown-body h5,.markdown-body h6')[6].id`,
      3000,
    );
    check('跨 900px 后 TOC 仍跟随滚动', tocRebound && initialToc !== '', JSON.stringify({ initialToc }));

    await goto('/page.md');
    check('文档滚动条就绪', await waitFor('document.querySelector(".card-scrollbar-thumb") !== null', 3000));
    const railBefore = await evaluate(`(() => {
      const card = document.querySelector('.content-card');
      card.scrollTop = 0;
      const thumb = document.querySelector('.card-scrollbar-thumb');
      return { height: thumb?.style.height || '', hidden: thumb?.hidden === true, scrollHeight: card.scrollHeight };
    })()`);
    await evaluate(`(() => {
      const div = document.createElement('div');
      div.id = 'probe-scroll-grow';
      div.style.height = '2400px';
      document.querySelector('.markdown-body').appendChild(div);
    })()`);
    await sleep(350);
    const railAfter = await evaluate(`(() => {
      const thumb = document.querySelector('.card-scrollbar-thumb');
      const card = document.querySelector('.content-card');
      return { height: thumb?.style.height || '', hidden: thumb?.hidden === true, scrollHeight: card.scrollHeight };
    })()`);
    check(
      '内容增高后滚动条 thumb 更新',
      railAfter.scrollHeight > railBefore.scrollHeight + 1000 && railAfter.height !== railBefore.height && railAfter.hidden === false,
      JSON.stringify({ railBefore, railAfter }),
    );

    await goto('/doc.md');
    check('导出超时夹具就绪', await waitFor('window.__miradorIslands?.mounted.includes("export")', 3000));
    const exportTimeout = await evaluate(`(async () => {
      const originalFetch = window.fetch;
      const originalClick = HTMLAnchorElement.prototype.click;
      const originalCreate = URL.createObjectURL;
      let stalled = 0;
      URL.createObjectURL = (value) => value;
      HTMLAnchorElement.prototype.click = function () {};
      window.fetch = (input, init) => {
        const url = typeof input === 'string' ? input : input.url;
        if (url.includes('__mirador=export')) {
          stalled += 1;
          return new Promise((resolve) => {
            const stream = new ReadableStream({
              start(controller) {
                const signal = init?.signal;
                const fail = () => controller.error(new DOMException('Aborted', 'AbortError'));
                if (signal?.aborted) fail();
                else signal?.addEventListener('abort', fail, { once: true });
              },
            });
            resolve(new Response(stream, { status: 200, headers: { 'Content-Type': 'text/html' } }));
          });
        }
        return originalFetch(input, init);
      };
      try {
        document.getElementById('export-html').click();
        document.getElementById('export-single').click();
        const started = Date.now();
        const deadline = started + 12000;
        while (document.getElementById('export-html').disabled && Date.now() < deadline) {
          await new Promise((resolve) => setTimeout(resolve, 100));
        }
        return {
          stalled,
          disabled: document.getElementById('export-html').disabled,
          elapsed: Date.now() - started,
        };
      } finally {
        window.fetch = originalFetch;
        HTMLAnchorElement.prototype.click = originalClick;
        URL.createObjectURL = originalCreate;
      }
    })()`);
    check(
      '导出 body 挂起超时后按钮恢复',
      exportTimeout.stalled > 0 && exportTimeout.disabled === false && exportTimeout.elapsed < 10000,
      JSON.stringify(exportTimeout),
    );

    await goto('/');
    await waitFor('window.__miradorIslands?.mounted.includes("media")', 3000);
    await evaluate(`[...document.querySelectorAll('.dir-row[data-media="video"] .nm')][0].click()`);
    await waitFor('document.querySelector("dialog.media-viewer")?.open === true', 2000);
    await evaluate('document.querySelector("[data-media=close]").focus()');
    await page.send('Input.dispatchKeyEvent', {
      type: 'keyDown', key: ' ', code: 'Space', text: ' ', unmodifiedText: ' ',
      windowsVirtualKeyCode: 32, nativeVirtualKeyCode: 32,
    });
    await page.send('Input.dispatchKeyEvent', {
      type: 'keyUp', key: ' ', code: 'Space',
      windowsVirtualKeyCode: 32, nativeVirtualKeyCode: 32,
    });
    check('音视频工具栏按钮空格可激活关闭', await waitFor('document.querySelector("dialog.media-viewer")?.open === false', 2000));

    console.log('== no-JS baseline ==');
    await page.send('Emulation.setScriptExecutionDisabled', { value: true });
    await goto('/page.md');
    check('无 JS 仍有首页 home 按钮', (await evaluate('document.querySelector(".topbar .brand[href=\\"/\\"] .icon")?.dataset.icon === "home"')) === true);
    check('无 JS 无遮罩', (await evaluate('document.querySelectorAll("dialog").length')) === 0);
    check('无 JS 无复制按钮', (await evaluate('document.querySelectorAll(".copy-btn").length')) === 0);
    check('无 JS 无语言条', (await evaluate('document.querySelectorAll(".code-block").length')) === 0);
    check('无 JS 无回顶按钮', (await evaluate('document.querySelectorAll(".totop").length')) === 0);
    check('无 JS 无目录', (await evaluate('document.querySelector(".toc-inline")?.offsetParent === null')) === true);
    check('无 JS 保留回顶标记', (await evaluate('document.body.hasAttribute("data-totop")')) === true);
    check('无 JS 正文可读', (await evaluate('document.querySelector("article.markdown-body h1").textContent')) === 'Probe');
    check('无 JS 服务端不着色', (await evaluate('document.querySelectorAll("pre code span:not(.src-line)").length')) === 0);
    check('无 JS 隐藏外观按钮', (await evaluate('getComputedStyle(document.getElementById("appearance-toggle")).display')) === 'none');
    check('无 JS 隐藏导航', (await evaluate('getComputedStyle(document.getElementById("nav-toggle")).display === "none" && getComputedStyle(document.getElementById("nav-panel")).display === "none"')) === true);
    check('无 JS 搜索入口是链接', (await evaluate('document.getElementById("search-open")?.getAttribute("href") === "/search?__mirador=search" && document.getElementById("search-pop")?.hidden === true')) === true);
    await goto('/big.txt');
    check('无 JS 大源码全文', (await evaluate('document.querySelector(".source-chunked")?.textContent.includes("line 15000")')) === true);
    check('无 JS 大源码总行数', (await evaluate('document.querySelector(".source-note")?.textContent.includes("15001 行")')) === true);
    check('无 JS 大源码未截断', (await evaluate('document.querySelectorAll(".source-chunked .source-chunk").length')) === 31);
    await goto('/sort-test/');
    check('无 JS 目录表头可读且排序按钮禁用', (await evaluate(`(() => {
      const head = document.querySelector('.dir-head');
      const buttons = [...(head?.querySelectorAll('.dir-sort') || [])];
      return Boolean(head) && head.textContent.includes('修改时间') && buttons.length === 3 &&
        buttons.every((button) => button.disabled) &&
        [...head.querySelectorAll('[aria-sort]')].every((el) => el.getAttribute('aria-sort') === 'none') &&
        getComputedStyle(head.querySelector('.head-time .sort-mark')).display === 'none';
    })()`)) === true);
    await page.send('Emulation.setScriptExecutionDisabled', { value: false });
  } finally {
    try { await browser?.send('Browser.close'); } catch { /* closing */ }
    browser?.close();
    const chromeExited = new Promise((resolve) => {
      if (chromeChild.exitCode !== null) resolve();
      else chromeChild.once('exit', resolve);
    });
    chromeChild.kill('SIGKILL');
    server.kill('SIGKILL');
    untrustedServer.kill('SIGKILL');
    liteServer.kill('SIGKILL');
    await Promise.race([chromeExited, sleep(2000)]);
    // Chrome may still be flushing its profile; retry instead of failing the
    // probe after every assertion has already passed.
    try {
      await rm(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
    } catch {
      // best-effort cleanup
    }
  }

  console.log(`\nPASS=${pass} FAIL=${fail}`);
  if (fail > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err.stack || err.message);
  process.exit(2);
});
