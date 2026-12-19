import { FIXTURES, startServer, launchBrowser, withTempRoot, fetchText } from './harness.mjs';
import { join } from 'node:path';
import { writeFile, mkdir } from 'node:fs/promises';

export default async function run(check) {
  const server = await startServer({ root: join(FIXTURES, 'search/root') });
  const browser = await launchBrowser();
  try {
    const page = await browser.openPage();
    await page.goto(`${server.url}/search?__mirador=search&q=needle`);
    const html = await page.html();
    check.includes('results grouped by file', html, 'class="result-group"');
    check.includes('markdown content result links to line', html, '/doc.md#L3');
    check.includes('text result links to source line', html, '/plain.txt#L1');
    check.eq('results use 条结果 wording', html.includes('条结果') && !html.includes('命中'), true);
    await page.goto(`${server.url}/search?__mirador=search&q=CaseNeedle`);
    check.includes('case insensitive filename and body', await page.html(), 'CaseFile.md');
    await page.goto(`${server.url}/search?__mirador=search&q=HIDDENNEEDLE`);
    const hiddenHtml = await page.html();
    check.eq('hidden and node_modules skipped', hiddenHtml.includes('secret.md') || hiddenHtml.includes('skip.md'), false);
    const zh = await fetchText(`${server.url}/search?__mirador=search&q=${encodeURIComponent('关键词')}`);
    check.includes('chinese search', zh.text, '关键词.md');
    check.includes('search form uses marker', await page.evaluate(`document.querySelector('form')?.querySelector('input[name="__mirador"]')?.value`), 'search');
    await page.close();
  } finally {
    await browser.close();
    await server.stop();
  }
  const temp = await withTempRoot('search', async (root) => {
    await mkdir(join(root, 'many'), { recursive: true });
    for (let i = 0; i < 45; i += 1) {
      await writeFile(join(root, 'many', `batch-${String(i).padStart(2, '0')}.md`), `# batchneedle ${i}\n`);
    }
  });
  const batchServer = await startServer({ root: temp.root });
  try {
    const first = await fetchText(`${batchServer.url}/search?__mirador=search&q=batchneedle`);
    check.includes('progressive first batch capped', first.text, '继续搜索');
    const match = /\/search\?__mirador=search[^"]*cursor=\d+/.exec(first.text);
    check.eq('next cursor link present', Boolean(match), true);
    if (match) {
      const next = await fetchText(`${batchServer.url}${match[0].replaceAll('&amp;', '&')}`);
      check.includes('progressive second batch appends', next.text, 'batch-4');
    }
  } finally {
    await batchServer.stop();
    await temp.cleanup();
  }
}
