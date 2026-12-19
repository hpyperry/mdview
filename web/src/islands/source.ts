import { hasExplicitLanguage, languageOf, whenHljsReady } from '../utils';
import { highlightInWorker } from '../worker-highlight';

const CHUNK_MARGIN = 1500;
const LINE_HEIGHT = 21;
const MAX_HIGHLIGHT_CHARS = 256 * 1024;

function markHighlighted(code: HTMLElement): void {
  code.dispatchEvent(new CustomEvent('mirador:highlighted', { bubbles: true }));
}

function highlightLarge(code: HTMLElement): void {
  if (!hasExplicitLanguage(code)) {
    code.dataset.highlightSkipped = '1';
    return;
  }
  const language = languageOf(code);
  void highlightInWorker(code.textContent || '', language).then((html) => {
    if (html == null) {
      code.dataset.highlightSkipped = '1';
      return;
    }
    code.innerHTML = html;
    code.classList.add('hljs');
    markHighlighted(code);
  });
}

/**
 * Markdown 的 `_` 会让 highlight.js 把强调配到很远的位置，单个 span 跨几十行，
 * 后面的 `**加粗**` 也会被吞掉。Markdown 源码按行着色，强调不会跨行。
 */
function highlightMarkdownLines(code: HTMLElement): boolean {
  if (!window.hljs) return false;
  const lines = (code.textContent || '').split('\n');
  code.innerHTML = lines
    .map((line) => window.hljs!.highlight(line, { language: 'markdown', ignoreIllegals: true }).value)
    .join('\n');
  code.classList.add('hljs');
  markHighlighted(code);
  return true;
}

