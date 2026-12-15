import { showToast } from '../utils';

const MAX_SIDE = 16000;
const MAX_AREA = 120_000_000;
const MAX_SCALE = 2;
const IMAGE_WAIT_MS = 3000;
const DEFAULT_EXPORT_MAX_BYTES = 50 * 1024 * 1024;
const EXPORT_FETCH_TIMEOUT_MS = 3000;

interface ExportBudget {
  limit: number;
  used: number;
}

function createExportBudget(limit: number): ExportBudget {
  return { limit, used: 0 };
}

function reserveExportBytes(budget: ExportBudget, bytes: number): boolean {
  if (budget.limit > 0 && budget.used + bytes > budget.limit) return false;
  budget.used += Math.max(0, bytes);
  return true;
}

function releaseExportBytes(budget: ExportBudget, bytes: number): void {
  budget.used = Math.max(0, budget.used - Math.max(0, bytes));
}

function readExportMaxBytes(button: HTMLButtonElement | null): number {
  const raw = button?.dataset.exportMaxBytes;
  if (raw === undefined || raw.trim() === '') return DEFAULT_EXPORT_MAX_BYTES;
  const value = Number(raw);
  return Number.isFinite(value) && value >= 0 ? Math.floor(value) : DEFAULT_EXPORT_MAX_BYTES;
}

const IMAGE_EXTENSION_MIME: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  svg: 'image/svg+xml',
  webp: 'image/webp',
  avif: 'image/avif',
  bmp: 'image/bmp',
  ico: 'image/x-icon',
};

function normalizeImageMime(value: string | null | undefined): string {
  if (!value) return '';
  const mime = value.split(';')[0].trim().toLowerCase();
  return /^image\/[a-z0-9.+-]+$/.test(mime) ? mime : '';
}

function imageMimeFromUrl(url: string): string {
  try {
    const match = /\.([a-z0-9]+)$/i.exec(new URL(url).pathname);
    return match ? IMAGE_EXTENSION_MIME[match[1].toLowerCase()] || '' : '';
  } catch {
    return '';
  }
}

function sniffImageMime(bytes: Uint8Array): string {
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47
    && bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a) return 'image/png';
  if (bytes.length >= 6 && bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46) return 'image/gif';
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  if (bytes.length >= 12 && bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46
    && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50) return 'image/webp';
  if (bytes.length >= 2 && bytes[0] === 0x42 && bytes[1] === 0x4d) return 'image/bmp';
  if (bytes.length >= 4 && bytes[0] === 0x00 && bytes[1] === 0x00 && bytes[2] === 0x01 && bytes[3] === 0x00) return 'image/x-icon';
  if (bytes.length >= 12 && bytes[4] === 0x66 && bytes[5] === 0x74 && bytes[6] === 0x79 && bytes[7] === 0x70) {
    const brand = String.fromCharCode(...bytes.slice(8, 12));
    if (brand === 'avif' || brand === 'avis') return 'image/avif';
  }
  const head = new TextDecoder('utf-8', { fatal: false }).decode(bytes.slice(0, 1024)).trimStart().toLowerCase();
  if (head.startsWith('<svg') || (head.startsWith('<?xml') && head.includes('<svg'))) return 'image/svg+xml';
  return '';
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(reader.error || new Error('read failed'));
    reader.readAsDataURL(blob);
  });
}

