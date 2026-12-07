const MAX_SIDE = 16000;
const MAX_AREA = 120_000_000;
const MAX_SCALE = 2;

function collectCss(): string {
  const parts: string[] = [];
  for (const sheet of Array.from(document.styleSheets)) {
    try {
      for (const rule of Array.from(sheet.cssRules)) parts.push(rule.cssText);
    } catch {
      // Cross-origin stylesheets are not used by mdview.
    }
  }
  return parts.join('\n');
}

function lightPalette(): string {
  const style = document.documentElement.dataset.style;
  const vars: string[] = [];
  for (const sheet of Array.from(document.styleSheets)) {
    let rules: CSSRuleList;
    try {
      rules = sheet.cssRules;
    } catch {
      continue;
    }
    for (const rule of Array.from(rules)) {
      if (!(rule instanceof CSSStyleRule)) continue;
      const isBase = rule.selectorText === ':root';
      const isClassicPreset = style === 'classic' && rule.selectorText === 'html[data-style="classic"]';
      if (!isBase && !isClassicPreset) continue;
      for (let index = 0; index < rule.style.length; index += 1) {
        const name = rule.style.item(index);
        if (name.startsWith('--')) vars.push(`${name}:${rule.style.getPropertyValue(name)}`);
      }
    }
  }
  // 后面的预设覆盖前面的基础色板，导出始终用当前风格的浅色 token。
  return vars.length > 0 ? `${vars.join(';')};` : '';
}

/// 导出 HTML 用的样式：跳过 `@media print`，避免页面打印规则把深色导出改成白底。
function collectExportCss(): string {
  const parts: string[] = [];
  for (const sheet of Array.from(document.styleSheets)) {
    let rules: CSSRuleList;
    try {
      rules = sheet.cssRules;
    } catch {
      continue;
    }
    for (const rule of Array.from(rules)) {
      if (rule instanceof CSSMediaRule && /print/i.test(rule.media.mediaText)) continue;
      parts.push(rule.cssText);
    }
  }
  return parts.join('\n');
}

/// 导出的文件没有 CSP，必须自己拿掉可执行内容。
function sanitizeExport(root: HTMLElement): void {
  root.querySelectorAll('script, iframe, object, embed, link, meta, base, form').forEach((node) => node.remove());
  for (const element of [root, ...Array.from(root.querySelectorAll('*'))]) {
    if (!(element instanceof HTMLElement)) continue;
    for (const attribute of Array.from(element.attributes)) {
      if (/^on/i.test(attribute.name) || attribute.name === 'srcdoc') {
        element.removeAttribute(attribute.name);
      }
    }
    for (const name of ['href', 'src', 'xlink:href']) {
      const value = element.getAttribute(name) || '';
      if (/^\s*(javascript|vbscript|file|data):/i.test(value) && !/^\s*data:image\//i.test(value)) {
        element.removeAttribute(name);
      }
    }
  }
}

function resolvedTheme(): 'light' | 'dark' {
  const explicit = document.documentElement.dataset.theme;
  if (explicit === 'light' || explicit === 'dark') return explicit;
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function buildStandaloneHtml(article: HTMLElement, title: string): string {
  const clone = article.cloneNode(true) as HTMLElement;
  clone.querySelectorAll('.copy-btn, .zoomdlg, .totop').forEach((node) => node.remove());
  sanitizeExport(clone);
  inlineImages(article, clone);

  const theme = resolvedTheme();
  const style = document.documentElement.dataset.style === 'classic' ? 'classic' : 'xcode';
  const base = window.location.origin + window.location.pathname;
  clone.querySelectorAll('a[href]').forEach((node) => {
    const href = node.getAttribute('href') || '';
    if (!href || href.startsWith('#') || /^[a-z][a-z0-9+.-]*:/i.test(href)) return;
    try {
      node.setAttribute('href', new URL(href, base).href);
    } catch {
      // 保留原值，最多是打开不了的相对链接。
    }
  });

  const extra = `
html { background: var(--surface); }
body { margin: 0; background: var(--surface); color: var(--fg); -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body > .doc-prose { padding: 0 16px 48px; }
.doc-prose .markdown-body { max-width: min(1200px, calc(100vw - 32px)); margin: 0 auto; padding: 25px 30px 40px; }
@media print {
  @page { margin: 16mm 14mm; }
  body > .doc-prose { padding: 0; }
  .doc-prose .markdown-body { max-width: none; padding: 0; }
}`;

  return `<!doctype html><html lang="zh-CN" data-style="${style}" data-theme="${theme}">` +
    `<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">` +
    `<title>${escapeHtml(title)}</title><style>${collectExportCss()}\n${extra}</style></head>` +
    `<body><div class="doc-prose">${clone.outerHTML}</div></body></html>`;
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[ch] as string));
}

