import { FIXTURES, startServer, launchBrowser, fetchText, freePort, waitHttp } from './harness.mjs';
import { join } from 'node:path';

export default async function run(check) {
  const root = join(FIXTURES, 'html/root');
  const trusted = await startServer({ root, mode: 'trusted' });
  const htmlPort = await freePort();
  const untrusted = await startServer({ root, mode: 'untrusted', extraArgs: ['--html-port', String(htmlPort)] });
  const browser = await launchBrowser();
  try {
    const raw = await fetch(`${trusted.url}/index.html`);
    const rawText = await raw.text();
    check.eq('trusted html raw status', raw.status, 200);
    check.includes('trusted html returns original', rawText, 'HTML second origin');
    check.eq('trusted html has no CSP', raw.headers.get('content-security-policy'), null);
    check.includes('trusted html mime', raw.headers.get('content-type') || '', 'text/html');
    const redirect = await fetch(`${untrusted.url}/index.html`, { redirect: 'manual' });
    check.eq('untrusted html redirects to second origin', redirect.status, 302);
    const location = redirect.headers.get('location') || '';
    check.includes('second origin location is separate port', location, `127.0.0.1:${htmlPort}`);
    check.eq('second origin reachable', await waitHttp(location.replace(/\/index\.html$/, '/')), true);
    const origin = location.replace(/\/index\.html$/, '');
    const originHtml = await fetchText(`${origin}/index.html`);
    check.eq('second origin html status', originHtml.status, 200);
    check.eq('second origin html has no CSP', originHtml.headers.get('content-security-policy'), null);
    const css = await fetch(`${origin}/app.css`);
    check.includes('second origin css mime', css.headers.get('content-type') || '', 'text/css');
    const dir = await fetch(`${origin}/`);
    check.eq('second origin directory 404', dir.status, 404);
    const nav = await fetch(`${origin}/_nav?__mirador=nav`);
    check.eq('second origin has no internal nav route', nav.status, 404);
    const svg = await fetch(`${trusted.url}/evil.svg`);
    check.includes('svg direct open sandbox csp', svg.headers.get('content-security-policy') || '', 'sandbox');
    const source = await fetchText(`${untrusted.url}/index.html?raw=1`);
    check.includes('untrusted html source page on main origin', source.text, 'class="source-wrap"');
    check.includes('source preview points to second origin', source.text, 'http://127.0.0.1:' + htmlPort);
    const jsSub = await fetch(`${trusted.url}/docs.js`, { headers: { Accept: '*/*' } });
    check.includes('legacy subresource js mime', jsSub.headers.get('content-type') || '', 'javascript');
    const page = await browser.openPage();
    await page.goto(`${origin}/index.html`);
    check.eq('second origin module script runs', await page.waitFor(`document.getElementById('module')?.textContent === 'module: ok'`, 3000), true);
    check.eq('second origin storage works', await page.waitFor(`document.getElementById('storage')?.textContent === 'storage: ok'`, 3000), true);
    check.eq('second origin fetch works', await page.waitFor(`document.getElementById('fetch')?.textContent === 'fetch: ok'`, 3000), true);
    await page.goto(`${origin}/legacy.html`);
    check.eq('legacy script runs in second origin', await page.waitFor(`document.getElementById('app')?.textContent === 'ok'`, 3000), true);
    await page.close();
  } finally {
    await browser.close();
    await untrusted.stop();
    await trusted.stop();
  }
}