async function fetchImageAsDataUri(url: string, budget: ExportBudget): Promise<string | null> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), EXPORT_FETCH_TIMEOUT_MS);
  try {
    const response = await fetch(url, { credentials: 'same-origin', signal: controller.signal });
    if (!response.ok) return null;
    const rawBlob = await response.blob();
    let bytes: ArrayBuffer | null = null;
    let mime = normalizeImageMime(rawBlob.type) || imageMimeFromUrl(url);
    if (!mime) {
      bytes = await rawBlob.arrayBuffer();
      mime = sniffImageMime(new Uint8Array(bytes));
    }
    if (!mime) return null;
    const prefix = `data:${mime};base64,`;
    const estimate = prefix.length + 4 * Math.ceil(rawBlob.size / 3);
    if (!reserveExportBytes(budget, estimate)) return null;
    try {
      const typed = rawBlob.type === mime
        ? rawBlob
        : new Blob([bytes ?? await rawBlob.arrayBuffer()], { type: mime });
      const dataUrl = await blobToDataUrl(typed);
      if (!dataUrl.startsWith(prefix)) throw new Error('unexpected data uri');
      if (dataUrl.length > estimate) {
        if (!reserveExportBytes(budget, dataUrl.length - estimate)) {
          releaseExportBytes(budget, estimate);
          return null;
        }
      } else if (dataUrl.length < estimate) {
        releaseExportBytes(budget, estimate - dataUrl.length);
      }
      return dataUrl;
    } catch {
      releaseExportBytes(budget, estimate);
      return null;
    }
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

async function rewriteImageUrl(value: string, base: string, budget: ExportBudget): Promise<string> {
  const trimmed = value.trim();
  if (!trimmed || trimmed.startsWith('#') || /^data:/i.test(trimmed)) return value;
  if (/^[a-z][a-z0-9+.-]*:/i.test(trimmed) && !/^https?:/i.test(trimmed)) return value;
  let resolved: string;
  try {
    resolved = new URL(trimmed, base).href;
  } catch {
    return value;
  }
  const embedded = await fetchImageAsDataUri(resolved, budget);
  return embedded ?? resolved;
}

interface SrcsetCandidate {
  url: string;
  descriptor: string;
}

function parseSrcset(value: string): SrcsetCandidate[] | null {
  const candidates: SrcsetCandidate[] = [];
  let index = 0;
  const length = value.length;
  while (index < length) {
    while (index < length && (/[\s,]/.test(value[index]))) index += 1;
    if (index >= length) break;
    const start = index;
    const isData = value.slice(index, index + 5).toLowerCase() === 'data:';
    while (index < length && !(isData ? /\s/.test(value[index]) : /[\s,]/.test(value[index]))) index += 1;
    const url = value.slice(start, index);
    if (!url) return null;
    while (index < length && /\s/.test(value[index])) index += 1;
    const descriptorStart = index;
    while (index < length && value[index] !== ',') index += 1;
    const descriptor = value.slice(descriptorStart, index).trim();
    if (index < length && value[index] === ',') index += 1;
    candidates.push({ url, descriptor });
  }
  return candidates.length > 0 ? candidates : null;
}

async function rewriteSrcset(value: string, base: string, budget: ExportBudget): Promise<string> {
  const candidates = parseSrcset(value);
  if (!candidates) return value;
  const rewritten: string[] = [];
  for (const candidate of candidates) {
    const url = await rewriteImageUrl(candidate.url, base, budget);
    rewritten.push(candidate.descriptor ? `${url} ${candidate.descriptor}` : url);
  }
  return rewritten.join(', ');
}

async function embedImages(root: HTMLElement, base: string, budget: ExportBudget): Promise<void> {
  const nodes = Array.from(root.querySelectorAll<HTMLElement>('img[src], img[srcset], picture source[srcset]'));
  for (const node of nodes) {
    const src = node.getAttribute('src');
    if (src !== null) node.setAttribute('src', await rewriteImageUrl(src, base, budget));
    const srcset = node.getAttribute('srcset');
    if (srcset !== null) node.setAttribute('srcset', await rewriteSrcset(srcset, base, budget));
  }
}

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

type ExportTheme = 'light' | 'dark';
type ExportStyle = 'xcode' | 'classic';

interface CssFilter {
  root: HTMLElement;
  theme: ExportTheme;
  style: ExportStyle;
}

const DYNAMIC_PSEUDO =
  /:(hover|focus-visible|focus-within|focus|active|visited|target|checked|disabled|enabled|indeterminate|valid|invalid|required|optional|read-only|read-write|placeholder-shown|autofill|link|any-link|default|fullscreen|user-invalid|user-valid)(?![-\w])(?:\([^)]*\))?/gi;
const PSEUDO_ELEMENT =
  /::[\w-]+(?:\([^)]*\))?|:(before|after|first-line|first-letter)\b/gi;

/// 选择器可能带顶层逗号，但 :is()/:not() 内部也会出现逗号。
function splitSelectorList(text: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let quote = '';
  let start = 0;
  for (let index = 0; index < text.length; index += 1) {
    const ch = text[index];
    if (quote) {
      if (ch === quote && text[index - 1] !== '\\') quote = '';
      continue;
    }
    if (ch === '"' || ch === "'") quote = ch;
    else if (ch === '(' || ch === '[') depth += 1;
    else if (ch === ')' || ch === ']') depth -= 1;
    else if (ch === ',' && depth === 0) {
      parts.push(text.slice(start, index).trim());
      start = index + 1;
    }
  }
  parts.push(text.slice(start).trim());
  return parts.filter(Boolean);
}

