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

function paletteFor(theme: 'light' | 'dark'): string {
  const style = document.documentElement.dataset.style === 'classic' ? 'classic' : 'xcode';
  const vars: string[] = [];
  const want = (selector: string): boolean => {
    const text = selector.replace(/\s+/g, ' ');
    if (text === ':root') return true;
    const isClassicBlock = text.includes('[data-style="classic"]');
    if (text.startsWith('html[data-style="classic"]') && !text.includes('data-theme')) {
      return style === 'classic';
    }
    if (theme === 'dark' && text.includes('[data-theme="dark"]')) {
      return style === 'classic' ? isClassicBlock : !isClassicBlock;
    }
    return false;
  };
  const walk = (rules: CSSRuleList): void => {
    for (const rule of Array.from(rules)) {
      if (rule instanceof CSSMediaRule) {
        if (/prefers-color-scheme:\s*dark/.test(rule.media.mediaText) && theme === 'dark') {
          walk(rule.cssRules);
        }
        continue;
      }
      if (!(rule instanceof CSSStyleRule) || !want(rule.selectorText)) continue;
      for (let index = 0; index < rule.style.length; index += 1) {
        const name = rule.style.item(index);
        if (name.startsWith('--')) vars.push(`${name}:${rule.style.getPropertyValue(name)}`);
      }
    }
  };
  for (const sheet of Array.from(document.styleSheets)) {
    try {
      walk(sheet.cssRules);
    } catch {
      // 跨域样式表用不到。
    }
  }
  // 后面的预设 / 深色块覆盖前面的基础色板。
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
html, body { height: auto; overflow: visible; }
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

interface Rendered {
  canvas: HTMLCanvasElement;
  width: number;
  height: number;
  background: string;
}

type Progress = (value: number, label: string) => void;

const nextFrame = (): Promise<void> =>
  new Promise((resolve) => {
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => resolve());
    else window.setTimeout(resolve, 0);
  });

async function renderCanvas(
  article: HTMLElement,
  theme: 'light' | 'dark',
  maxScale: number,
  progress: Progress,
): Promise<Rendered> {
  progress(0.02, '准备字体');
  await document.fonts.ready;

  const rect = article.getBoundingClientRect();
  const width = Math.ceil(rect.width);
  const height = Math.ceil(article.scrollHeight);
  if (!width || !height) throw new Error('正文为空');

  const limit = Math.min(
    maxScale,
    MAX_SIDE / width,
    MAX_SIDE / height,
    Math.sqrt(MAX_AREA / (width * height)),
  );
  const scale = Math.floor(limit * 2) / 2;
  if (!Number.isFinite(scale) || scale < 1) {
    throw new Error('文档过长');
  }

  progress(0.08, '复制正文');
  const clone = article.cloneNode(true) as HTMLElement;
  clone.querySelectorAll('.code-bar .copy-btn, .copy-btn, .zoomdlg, .totop').forEach((node) => node.remove());
  inlineImages(article, clone);
  clone.style.maxWidth = 'none';
  clone.style.width = `${width}px`;
  clone.style.margin = '0';
  clone.style.background = 'transparent';
  clone.style.color = 'inherit';

  progress(0.16, '收集样式');
  const style = document.createElement('style');
  style.textContent = collectCss();

  const wrapper = document.createElement('div');
  wrapper.setAttribute('xmlns', 'http://www.w3.org/1999/xhtml');
  const bodyFont = getComputedStyle(document.body).font;
  const palette = paletteFor(theme);
  const background = theme === 'dark' ? '#1c1c1e' : '#ffffff';
  wrapper.setAttribute(
    'style',
    `width:${width}px;background:${background};color:var(--fg);font:${bodyFont};${palette}`,
  );
  wrapper.appendChild(style);
  wrapper.appendChild(clone);

  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">` +
    `<foreignObject width="100%" height="100%">${new XMLSerializer().serializeToString(wrapper)}` +
    `</foreignObject></svg>`;
  progress(0.26, '绘制画布');
  await nextFrame();
  const image = await loadImage(svg);

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const context = canvas.getContext('2d');
  if (!context) throw new Error('无法创建画布');
  context.fillStyle = background;
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.scale(scale, scale);
  context.drawImage(image, 0, 0);
  progress(0.5, '排版分页');
  await nextFrame();

  return { canvas, width, height, background };
}

async function renderPng(article: HTMLElement, name: string, progress: Progress): Promise<void> {
  const { canvas } = await renderCanvas(article, 'light', MAX_SCALE, progress);
  progress(0.9, '编码图片');
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('无法生成图片');
  download(blob, `${safeName(name)}.png`);
}

const PDF_MARGIN_MM = 14;
const PDF_PAGE_W_MM = 210;
const PDF_PAGE_H_MM = 297;

