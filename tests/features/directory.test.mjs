import { FIXTURES, startServer, launchBrowser, fetchText } from './harness.mjs';
import { join } from 'node:path';

export default async function run(check) {
  const server = await startServer({ root: join(FIXTURES, 'directory/root') });
  const browser = await launchBrowser();
  try {
    const page = await browser.openPage();
    await page.goto(`${server.url}/`);
    check.includes('directory header present', await page.html(), 'class="dir-head"');
    check.eq('sort controls present', await page.evaluate(`['name','size','time'].every((k) => document.querySelector('[data-sort="' + k + '"]') !== null)`), true);
    check.eq('folders and files listed', await page.evaluate(`document.querySelectorAll('.dir-row').length >= 10`), true);
    check.eq('file type icons rendered', await page.evaluate(`document.querySelectorAll('.file-type-icon').length >= 8`), true);
    check.eq('media row marked', await page.evaluate(`document.querySelector('.dir-row[data-media="image"]') !== null`), true);
    await page.goto(`${server.url}/sub/`);
    check.includes('no implicit index', await page.html(), 'index.html');
    check.includes('no group headings', await page.html(), 'class="dir-list"');
    const redirect = await fetch(`${server.url}/sub`, { redirect: 'manual' });
    check.eq('directory missing slash redirects', redirect.status, 301);
    const fileSlash = await fetch(`${server.url}/a.md/`);
    check.eq('file trailing slash is 404', fileSlash.status, 404);
    const dl = await fetch(`${server.url}/sample.rs?download=1`);
    check.includes('download disposition', dl.headers.get('content-disposition') || '', 'attachment');
    check.includes('download filename', dl.headers.get('content-disposition') || '', 'sample.rs');
    const zip = await fetch(`${server.url}/alpha/?zip=1`);
    check.eq('folder zip entry available', zip.status, 200);
    const pdf = await fetch(`${server.url}/sample.pdf`);
    check.includes('pdf inline mime', pdf.headers.get('content-type') || '', 'application/pdf');
    const img = await fetch(`${server.url}/image.png`);
    check.eq('image inline 200', img.status, 200);
    await page.goto(`${server.url}/a%23b.md`);
    check.includes('hash filename reachable', await page.html(), 'a#b.md');

    await page.setViewport(1440, 480);
    await page.goto(`${server.url}/`);
    check.eq('directory header sticky', await page.evaluate(`getComputedStyle(document.querySelector('.dir-head')).position`), 'sticky');
    check.eq('directory header opaque background', await page.evaluate(`(() => { const s = getComputedStyle(document.querySelector('.dir-head')); return s.backgroundColor !== 'rgba(0, 0, 0, 0)' && s.backgroundColor !== 'transparent'; })()`), true);
    check.eq('directory header flush at rest', await page.evaluate(`(() => { const card = document.querySelector('.content-card'); const head = document.querySelector('.dir-head'); const cr = card.getBoundingClientRect(); const hr = head.getBoundingClientRect(); return Math.abs(hr.top - (cr.top + card.clientTop)) <= 0.5; })()`), true);
    await page.evaluate(`(() => { const card = document.querySelector('.content-card'); card.scrollTop = 240; })()`);
    check.eq('directory header stays at card top after scroll', await page.waitFor(`(() => { const card = document.querySelector('.content-card'); const head = document.querySelector('.dir-head'); const cr = card.getBoundingClientRect(); const hr = head.getBoundingClientRect(); return card.scrollTop > 0 && Math.abs(hr.top - (cr.top + card.clientTop)) <= 0.5; })()`, 2000), true);
    check.eq('scrollbar stays inside island right edge', await page.evaluate(`(() => { const card = document.querySelector('.content-card').getBoundingClientRect(); const rail = document.querySelector('.card-scrollbar'); const thumb = rail.querySelector('.card-scrollbar-thumb'); return rail.getBoundingClientRect().right <= card.right - 8 && thumb.getBoundingClientRect().right <= card.right - 10; })()`), true);
    check.eq('back-to-top clears scrollbar gap', await page.evaluate(`(() => { const rail = document.querySelector('.card-scrollbar').getBoundingClientRect(); const top = document.querySelector('.totop').getBoundingClientRect(); return top.right <= rail.left - 8; })()`), true);

    await page.setViewport(390, 600);
    await page.goto(`${server.url}/`);
    await page.evaluate(`window.scrollTo(0, 240)`);
    check.eq('mobile directory header sticks below topbar', await page.waitFor(`(() => { const head = document.querySelector('.dir-head').getBoundingClientRect(); const topbar = document.querySelector('.topbar').getBoundingClientRect(); return window.scrollY > 0 && head.top >= topbar.bottom - 1 && head.top <= topbar.bottom + 16; })()`, 2000), true);
    await page.close();
  } finally {
    await browser.close();
    await server.stop();
  }
}