/// 只命中 html/body/:root 本身的选择器（不含后代/子元素组合）。
function isRootSelector(selector: string): boolean {
  const text = selector.trim();
  if (!/^(?::root|html|body)(?=$|[.#[:])/.test(text)) return false;
  let depth = 0;
  let quote = '';
  for (let index = 0; index < text.length; index += 1) {
    const ch = text[index];
    if (quote) {
      if (ch === quote && text[index - 1] !== '\\') quote = '';
      continue;
    }
    if (ch === '"' || ch === "'") quote = ch;
    else if (ch === '(' || ch === '[') depth += 1;
    else if (ch === ')' || ch === ']') depth -= 1;
    else if (depth === 0 && (/\s/.test(ch) || ch === '>' || ch === '+' || ch === '~')) return false;
  }
  return true;
}

function rootSelectorAllowed(selector: string, filter: CssFilter): boolean {
  const base = selector.replace(/:not\([^)]*\)/g, '');
  const style = /\[data-style=["']?([\w-]+)/.exec(base);
  if (style && style[1] !== filter.style) return false;
  const theme = /\[data-theme=["']?([\w-]+)/.exec(base);
  if (theme && theme[1] !== filter.theme) return false;
  return true;
}

function selectorMatches(selector: string, root: HTMLElement): boolean {
  const cleaned = selector.replace(PSEUDO_ELEMENT, '').replace(DYNAMIC_PSEUDO, '').trim();
  if (!cleaned) return false;
  try {
    return root.matches(cleaned) || root.querySelector(cleaned) !== null;
  } catch {
    // 旧内核不认识的选择器保留下来，交给浏览器自己忽略。
    return true;
  }
}

function keepExportRule(selectorText: string, filter: CssFilter): boolean {
  return splitSelectorList(selectorText).some((selector) => {
    if (isRootSelector(selector)) return rootSelectorAllowed(selector, filter);
    return selectorMatches(selector, filter.root);
  });
}

/// 导出 HTML 用的样式：跳过 `@media print`，并按导出正文与当前主题裁剪规则。
function collectExportCss(filter: CssFilter): string {
  const collect = (rules: CSSRuleList): string[] => {
    const parts: string[] = [];
    for (const rule of Array.from(rules)) {
      if (rule instanceof CSSMediaRule) {
        const media = rule.media.mediaText;
        if (/print/i.test(media)) continue;
        if (/prefers-color-scheme:\s*dark/i.test(media) && filter.theme !== 'dark') continue;
        const inner = collect(rule.cssRules);
        if (inner.length > 0) parts.push(`@media ${media} {\n${inner.join('\n')}\n}`);
        continue;
      }
      if (rule instanceof CSSSupportsRule) {
        const inner = collect(rule.cssRules);
        if (inner.length > 0) parts.push(`@supports ${rule.conditionText} {\n${inner.join('\n')}\n}`);
        continue;
      }
      if (rule instanceof CSSStyleRule) {
        if (keepExportRule(rule.selectorText, filter)) parts.push(rule.cssText);
        continue;
      }
      if (rule.cssText) parts.push(rule.cssText);
    }
    return parts;
  };

  const parts: string[] = [];
  for (const sheet of Array.from(document.styleSheets)) {
    let rules: CSSRuleList;
    try {
      rules = sheet.cssRules;
    } catch {
      continue;
    }
    parts.push(...collect(rules));
  }
  return parts.join('\n');
}

const CODE_LANG_ICON =
  '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="m8 9-3 3 3 3"/><path d="m16 9 3 3-3 3"/></svg>';
const COPY_ICON =
  '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>';

const EXPORT_COPY_SCRIPT = `<script>(function () {
  var NS = 'http://www.w3.org/2000/svg';
  document.documentElement.classList.remove('no-export-js');
  function legacyCopy(text) {
    var area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.top = '-1000px';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    var copied = false;
    try { copied = typeof document.execCommand === 'function' && document.execCommand('copy'); } catch (error) { copied = false; }
    area.remove();
    if (!copied) throw new Error('copy failed');
  }
  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText && window.isSecureContext) {
      try {
        return navigator.clipboard.writeText(text).catch(function () { legacyCopy(text); });
      } catch (error) {
        return Promise.reject(error);
      }
    }
    return new Promise(function (resolve, reject) {
      try { legacyCopy(text); resolve(); } catch (error) { reject(error); }
    });
  }
  function setIcon(button, state) {
    var svg = button.querySelector('svg');
    if (!svg) return;
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    if (state === 'done') {
      var check = document.createElementNS(NS, 'path');
      check.setAttribute('d', 'M20 6 9 17l-5-5');
      svg.appendChild(check);
      return;
    }
    if (state === 'fail') {
      var cross = document.createElementNS(NS, 'path');
      cross.setAttribute('d', 'M4 4l16 16M20 4 4 20');
      svg.appendChild(cross);
      return;
    }
    var rect = document.createElementNS(NS, 'rect');
    rect.setAttribute('x', '9');
    rect.setAttribute('y', '9');
    rect.setAttribute('width', '11');
    rect.setAttribute('height', '11');
    rect.setAttribute('rx', '2');
    svg.appendChild(rect);
    var path = document.createElementNS(NS, 'path');
    path.setAttribute('d', 'M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1');
    svg.appendChild(path);
  }
  function setState(button, state) {
    var label = button.querySelector('.copy-label');
    if (label) label.textContent = state === 'done' ? '已复制' : state === 'fail' ? '复制失败' : '复制';
    setIcon(button, state);
    if (button.__mdviewCopyTimer) window.clearTimeout(button.__mdviewCopyTimer);
    if (state === 'idle') {
      button.__mdviewCopyTimer = 0;
      return;
    }
    button.__mdviewCopyTimer = window.setTimeout(function () { setState(button, 'idle'); }, 1200);
  }
  document.addEventListener('click', function (event) {
    var target = event.target;
    var button = target && target.closest ? target.closest('.copy-btn') : null;
    if (!button) return;
    var block = button.closest('.code-block');
    var code = block ? block.querySelector('pre > code') : null;
    if (!code) return;
    event.preventDefault();
    var text = code.textContent || '';
    copyText(text).then(function () { setState(button, 'done'); }, function () { setState(button, 'fail'); });
  });
})();</script>`;

function codeLanguage(code: HTMLElement): string {
  const match = (code.className || '').match(/(?:^|\s)language-([\w-]+)/);
  return match ? match[1] : '代码';
}

/// 导出页没有 mdview 的 code island，给每个代码块补上语言条与复制按钮结构。
function prepareCodeBlocks(root: HTMLElement): void {
  const codes = Array.from(root.querySelectorAll<HTMLElement>('pre > code'));
  for (const code of codes) {
    const pre = code.parentElement;
    if (!pre) continue;
    let block = pre.closest<HTMLElement>('.code-block');
    if (!block) {
      block = document.createElement('div');
      block.className = 'code-block';
      pre.parentNode?.insertBefore(block, pre);
      block.appendChild(pre);
    }
    let bar = Array.from(block.children).find(
      (child): child is HTMLElement => child instanceof HTMLElement && child.classList.contains('code-bar'),
    ) || null;
    if (!bar) {
      bar = document.createElement('div');
      bar.className = 'code-bar';
      block.insertBefore(bar, pre);
    }
    const skipped = code.dataset.highlightSkipped === '1'
      || Boolean(code.textContent && code.textContent.length > 256 * 1024);
    const lang = document.createElement('span');
    lang.className = 'lang';
    lang.innerHTML = CODE_LANG_ICON;
    lang.appendChild(document.createTextNode(`${codeLanguage(code)}${skipped ? ' · 高亮已关闭' : ''}`));
    const button = document.createElement('button');
    button.className = 'copy-btn';
    button.type = 'button';
    button.setAttribute('aria-label', '复制代码');
    button.innerHTML = `${COPY_ICON}<span class="copy-label">复制</span>`;
    bar.textContent = '';
    bar.append(lang, button);
  }
}

function resolvedTheme(): 'light' | 'dark' {
  const explicit = document.documentElement.dataset.theme;
  if (explicit === 'light' || explicit === 'dark') return explicit;
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

async function buildStandaloneHtml(article: HTMLElement, title: string, maxBytes: number): Promise<string> {
  const clone = article.cloneNode(true) as HTMLElement;
  clone.querySelectorAll('.media-viewer, .totop').forEach((node) => node.remove());
  prepareCodeBlocks(clone);

  const theme = resolvedTheme();
  const style = document.documentElement.dataset.style === 'classic' ? 'classic' : 'xcode';
  const base = window.location.origin + window.location.pathname;
  const budget = createExportBudget(maxBytes);
  await embedImages(clone, base, budget);
  clone.querySelectorAll('a[href]').forEach((node) => {
    const href = node.getAttribute('href') || '';
    if (!href || href.startsWith('#') || /^[a-z][a-z0-9+.-]*:/i.test(href)) return;
    try {
      node.setAttribute('href', new URL(href, base).href);
    } catch {
      // 保留原值，最多是打开不了的相对链接。
    }
  });

  const scope = document.createElement('div');
  scope.className = 'doc-prose';
  scope.appendChild(clone);
  const css = collectExportCss({ root: scope, theme, style });

  const extra = `
html, body { height: auto; overflow: visible; }
html { background: var(--surface); }
body { margin: 0; background: var(--surface); color: var(--fg); -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body > .doc-prose { padding: 0 16px 48px; }
.doc-prose .markdown-body { max-width: min(1200px, calc(100vw - 32px)); margin: 0 auto; padding: 25px 30px 40px; }
html.no-export-js .copy-btn { display: none; }
@media print {
  @page { margin: 16mm 14mm; }
  .code-bar, .copy-btn { display: none; }
  body > .doc-prose { padding: 0; }
  .doc-prose .markdown-body { max-width: none; padding: 0; }
}`;

  return `<!doctype html><html lang="zh-CN" class="no-export-js" data-style="${style}" data-theme="${theme}">` +
    `<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">` +
    `<title>${escapeHtml(title)}</title><style>${css}\n${extra}</style></head>` +
    `<body>${scope.outerHTML}${EXPORT_COPY_SCRIPT}</body></html>`;
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[ch] as string));
}

function waitForImages(root: HTMLElement): Promise<void> {
  const images = Array.from(root.querySelectorAll('img'));
  return Promise.all(images.map((img) => new Promise<void>((resolve) => {
    if (img.complete) {
      resolve();
      return;
    }
    let settled = false;
    const finish = (): void => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeout);
      img.removeEventListener('load', finish);
      img.removeEventListener('error', finish);
      resolve();
    };
    const timeout = window.setTimeout(finish, IMAGE_WAIT_MS);
    img.addEventListener('load', finish);
    img.addEventListener('error', finish);
  }))).then(() => undefined);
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
  progress(0.04, '等待图片');
  await waitForImages(article);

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
  clone.querySelectorAll('.code-bar .copy-btn, .copy-btn, .media-viewer, .totop').forEach((node) => node.remove());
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

export function mountExport(): void {
  const pngButton = document.getElementById('export-png') as HTMLButtonElement | null;
  const pdfButton = document.getElementById('export-pdf') as HTMLButtonElement | null;
  const htmlButton = document.getElementById('export-html') as HTMLButtonElement | null;
  if (!pngButton && !pdfButton && !htmlButton) return;

  const name = pngButton?.dataset.exportName || document.title.replace(/ · mdview$/, '');
  const exportMaxBytes = readExportMaxBytes(htmlButton);
  const downloadLink = document.querySelector<HTMLAnchorElement>(
    '.island-actions a.action[href*="?download=1"], .more-panel a.action[href*="?download=1"]',
  );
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

  downloadLink?.addEventListener('click', (event) => {
    if (downloadLink.classList.contains('is-done')) {
      event.preventDefault();
      return;
    }
    flashDone(downloadLink);
  });

  pdfButton?.addEventListener('click', () => {
    // 交给浏览器打印：打印样式已隐藏顶栏、岛页头、面包屑与 TOC，只留正文。
    window.print();
  });

  htmlButton?.addEventListener('click', async () => {
    const article = document.querySelector<HTMLElement>('.markdown-body');
    if (!article || !begin('打包文件')) return;
    try {
      const html = await buildStandaloneHtml(article, name, exportMaxBytes);
      updateProgress(0.8, '写入文件');
      download(new Blob([html], { type: 'text/html;charset=utf-8' }), `${safeName(name)}.html`);
      flashDone(htmlButton);
    } catch (error) {
      console.error('[mdview] export html failed', error);
      showToast('导出失败，请重试');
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
      showToast(error instanceof Error && error.message === '文档过长'
        ? '文档太长，请改用导出 PDF'
        : '导出失败，请重试');
    } finally {
      finish();
    }
  });
}
