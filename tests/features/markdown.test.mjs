import { FIXTURES, startServer, launchBrowser, fetchText } from './harness.mjs';
import { join } from 'node:path';

export default async function run(check) {
  const server = await startServer({ root: join(FIXTURES, 'markdown/root') });
  const browser = await launchBrowser();
  try {
    const page = await browser.openPage();
    await page.goto(`${server.url}/index.md`);
    check.eq('heading id/anchor', await page.evaluate(`(() => { const h = document.querySelector('.markdown-body h1'); return [h?.id, h?.querySelector('.anchor')?.getAttribute('href')]; })()`), ['markdown-fixture', '#markdown-fixture']);
    check.eq('task list readonly checkboxes', await page.evaluate(`[...document.querySelectorAll('.markdown-body .task-list-item input[type=checkbox]')].map((b) => [b.disabled, b.checked])`), [[true, true], [true, false]]);
    check.eq('table cells use text-align style', await page.evaluate(`[...document.querySelectorAll('.markdown-body td')].every((td) => td.style.textAlign !== '')`), true);
    check.eq('code fence language class', await page.evaluate(`document.querySelector('.markdown-body code.language-python') !== null`), true);
    check.eq('extensions render', await page.evaluate(`(() => ({ alert: !!document.querySelector('.markdown-alert'), dl: !!document.querySelector('.markdown-body dl'), footnote: !!document.querySelector('.footnotes'), mark: document.querySelector('mark')?.textContent, ins: !!document.querySelector('ins'), spoiler: !!document.querySelector('.spoiler'), math: !!document.querySelector('[data-math-style]') }))()`), { alert: true, dl: true, footnote: true, mark: 'highlight', ins: true, spoiler: true, math: true });
    check.eq('relative link rewritten', await page.evaluate(`document.querySelector('.markdown-body a[href="/guide.md"]') !== null`), true);
    check.eq('image wrapped and points to fixture', await page.evaluate(`document.querySelector('.markdown-body a.zoom[href="/img.png"] img[src="/img.png"]') !== null`), true);
    check.eq('raw HTML passthrough', await page.evaluate(`document.querySelector('.markdown-body .raw-html b')?.textContent`), 'html');
    check.eq('no external resource requests', await page.evaluate(`performance.getEntriesByType('resource').every((r) => r.name.startsWith(location.origin) || r.name.startsWith('data:'))`), true);
    const bad = await fetchText(`${server.url}/bad-links.md`);
    check.excludes('javascript link rejected', bad.text, 'href="javascript:');
    check.excludes('non-image data link rejected', bad.text, 'href="data:text/html');
    check.includes('data:image image allowed', bad.text, 'data:image/png;base64');
    const raw = await fetchText(`${server.url}/index.md?raw=1`);
    check.includes('raw markdown anchor', raw.text, 'id="L1"');
    await page.close();
  } finally {
    await browser.close();
    await server.stop();
  }
}