function mountSmallLineTarget(source: HTMLElement): void {
  const gutter = source.querySelector<HTMLElement>('.source .gutter');
  const lines = source.querySelector<HTMLElement>('.source');
  let anchor: HTMLElement | null = null;
  let overlay: HTMLElement | null = null;

  function clear(): void {
    anchor?.classList.remove('target');
    anchor = null;
    overlay?.parentNode?.removeChild(overlay);
    overlay = null;
  }

  function apply(): void {
    clear();
    const match = window.location.hash.match(/^#L(\d+)$/);
    if (!match) return;
    const line = Number.parseInt(match[1], 10);
    if (!Number.isFinite(line) || line < 1) return;
    const next = document.getElementById(`L${line}`);
    if (!next || !lines || !gutter) return;
    const lineOverlay = document.createElement('div');
    lineOverlay.className = 'source-target-line';
    lineOverlay.style.top = `${14 + (line - 1) * LINE_HEIGHT}px`;
    lineOverlay.style.left = `${gutter.offsetWidth}px`;
    lineOverlay.style.right = '0';
    lines.appendChild(lineOverlay);
    next.classList.add('target');
    anchor = next;
    overlay = lineOverlay;
    window.requestAnimationFrame(() => next.scrollIntoView({ block: 'center' }));
  }

  apply();
  window.addEventListener('hashchange', apply);
}

function highlightSmallSource(source: HTMLElement): void {
  const code = source.querySelector<HTMLElement>('.source .code code');
  if (!code || !hasExplicitLanguage(code)) return;
  if (code.textContent && code.textContent.length > MAX_HIGHLIGHT_CHARS) {
    highlightLarge(code);
    return;
  }
  if (!window.hljs) return;
  if (languageOf(code) === 'markdown' && highlightMarkdownLines(code)) return;
  try {
    window.hljs.highlightElement(code);
  } catch {
    // keep plain text
  }
  markHighlighted(code);
}

export function mountSource(): void {
  const source = document.querySelector<HTMLElement>('.source-wrap');
  if (!source || source.hasAttribute('data-source-lite')) return;
  const card = document.querySelector<HTMLElement>('.content-card');
  const wrap = source.classList.contains('source-chunked')
    ? source
    : source.querySelector<HTMLElement>('.source-chunked');
  if (!wrap) {
    mountSmallLineTarget(source);
    whenHljsReady(() => highlightSmallSource(source));
    return;
  }
  const chunks = Array.from(wrap.querySelectorAll<HTMLElement>('.source-chunk'));
  if (!chunks.length) return;
  const chunkSize = Number.parseInt(wrap.getAttribute('data-chunk-lines') || '500', 10) || 500;
  const total = Number.parseInt(wrap.getAttribute('data-source-lines') || '0', 10) || 0;

  function startOf(chunk: HTMLElement): number {
    return Number.parseInt(chunk.getAttribute('data-start') || '1', 10) || 1;
  }

  function ensureGutter(chunk: HTMLElement): void {
    if (chunk.dataset.gutterReady === '1') return;
    const start = startOf(chunk);
    const rows = Number.parseInt(chunk.getAttribute('data-rows') || '0', 10) || 0;
    const gutter = chunk.querySelector<HTMLElement>('.gutter');
    if (!gutter || !rows) return;
    const fragment = document.createDocumentFragment();
    for (let i = 0; i < rows; i += 1) {
      const line = start + i;
      const anchor = document.createElement('a');
      anchor.id = `L${line}`;
      anchor.href = `#L${line}`;
      anchor.textContent = String(line);
      fragment.appendChild(anchor);
    }
    if (typeof gutter.replaceChildren === 'function') {
      gutter.replaceChildren(fragment);
    } else {
      gutter.textContent = '';
      gutter.appendChild(fragment);
    }
    chunk.dataset.gutterReady = '1';
  }

  function nearViewport(chunk: HTMLElement): boolean {
    // The card becomes the scroll container only on desktop; recompute on each
    // call so crossing the 900px breakpoint does not leave a stale root.
    const current = document.querySelector<HTMLElement>('.content-card');
    const box = current && getComputedStyle(current).overflowY === 'auto'
      ? current.getBoundingClientRect()
      : { top: 0, bottom: window.innerHeight || 800 };
    const rect = chunk.getBoundingClientRect();
    return !(rect.bottom < box.top - CHUNK_MARGIN || rect.top > box.bottom + CHUNK_MARGIN);
  }

  const highlightQueue: HTMLElement[] = [];
  let highlightScheduled = false;

  function highlightChunk(chunk: HTMLElement): void {
    delete chunk.dataset.highlightQueued;
    if (chunk.dataset.highlightReady === '1') return;
    if (!nearViewport(chunk)) return;
    const code = chunk.querySelector<HTMLElement>('.code code');
    if (!code || !hasExplicitLanguage(code)) {
      chunk.dataset.highlightReady = '1';
      return;
    }
    if (code.textContent && code.textContent.length > MAX_HIGHLIGHT_CHARS) {
      chunk.dataset.highlightReady = '1';
      highlightLarge(code);
      return;
    }
    if (!window.hljs) return;
    chunk.dataset.highlightReady = '1';
    if (languageOf(code) === 'markdown' && highlightMarkdownLines(code)) return;
    try {
      window.hljs.highlightElement(code);
    } catch {
      // keep plain text
    }
    markHighlighted(code);
  }

  function scheduleHighlight(): void {
    if (highlightScheduled) return;
    highlightScheduled = true;
    const run = (): void => {
      highlightScheduled = false;
      const chunk = highlightQueue.shift();
      if (!chunk) return;
      highlightChunk(chunk);
      if (highlightQueue.length > 0) scheduleHighlight();
    };
    const idle = (window as Window & {
      requestIdleCallback?: (callback: () => void, options?: { timeout: number }) => number;
    }).requestIdleCallback;
    if (idle) idle(run, { timeout: 250 });
    else window.setTimeout(run, 16);
  }

  function ensureHighlight(chunk: HTMLElement): void {
    if (chunk.dataset.highlightReady === '1' || chunk.dataset.highlightQueued === '1') return;
    const code = chunk.querySelector<HTMLElement>('.code code');
    if (!code || !hasExplicitLanguage(code)) {
      chunk.dataset.highlightReady = '1';
      return;
    }
    if (code.textContent && code.textContent.length > MAX_HIGHLIGHT_CHARS) {
      chunk.dataset.highlightReady = '1';
      highlightLarge(code);
      return;
    }
    if (!window.hljs) return;
    chunk.dataset.highlightQueued = '1';
    highlightQueue.push(chunk);
    scheduleHighlight();
  }

  let targetAnchor: HTMLElement | null = null;
  let targetOverlay: HTMLElement | null = null;

  function clearTarget(): void {
    targetAnchor?.classList.remove('target');
    targetAnchor = null;
    targetOverlay?.parentNode?.removeChild(targetOverlay);
    targetOverlay = null;
  }

  function goHash(): void {
    const match = window.location.hash.match(/^#L(\d+)$/);
    if (!match) {
      clearTarget();
      return;
    }
    const line = Number.parseInt(match[1], 10);
    const chunk = line > 0 ? chunks[Math.floor((line - 1) / chunkSize)] : null;
    if (!line || (total && line > total) || !chunk) {
      clearTarget();
      return;
    }
    clearTarget();
    ensureGutter(chunk);
    const anchor = document.getElementById(`L${line}`);
    if (!anchor) return;
    const rows = Number.parseInt(chunk.getAttribute('data-rows') || '0', 10) || 0;
    const offset = line - startOf(chunk);
    if (offset >= 0 && offset < rows) {
      const overlay = document.createElement('div');
      overlay.className = 'source-target-line';
      overlay.style.top = `${14 + offset * LINE_HEIGHT}px`;
      chunk.appendChild(overlay);
      targetOverlay = overlay;
    }
    anchor.classList.add('target');
    targetAnchor = anchor;
    window.requestAnimationFrame(() => anchor.scrollIntoView({ block: 'center' }));
  }

  function enhanceVisible(): void {
    chunks.forEach((chunk) => {
      if (!nearViewport(chunk)) return;
      ensureGutter(chunk);
      ensureHighlight(chunk);
    });
  }

  let scheduled = false;
  function scheduleEnhance(): void {
    if (scheduled) return;
    scheduled = true;
    window.setTimeout(() => {
      scheduled = false;
      enhanceVisible();
    }, 80);
  }

  window.addEventListener('scroll', scheduleEnhance, { passive: true });
  card?.addEventListener('scroll', scheduleEnhance, { passive: true });
  window.addEventListener('resize', scheduleEnhance);
  enhanceVisible();
  if (!window.hljs) {
    whenHljsReady(() => {
      enhanceVisible();
      scheduleHighlight();
    });
  }
  window.addEventListener('hashchange', goHash);
  if (window.location.hash) goHash();
}
