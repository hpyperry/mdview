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
    await page.close();
  } finally {
    await browser.close();
    await server.stop();
  }
}
