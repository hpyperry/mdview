import { FIXTURES, startServer, launchBrowser, withTempRoot, fetchText } from './harness.mjs';
import { join } from 'node:path';
import { writeFile } from 'node:fs/promises';

export default async function run(check) {
  const server = await startServer({ root: join(FIXTURES, 'source/root') });
  const browser = await launchBrowser();
  try {
    const page = await browser.openPage();
    await page.goto(`${server.url}/demo.rs`);
    check.eq('source title in topbar', await page.evaluate(`document.querySelector('.topbar-title h1')?.textContent`), 'demo.rs');
    check.eq('line anchor present', await page.evaluate(`document.getElementById('L3') !== null`), true);
    check.eq('line numbers rendered', await page.evaluate(`document.querySelectorAll('.gutter a').length >= 8`), true);
    check.eq('highlight.js colors source', await page.waitFor(`document.querySelectorAll('code.hljs span').length > 0`, 4000), true);
    await page.evaluate(`document.getElementById('find-open')?.click()`);
    check.eq('find panel opens', await page.waitFor(`document.getElementById('find-panel')?.hidden === false`, 2000), true);
    await page.evaluate(`(() => { const i = document.getElementById('find-input'); i.value = 'add'; i.dispatchEvent(new Event('input', { bubbles: true })); })()`);
    await new Promise((r) => setTimeout(r, 250));
    check.eq('find returns matches', await page.evaluate(`document.getElementById('find-count')?.textContent !== '0/0'`), true);
    await page.goto(`${server.url}/notes`);
    check.includes('extensionless text source page', await page.html(), 'notes');
    await page.goto(`${server.url}/mdx.mdx`);
    check.includes('mdx source page', await page.html(), 'MDX source');
    await page.setViewport(1440, 600);
    await page.goto(`${server.url}/minimap.rs`);
    check.eq('minimap island mounted on source page', await page.waitFor(`window.__miradorIslands?.mounted.includes('minimap')`, 3000), true);
    check.eq('minimap scrollbar stays inside island', await page.evaluate(`(() => { const card = document.querySelector('.content-card').getBoundingClientRect(); const rail = document.querySelector('.card-scrollbar'); const thumb = rail.querySelector('.card-scrollbar-thumb'); return getComputedStyle(rail).display !== 'none' && rail.getBoundingClientRect().right <= card.right - 8 && thumb.getBoundingClientRect().right <= card.right - 10; })()`), true);
    check.eq('minimap back-to-top clears scrollbar', await page.evaluate(`(() => { const rail = document.querySelector('.card-scrollbar').getBoundingClientRect(); const top = document.querySelector('.totop').getBoundingClientRect(); return getComputedStyle(document.querySelector('.totop')).display !== 'none' && top.right <= rail.left - 8; })()`), true);
    await page.close();
  } finally {
    await browser.close();
    await server.stop();
  }
  const temp = await withTempRoot('source', async (root) => {
    const lines = Array.from({ length: 8000 }, (_, i) => `line ${i + 1} the quick brown fox jumps over the lazy dog`);
    await writeFile(join(root, 'large.txt'), lines.join('\n') + '\nlast-line-marker\n');
    await writeFile(join(root, 'oversized.txt'), 'x'.repeat(4096) + '\n');
  });
  const largeServer = await startServer({ root: temp.root, extraArgs: ['--max-preview', '1K'] });
  try {
    const lite = await fetchText(`${largeServer.url}/oversized.txt`);
    check.includes('lightweight source mode', lite.text, 'data-source-lite="1"');
    check.excludes('lightweight mode disables highlight.js', lite.text, 'highlight.js');
    check.includes('lightweight mode keeps download', lite.text, 'download=1');
  } finally {
    await largeServer.stop();
  }
  const chunkServer = await startServer({ root: temp.root });
  try {
    const chunk = await fetchText(`${chunkServer.url}/large.txt`);
    check.includes('large source chunked', chunk.text, 'class="source-chunk"');
    check.includes('large source full text retained', chunk.text, 'last-line-marker');
  } finally {
    await chunkServer.stop();
    await temp.cleanup();
  }
}
