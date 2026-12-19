import { FIXTURES, startServer, launchBrowser, fetchText } from './harness.mjs';
import { join } from 'node:path';

export default async function run(check) {
  const server = await startServer({ root: join(FIXTURES, 'export/root') });
  const browser = await launchBrowser();
  try {
    const page = await browser.openPage();
    await page.goto(`${server.url}/doc.md`);
    check.eq('export buttons present', await page.evaluate(`['export-png','export-pdf','export-html'].every((id) => document.getElementById(id) !== null)`), true);
    await page.evaluate(`document.getElementById('export-html').click()`);
    check.eq('export html menu opens', await page.waitFor(`document.querySelectorAll('[role="menuitem"], .export-menu button').length >= 2`, 2000), true);
    const menuText = await page.evaluate(`document.querySelector('.export-menu')?.textContent || document.body.textContent`);
    check.eq('menu has single html and offline package options', menuText.includes('单文件') && menuText.includes('离线包'), true);
    await page.close();
    const prepare = await fetchText(`${server.url}/doc.md?__mirador=offline&prepare=1`, { headers: { Accept: 'application/json' } });
    let data = null;
    try { data = JSON.parse(prepare.text); } catch { /* not json */ }
    check.eq('offline prepare returns token', Boolean(data && data.token), true);
    if (data?.token) {
      const zip = await fetch(`${server.url}/doc.md?__mirador=offline&token=${encodeURIComponent(data.token)}`);
      const bytes = Buffer.from(await zip.arrayBuffer());
      check.eq('offline package download status', zip.status, 200);
      check.eq('offline package zip magic', bytes.subarray(0, 2).toString(), 'PK');
      check.includes('offline package contains assets dir', bytes.toString('latin1'), '_mirador/');
      check.includes('offline package contains linked doc', bytes.toString('latin1'), 'guide.md');
    }
    const rawRender = await fetchText(`${server.url}/doc.md?__mirador=export`);
    check.eq('export render endpoint status', rawRender.status, 200);
    check.includes('export render contains article', rawRender.text, 'markdown-body');
  } finally {
    await browser.close();
    await server.stop();
  }
}