/// 在独立窗口里打印导出的 HTML：只含正文，且和导出文件完全一致。
function printStandalone(html: string): void {
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const win = window.open(url, '_blank');
  if (!win) {
    URL.revokeObjectURL(url);
    window.print();
    return;
  }
  let printed = false;
  const run = (): void => {
    if (printed) return;
    printed = true;
    try {
      win.focus();
      win.print();
    } catch {
      // 用户可能已经关掉了窗口。
    }
  };
  try {
    if (win.document?.readyState === 'complete') window.setTimeout(run, 60);
    else win.addEventListener('load', () => window.setTimeout(run, 60), { once: true });
  } catch {
    window.setTimeout(run, 300);
  }
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}


function inlineImages(source: HTMLElement, clone: HTMLElement): void {
  const originals = Array.from(source.querySelectorAll('img'));
  const copies = Array.from(clone.querySelectorAll('img'));
  originals.forEach((img, index) => {
    const copy = copies[index];
    if (!copy || !img.complete || !img.naturalWidth || !img.naturalHeight) return;
    try {
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const context = canvas.getContext('2d');
      if (!context) return;
      context.drawImage(img, 0, 0);
      copy.removeAttribute('srcset');
      copy.src = canvas.toDataURL('image/png');
    } catch {
      // Keep the original source; the renderer will simply skip it.
    }
  });
}

function loadImage(svg: string): Promise<HTMLImageElement> {
  const image = new Image();
  return new Promise((resolve, reject) => {
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('无法渲染导出图像'));
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  });
}

function safeName(name: string): string {
  const cleaned = name.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').trim();
  return cleaned || 'document';
}

const CHECK_ICON =
  '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>';
const DONE_MS = 500;
const doneTimers = new WeakMap<HTMLElement, number>();

/// Swap the action icon to a check, disable it briefly, then restore it.
/// The short lock prevents a second click/tap from firing the same action.
function flashDone(target: HTMLElement): void {
  if (target.classList.contains('is-done')) return;
  const icon = target.querySelector<SVGElement>('svg.icon');
  if (!icon) return;
  if (!target.dataset.originalIcon) target.dataset.originalIcon = icon.outerHTML;
  icon.outerHTML = CHECK_ICON;
  target.classList.add('is-done');
  if (target instanceof HTMLButtonElement) {
    target.disabled = true;
  } else {
    target.setAttribute('aria-disabled', 'true');
  }
  const existing = doneTimers.get(target);
  if (existing) window.clearTimeout(existing);
  const timer = window.setTimeout(() => {
    const current = target.querySelector<SVGElement>('svg.icon');
    if (current && target.dataset.originalIcon) current.outerHTML = target.dataset.originalIcon;
    target.classList.remove('is-done');
    target.removeAttribute('aria-disabled');
    if (target instanceof HTMLButtonElement) target.disabled = false;
    delete target.dataset.originalIcon;
    doneTimers.delete(target);
  }, DONE_MS);
  doneTimers.set(target, timer);
}

