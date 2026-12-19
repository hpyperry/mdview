import { FIXTURES, startServer, launchBrowser, fetchText } from './harness.mjs';
import { join } from 'node:path';

export default async function run(check) {
  const root = join(FIXTURES, 'security/root');
  const trusted = await startServer({ root, mode: 'trusted' });
  const untrusted = await startServer({ root, mode: 'untrusted' });
  const safe = await startServer({ root, mode: 'trusted', extraArgs: ['--safe'] });
  const browser = await launchBrowser();
  try {
    const csp = await fetchText(`${trusted.url}/doc.md`);
    const policy = csp.headers.get('content-security-policy') || '';
    check.includes('strict csp default-src none', policy, "default-src 'none'");
    check.includes('strict csp script nonce only', policy, "script-src 'nonce-");
    check.excludes('strict csp script no self', policy, "script-src 'self'");
    check.includes('strict csp form-action self', policy, "form-action 'self'");
    check.includes('strict csp connect-src self', policy, "connect-src 'self'");
    check.includes('nosniff header', csp.headers.get('x-content-type-options') || '', 'nosniff');
    const interstitial = await fetchText(`${untrusted.url}/doc.md`);
    check.includes('untrusted markdown shows interstitial', interstitial.text, '尚未受信任');
    const raw = await fetchText(`${untrusted.url}/doc.md?raw=1`);
    check.includes('raw bypasses trust interstitial', raw.text, 'class="source-wrap"');
    const download = await fetch(`${untrusted.url}/doc.md?download=1`);
    check.includes('download bypasses trust interstitial', download.headers.get('content-disposition') || '', 'attachment');
    const traversal = await fetch(`${trusted.url}/..%2F..%2Fetc%2Fpasswd`);
    check.eq('traversal rejected', [400, 403, 404].includes(traversal.status), true);
    const marked = await fetchText(`${trusted.url}/search?__mirador=search&q=trusted`);
    check.includes('search marker works', marked.text, '结果');
    const unmarked = await fetch(`${trusted.url}/search`);
    check.eq('unmarked search is file path 404', unmarked.status, 404);
    const navUnmarked = await fetch(`${trusted.url}/_nav`);
    check.eq('unmarked nav is file path 404', navUnmarked.status, 404);
    const safeText = await fetch(`${safe.url}/secret.txt`);
    check.eq('safe mode blocks text', safeText.status, 404);
    const safeMd = await fetch(`${safe.url}/doc.md`);
    check.eq('safe mode allows markdown', safeMd.status, 200);
    const page = await browser.openPage();
    await page.goto(`${trusted.url}/doc.md`);
    check.includes('page csp nonce script renders', await page.html(), 'markdown-body');
    await page.goto(`${trusted.url}/evil.svg`);
    check.eq('direct svg script blocked', await page.waitFor(`document.documentElement.dataset.x === undefined`, 500), true);
    await page.close();
  } finally {
    await browser.close();
    await safe.stop();
    await untrusted.stop();
    await trusted.stop();
  }
}