async function renderPdf(article: HTMLElement, name: string, progress: Progress): Promise<void> {
  const { canvas, width, height, background } = await renderCanvas(article, resolvedTheme(), MAX_SCALE, progress);
  const rgb = background.replace('#', '');
  const backgroundR = parseInt(rgb.slice(0, 2), 16);
  const backgroundG = parseInt(rgb.slice(2, 4), 16);
  const backgroundB = parseInt(rgb.slice(4, 6), 16);
  const { jsPDF } = await import('jspdf');
  const pdf = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait', compress: true });
  const contentW = PDF_PAGE_W_MM - PDF_MARGIN_MM * 2;
  const contentH = PDF_PAGE_H_MM - PDF_MARGIN_MM * 2;
  const mmPerPx = contentW / width;
  const pagePx = Math.floor(contentH / mmPerPx);
  if (pagePx <= 0) throw new Error('文档过长');

  const ratio = canvas.height / height;
  const context = canvas.getContext('2d');
  const rowIsBlank = (data: Uint8ClampedArray, offset: number): boolean => {
    for (let index = offset; index < offset + canvas.width * 4; index += 16) {
      if (
        Math.abs(data[index] - backgroundR) > 8 ||
        Math.abs(data[index + 1] - backgroundG) > 8 ||
        Math.abs(data[index + 2] - backgroundB) > 8
      ) {
        return false;
      }
    }
    return true;
  };
  // 在页尾附近找一段整行空白再下刀，避免把文字切成两半。
  const findCut = (offset: number, preferred: number): number => {
    if (!context || preferred >= height) return Math.min(preferred, height);
    const fromCss = Math.max(offset, preferred - 120);
    const fromY = Math.round(fromCss * ratio);
    const rows = Math.max(1, Math.round(preferred * ratio) - fromY);
    const strip = context.getImageData(0, fromY, canvas.width, rows);
    for (let row = rows - 1; row >= 0; row -= 1) {
      if (rowIsBlank(strip.data, row * canvas.width * 4)) {
        return Math.round((fromY + row) / ratio);
      }
    }
    return preferred;
  };
  const pages = Math.max(1, Math.ceil(height / pagePx));
  for (let offset = 0, page = 0; offset < height; page += 1) {
    const preferred = offset + pagePx;
    const cut = findCut(offset, preferred);
    const sliceH = cut - offset;
    const slice = document.createElement('canvas');
    slice.width = canvas.width;
    slice.height = Math.max(1, Math.round(sliceH * ratio));
    const context = slice.getContext('2d');
    if (!context) throw new Error('无法创建画布');
    context.drawImage(
      canvas,
      0, Math.round(offset * ratio), canvas.width, slice.height,
      0, 0, slice.width, slice.height,
    );
    if (page > 0) pdf.addPage();
    pdf.addImage(
      slice.toDataURL('image/jpeg', 0.95),
      'JPEG',
      PDF_MARGIN_MM,
      PDF_MARGIN_MM,
      contentW,
      sliceH * mmPerPx,
    );
    offset += sliceH;
    progress(0.5 + Math.min(1, offset / height) * 0.45, `写入第 ${page + 1}/${pages} 页`);
    await nextFrame();
  }
  progress(0.98, '生成文件');
  pdf.save(`${safeName(name)}.pdf`);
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
  const buttons = [pngButton, pdfButton, htmlButton].filter(Boolean) as HTMLButtonElement[];
  let busy = false;
  let bar: HTMLElement | null = null;
  let fill: HTMLElement | null = null;

  const updateProgress: Progress = (value, label) => {
    if (!bar || !fill) return;
    const pct = Math.round(Math.max(0, Math.min(1, value)) * 100);
    bar.setAttribute('aria-valuenow', String(pct));
    const text = bar.querySelector<HTMLElement>('.export-progress-label');
    if (text) text.textContent = `${label}… ${pct}%`;
    fill.style.width = `${pct}%`;
  };

  const startProgress = (label: string): void => {
    if (!bar) {
      bar = document.createElement('div');
      bar.className = 'export-progress';
      bar.setAttribute('role', 'progressbar');
      bar.setAttribute('aria-valuemin', '0');
      bar.setAttribute('aria-valuemax', '100');
      bar.setAttribute('aria-label', '导出进度');
      const text = document.createElement('div');
      text.className = 'export-progress-label';
      const track = document.createElement('div');
      track.className = 'export-progress-track';
      fill = document.createElement('div');
      fill.className = 'export-progress-fill';
      track.appendChild(fill);
      bar.append(text, track);
      document.body.appendChild(bar);
    }
    bar.hidden = false;
    updateProgress(0, label);
    for (const button of buttons) button.disabled = true;
  };

  const endProgress = (): void => {
    if (bar) {
      const node = bar;
      bar = null;
      fill = null;
      node.remove();
    }
    for (const button of buttons) {
      if (!button.classList.contains('is-done')) button.disabled = false;
    }
  };

  const begin = (label: string): boolean => {
    if (busy) return false;
    busy = true;
    startProgress(label);
    return true;
  };

  const finish = (): void => {
    busy = false;
    endProgress();
  };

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

  pdfButton?.addEventListener('click', async () => {
    const article = document.querySelector<HTMLElement>('.markdown-body');
    if (!article || !begin('准备导出')) return;
    try {
      await renderPdf(article, name, updateProgress);
      flashDone(pdfButton);
    } catch (error) {
      console.error('[mdview] export pdf failed', error);
      say(error instanceof Error && error.message === '文档过长'
        ? '文档太长，请改用导出图片'
        : '导出失败，请重试');
    } finally {
      finish();
    }
  });

  htmlButton?.addEventListener('click', () => {
    const article = document.querySelector<HTMLElement>('.markdown-body');
    if (!article || !begin('打包文件')) return;
    try {
      const html = buildStandaloneHtml(article, name);
      updateProgress(0.8, '写入文件');
      download(new Blob([html], { type: 'text/html;charset=utf-8' }), `${safeName(name)}.html`);
      flashDone(htmlButton);
    } catch (error) {
      console.error('[mdview] export html failed', error);
      say('导出失败，请重试');
    } finally {
      finish();
    }
  });

  pngButton?.addEventListener('click', async () => {
    const article = document.querySelector<HTMLElement>('.markdown-body');
    if (!article || !begin('准备导出')) return;
    try {
      await renderPng(article, name, updateProgress);
      flashDone(pngButton);
    } catch (error) {
      console.error('[mdview] export png failed', error);
      say(error instanceof Error && error.message === '文档过长'
        ? '文档太长，请改用导出 PDF'
        : '导出失败，请重试');
    } finally {
      finish();
    }
  });
}