function download(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function renderPng(article: HTMLElement, name: string): Promise<void> {
  await document.fonts.ready;

  const rect = article.getBoundingClientRect();
  const width = Math.ceil(rect.width);
  const height = Math.ceil(article.scrollHeight);
  if (!width || !height) throw new Error('正文为空');

  const limit = Math.min(
    MAX_SCALE,
    MAX_SIDE / width,
    MAX_SIDE / height,
    Math.sqrt(MAX_AREA / (width * height)),
  );
  const scale = Math.floor(limit * 2) / 2;
  if (!Number.isFinite(scale) || scale < 1) {
    throw new Error('文档过长');
  }

  const clone = article.cloneNode(true) as HTMLElement;
  clone.querySelectorAll('.code-bar, .copy-btn, .zoomdlg, .totop').forEach((node) => node.remove());
  inlineImages(article, clone);
  clone.style.maxWidth = 'none';
  clone.style.width = `${width}px`;
  clone.style.margin = '0';
  clone.style.background = '#ffffff';
  clone.style.color = '#1f2328';

  const style = document.createElement('style');
  style.textContent = collectCss();

  const wrapper = document.createElement('div');
  wrapper.setAttribute('xmlns', 'http://www.w3.org/1999/xhtml');
  const bodyFont = getComputedStyle(document.body).font;
  wrapper.setAttribute(
    'style',
    `width:${width}px;background:#ffffff;color:#1f2328;font:${bodyFont};${lightPalette()}`,
  );
  wrapper.appendChild(style);
  wrapper.appendChild(clone);

  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">` +
    `<foreignObject width="100%" height="100%">${new XMLSerializer().serializeToString(wrapper)}` +
    `</foreignObject></svg>`;
  const image = await loadImage(svg);

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const context = canvas.getContext('2d');
  if (!context) throw new Error('无法创建画布');
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.scale(scale, scale);
  context.drawImage(image, 0, 0);

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('无法生成图片');
  download(blob, `${safeName(name)}.png`);
}

export function mountExport(): void {
  const pngButton = document.getElementById('export-png') as HTMLButtonElement | null;
  const pdfButton = document.getElementById('export-pdf') as HTMLButtonElement | null;
  const htmlButton = document.getElementById('export-html') as HTMLButtonElement | null;
  if (!pngButton && !pdfButton && !htmlButton) return;

  const status = document.createElement('span');
  status.className = 'export-status';
  status.setAttribute('role', 'status');
  status.setAttribute('aria-live', 'polite');
  (pdfButton ?? htmlButton ?? pngButton)?.parentElement?.appendChild(status);

  const name = pngButton?.dataset.exportName || document.title.replace(/ · mdview$/, '');
  const downloadLink = document.querySelector<HTMLAnchorElement>(
    '.island-actions a.action[href*="?download=1"], .more-panel a.action[href*="?download=1"]',
  );
  let timer = 0;

  const say = (message: string, duration = 4000): void => {
    status.textContent = message;
    window.clearTimeout(timer);
    if (message) timer = window.setTimeout(() => { status.textContent = ''; }, duration);
  };

  downloadLink?.addEventListener('click', (event) => {
    if (downloadLink.classList.contains('is-done')) {
      event.preventDefault();
      return;
    }
    flashDone(downloadLink);
  });

  pdfButton?.addEventListener('click', () => {
    const article = document.querySelector<HTMLElement>('.markdown-body');
    if (!article) return;
    try {
      printStandalone(buildStandaloneHtml(article, name));
    } catch (error) {
      console.error('[mdview] export pdf failed', error);
      say('导出失败，请重试');
    }
  });

  htmlButton?.addEventListener('click', () => {
    const article = document.querySelector<HTMLElement>('.markdown-body');
    if (!article || htmlButton.dataset.busy === '1') return;
    htmlButton.dataset.busy = '1';
    htmlButton.disabled = true;
    try {
      const html = buildStandaloneHtml(article, name);
      download(new Blob([html], { type: 'text/html;charset=utf-8' }), `${safeName(name)}.html`);
      flashDone(htmlButton);
    } catch (error) {
      console.error('[mdview] export html failed', error);
      say('导出失败，请重试');
    } finally {
      delete htmlButton.dataset.busy;
      if (!htmlButton.classList.contains('is-done')) htmlButton.disabled = false;
    }
  });

  pngButton?.addEventListener('click', async () => {
    const article = document.querySelector<HTMLElement>('.markdown-body');
    if (!article || pngButton.dataset.busy === '1') return;
    pngButton.dataset.busy = '1';
    pngButton.disabled = true;
    try {
      await renderPng(article, name);
      flashDone(pngButton);
    } catch (error) {
      console.error('[mdview] export png failed', error);
      say(error instanceof Error && error.message === '文档过长'
        ? '文档太长，请改用导出 PDF'
        : '导出失败，请重试');
    } finally {
      delete pngButton.dataset.busy;
      if (!pngButton.classList.contains('is-done')) pngButton.disabled = false;
    }
  });
}
