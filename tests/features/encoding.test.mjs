import { FIXTURES, startServer, launchBrowser, fetchText } from './harness.mjs';
import { join } from 'node:path';

export default async function run(check) {
  const server = await startServer({ root: join(FIXTURES, 'encoding/root') });
  const browser = await launchBrowser();
  try {
    const gbk = await fetchText(`${server.url}/gbk.md`);
    check.eq('gbk markdown status', gbk.status, 200);
    check.includes('gbk decoded preview', gbk.text, '中文');
    check.includes('gbk detected label', gbk.text, 'GBK');
    const gbkText = await fetchText(`${server.url}/gbk.txt`);
    check.includes('gbk text source label', gbkText.text, 'GBK');
    const utf16 = await fetchText(`${server.url}/utf16.md`);
    check.includes('utf16 decoded preview', utf16.text, 'UTF-16');
    const raw = await fetch(`${server.url}/gbk.txt?download=1`);
    check.includes('download charset uses detection', (raw.headers.get('content-type') || '').toLowerCase(), 'charset=gbk');
    const utf32 = await fetch(`${server.url}/utf32le.txt`);
    check.includes('utf32 treated as binary', utf32.headers.get('content-type') || '', 'application/octet-stream');
    const utf32Bytes = Buffer.from(await utf32.arrayBuffer());
    check.eq('utf32 bytes preserved', utf32Bytes.equals((await import('node:fs')).readFileSync('tests/fixtures/encoding/root/utf32le.txt')), true);
    const page = await browser.openPage();
    await page.goto(`${server.url}/gbk.md`);
    check.eq('encoding chip rendered', await page.evaluate(`document.querySelector('.doc-encoding')?.textContent.toUpperCase().includes('GBK')`), true);
    await page.close();
  } finally {
    await browser.close();
    await server.stop();
  }
}
