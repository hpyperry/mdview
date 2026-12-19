import { FIXTURES, startServer, launchBrowser, fetchText } from './harness.mjs';
import { join } from 'node:path';

export default async function run(check) {
  const server = await startServer({ root: join(FIXTURES, 'navigation/root') });
  const browser = await launchBrowser();
  try {
    const nav = await fetchText(`${server.url}/_nav?__mirador=nav`);
    check.eq('nav endpoint status', nav.status, 200);
    check.includes('nav endpoint contains root file', nav.text, 'root.md');
    check.includes('nav preloads level 3 placeholder', nav.text, 'level3');
    check.excludes('nav does not preload level 4 deep file', nav.text, 'deep.md');
    const lazy = await fetchText(`${server.url}/_nav?__mirador=nav&dir=${encodeURIComponent('level1/level2/level3')}`);
    check.eq('lazy dir status', lazy.status, 200);
    check.includes('lazy dir returns direct child', lazy.text, 'sibling.md');
    check.includes('lazy dir returns level4 placeholder', lazy.text, 'level4');
    check.excludes('lazy dir does not recurse', lazy.text, 'other.md');
    const active = await fetchText(`${server.url}/_nav?__mirador=nav&active=${encodeURIComponent('level1/level2/level3/level4/deep.md')}`);
    check.includes('active spine includes current file', active.text, 'deep.md');
    const bad = await fetchText(`${server.url}/_nav?__mirador=nav&dir=..`);
    check.eq('unsafe dir rejected', bad.status === 400 || bad.status === 404, true);
    const unmarked = await fetch(`${server.url}/_nav`);
    check.eq('unmarked _nav treated as file path', unmarked.status, 404);
    const page = await browser.openPage();
    await page.setViewport(1440, 900);
    await page.goto(`${server.url}/level1/level2/level3/level4/deep.md`);
    check.eq('nav default closed', await page.evaluate(`document.getElementById('nav-panel')?.getAttribute('aria-hidden') === 'true'`), true);
    await page.evaluate(`document.getElementById('nav-toggle').click()`);
    check.eq('nav opens and shows active file', await page.waitFor(`document.querySelector('#nav-panel .nav-file.is-active')?.textContent?.includes('deep.md')`, 4000), true);
    check.eq('nav has root and sibling entries', await page.evaluate(`document.querySelectorAll('#nav-panel .nav-file').length >= 2`), true);
    await page.setViewport(390, 844);
    await page.goto(`${server.url}/root.md`);
    await page.evaluate(`document.getElementById('nav-toggle').click()`);
    check.eq('mobile nav drawer opens', await page.waitFor(`document.getElementById('nav-panel')?.getAttribute('aria-hidden') === 'false'`, 2000), true);
    await page.close();
  } finally {
    await browser.close();
    await server.stop();
  }
}
