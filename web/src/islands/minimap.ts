const DEFAULT_WIDTH = 120;
const DEFAULT_GAP = 8;
const EDGE_GAP = 14;
const BOTTOM_GAP = 8;
const SCROLLBAR_WIDTH = 10;
const SCROLLBAR_GAP = 8;
const SCROLL_MIN = 24;
const LINE_HEIGHT = 4;
const CHAR_WIDTH = 2;
const GLYPH_HEIGHT = 3;
const MAX_COLUMNS = 60;
const TILE_LINES = 1024;
const MAX_TILES = 8;
let glyphFont = '';
const glyphMasks = new Map<string, boolean[]>();
const MIN_SLIDER = 24;
const SCROLL_FADE_MS = 900;
const COLOR_REFRESH_MS = 80;

function cssLength(name: string, fallback: number): number {
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  const parsed = Number.parseFloat(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

interface Run {
  text: string;
  color: string;
}

type SourceLine = Run[];

interface SourceChunk {
  start: number;
  lines: SourceLine[];
}

interface SourceModel {
  total: number;
  chunks: SourceChunk[];
}

function isWide(codePoint: number): boolean {
  return (
    (codePoint >= 0x1100 && codePoint <= 0x115f) ||
    (codePoint >= 0x2e80 && codePoint <= 0xa4cf) ||
    (codePoint >= 0xac00 && codePoint <= 0xd7a3) ||
    (codePoint >= 0xf900 && codePoint <= 0xfaff) ||
    (codePoint >= 0xfe30 && codePoint <= 0xfe4f) ||
    (codePoint >= 0xff00 && codePoint <= 0xff60) ||
    (codePoint >= 0xffe0 && codePoint <= 0xffe6)
  );
}

function collectRuns(block: HTMLElement): SourceLine[] {
  const lines: SourceLine[] = [[]];
  const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const node = walker.currentNode as Text;
    const color = getComputedStyle(node.parentElement ?? block).color;
    const pieces = (node.nodeValue ?? '').split('\n');
    for (let index = 0; index < pieces.length; index += 1) {
      if (index > 0) lines.push([]);
      const piece = pieces[index];
      if (piece) lines[lines.length - 1].push({ text: piece, color });
    }
  }
  if (textEndsWithNewline(block) && lines.length > 1 && lines[lines.length - 1].length === 0) {
    lines.pop();
  }
  return lines;
}

function textEndsWithNewline(block: HTMLElement): boolean {
  return (block.textContent ?? '').endsWith('\n');
}

function collectChunk(chunk: HTMLElement): SourceLine[] {
  const code = chunk.querySelector<HTMLElement>('.code code');
  const rows = Number.parseInt(chunk.getAttribute('data-rows') ?? '', 10) || 0;
  const lines = code ? collectRuns(code) : [];
  if (rows > 0) {
    lines.length = Math.min(lines.length, rows);
    while (lines.length < rows) lines.push([]);
  }
  return lines;
}

function buildModel(): SourceModel {
  const chunks = Array.from(document.querySelectorAll<HTMLElement>('.source-chunk'));
  if (chunks.length > 0) {
    const collected = chunks
      .map((chunk) => ({
        start: Math.max(0, (Number.parseInt(chunk.getAttribute('data-start') ?? '', 10) || 1) - 1),
        lines: collectChunk(chunk),
      }))
      .sort((a, b) => a.start - b.start);
    const reported = Number.parseInt(
      document.querySelector<HTMLElement>('.source-chunked')?.getAttribute('data-source-lines') ?? '',
      10,
    ) || 0;
    const total = Math.max(reported, ...collected.map((chunk) => chunk.start + chunk.lines.length));
    return { total, chunks: collected };
  }
  const code = document.querySelector<HTMLElement>('.source .code code');
  const lines = code ? collectRuns(code) : [];
  return { total: lines.length, chunks: [{ start: 0, lines }] };
}

export function mountMinimap(): void {
  const card = document.querySelector<HTMLElement>('.content-card');
  const main = card?.parentElement;
  const sourceWrap = document.querySelector<HTMLElement>('.source-wrap');
  const code = document.querySelector<HTMLElement>('.source .code code, .source-chunk .code code');
  if (!card || !main || !sourceWrap || !code) return;

  const host = document.createElement('div');
  host.className = 'minimap';
  host.setAttribute('aria-hidden', 'true');
  host.title = '缩略图：点击或拖动定位';
  const canvas = document.createElement('canvas');
  canvas.className = 'minimap-canvas';
  const view = document.createElement('div');
  view.className = 'minimap-view';
  host.append(canvas, view);
  main.appendChild(host);

  const context = canvas.getContext('2d');
  if (!context) {
    host.remove();
    return;
  }
  const scrollbar = document.createElement('div');
  scrollbar.className = 'card-scrollbar';
  scrollbar.setAttribute('aria-hidden', 'true');
  const scrollThumb = document.createElement('div');
  scrollThumb.className = 'card-scrollbar-thumb';
  scrollbar.appendChild(scrollThumb);
  main.appendChild(scrollbar);
  document.body.classList.add('has-card-scrollbar');
  const findPanel = document.querySelector<HTMLElement>('.find-panel');
  const totop = document.querySelector<HTMLElement>('.totop');
  const root = document.documentElement;
  let width = cssLength('--minimap-width', DEFAULT_WIDTH);
  let gap = cssLength('--minimap-gap', DEFAULT_GAP);
  let viewWidth = 0;
  let viewHeight = 0;
  let dpr = Math.max(1, window.devicePixelRatio || 1);
  let editorLineHeight = 21;
  let sliderHeight = 0;
  let railHeight = 0;
  let thumbHeight = 0;
  let dragging = false;
  let grab = 0;
  let railDragging = false;
  let railGrab = 0;
  let frame = 0;
  let colorTimer = 0;
  let scrollTimer = 0;
  let model = buildModel();
  let allDirty = false;
  const dirtyChunks = new Set<HTMLElement>();
  const tiles = new Map<number, HTMLCanvasElement>();

  function lineAt(index: number): SourceLine | undefined {
    let low = 0;
    let high = model.chunks.length - 1;
    while (low <= high) {
      const middle = (low + high) >> 1;
      const chunk = model.chunks[middle];
      if (index < chunk.start) {
        high = middle - 1;
      } else if (index >= chunk.start + chunk.lines.length) {
        low = middle + 1;
      } else {
        return chunk.lines[index - chunk.start];
      }
    }
    return undefined;
  }

  function glyphBits(char: string): boolean[] | null {
    const code = char.codePointAt(0) ?? 0;
    if (code < 32 || code > 126) return null;
    if (!glyphFont) glyphFont = 'monospace';
    const cached = glyphMasks.get(char);
    if (cached) return cached;
    const canvas = document.createElement('canvas');
    canvas.width = 10;
    canvas.height = 16;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) return null;
    context.font = `13px ${glyphFont}`;
    context.textBaseline = 'middle';
    context.fillStyle = '#000';
    context.fillText(char, 0, 8);
    const data = context.getImageData(0, 0, 10, 16).data;
    const bits = new Array<boolean>(CHAR_WIDTH * GLYPH_HEIGHT).fill(false);
    for (let row = 0; row < 16; row += 1) {
      for (let column = 0; column < 10; column += 1) {
        if (data[(row * 10 + column) * 4 + 3] < 32) continue;
        const x = Math.min(CHAR_WIDTH - 1, Math.floor((column * CHAR_WIDTH) / 10));
        const y = Math.min(GLYPH_HEIGHT - 1, Math.floor((row * GLYPH_HEIGHT) / 16));
        bits[y * CHAR_WIDTH + x] = true;
      }
    }
    glyphMasks.set(char, bits);
    return bits;
  }

  function drawLine(target: CanvasRenderingContext2D, line: SourceLine, y: number): void {
    let column = 0;
    for (const run of line) {
      for (const char of run.text) {
        if (column >= MAX_COLUMNS) return;
        if (char === '\t') {
          column += 4 - (column % 4);
          continue;
        }
        if (char === ' ') {
          column += 1;
          continue;
        }
        const codePoint = char.codePointAt(0) ?? 0;
        target.fillStyle = run.color;
        const x = column * CHAR_WIDTH;
        const bits = glyphBits(char);
        if (bits) {
          for (let bit = 0; bit < bits.length; bit += 1) {
            if (!bits[bit]) continue;
            target.fillRect(x + (bit % CHAR_WIDTH), y + Math.floor(bit / CHAR_WIDTH), 1, 1);
          }
        } else {
          target.fillRect(x, y, CHAR_WIDTH, GLYPH_HEIGHT);
        }
        column += isWide(codePoint) ? 2 : 1;
      }
    }
  }

  function renderTile(index: number): HTMLCanvasElement | null {
    const start = index * TILE_LINES;
    const rows = Math.min(TILE_LINES, model.total - start);
    if (rows <= 0 || viewWidth <= 0) return null;
    const tile = document.createElement('canvas');
    tile.width = Math.max(1, Math.round(viewWidth * dpr));
    tile.height = Math.max(1, Math.round(rows * LINE_HEIGHT * dpr));
    const tileContext = tile.getContext('2d');
    if (!tileContext) return null;
    tileContext.setTransform(dpr, 0, 0, dpr, 0, 0);
    tileContext.globalAlpha = 0.34;
    for (let i = 0; i < rows; i += 1) {
      const line = lineAt(start + i);
      if (line) drawLine(tileContext, line, i * LINE_HEIGHT);
    }
    return tile;
  }

  function tileAt(index: number): HTMLCanvasElement | null {
    const cached = tiles.get(index);
    if (cached) {
      tiles.delete(index);
      tiles.set(index, cached);
      return cached;
    }
    const tile = renderTile(index);
    if (!tile) return null;
    tiles.set(index, tile);
    if (tiles.size > MAX_TILES) {
      const oldest = tiles.keys().next().value;
      if (oldest !== undefined) tiles.delete(oldest);
    }
    return tile;
  }

  function scrollRatio(): number {
    const max = card!.scrollHeight - card!.clientHeight;
    return max > 0 ? clamp(card!.scrollTop / max, 0, 1) : 0;
  }

  function draw(ratio: number, canScroll: boolean): void {
    if (!viewWidth || !viewHeight) return;
    const contentHeight = model.total * LINE_HEIGHT;
    const travel = Math.max(0, contentHeight - viewHeight);
    const windowTop = canScroll ? Math.min(travel, Math.round((ratio * travel) / LINE_HEIGHT) * LINE_HEIGHT) : 0;
    const first = Math.floor(windowTop / LINE_HEIGHT);
    const last = Math.min(model.total, Math.ceil((windowTop + viewHeight) / LINE_HEIGHT));
    host.dataset.lines = String(model.total);
    host.dataset.windowStart = String(first);
    context!.clearRect(0, 0, viewWidth, viewHeight);
    context!.imageSmoothingEnabled = false;
    for (let index = Math.floor(first / TILE_LINES); index <= Math.floor((last - 1) / TILE_LINES); index += 1) {
      const tile = tileAt(index);
      if (!tile) continue;
      const tileTop = index * TILE_LINES * LINE_HEIGHT;
      const sourceY = Math.max(0, windowTop - tileTop);
      const destinationY = Math.max(0, tileTop - windowTop);
      const height = Math.min(tile.height / dpr - sourceY, viewHeight - destinationY);
      if (height <= 0) continue;
      context!.drawImage(
        tile,
        0,
        Math.round(sourceY * dpr),
        Math.round(viewWidth * dpr),
        Math.round(height * dpr),
        0,
        destinationY,
        viewWidth,
        height,
      );
    }
  }

  function render(): void {
    const ratio = scrollRatio();
    const contentHeight = model.total * LINE_HEIGHT;
    const canScroll = viewHeight > 0 && contentHeight > viewHeight;
    const cardScrollable = card!.scrollHeight > card!.clientHeight;
    if (railHeight > 0) {
      thumbHeight = cardScrollable
        ? clamp(Math.round((railHeight * card!.clientHeight) / Math.max(card!.scrollHeight, 1)), SCROLL_MIN, railHeight)
        : 0;
      scrollThumb.style.height = `${thumbHeight}px`;
      scrollThumb.style.top = `${Math.round(ratio * Math.max(0, railHeight - thumbHeight))}px`;
      scrollThumb.hidden = !cardScrollable;
      scrollbar.style.pointerEvents = cardScrollable ? '' : 'none';
    }
    if (editorLineHeight > 0 && viewHeight > 0) {
      sliderHeight = canScroll
        ? clamp(Math.round((viewHeight / editorLineHeight) * LINE_HEIGHT), MIN_SLIDER, viewHeight)
        : viewHeight;
    }
    view.hidden = !canScroll;
    if (canScroll) {
      view.style.height = `${sliderHeight}px`;
      view.style.top = `${Math.round(ratio * (viewHeight - sliderHeight))}px`;
    }
    draw(ratio, canScroll);
  }

  function layout(): void {
    if (window.matchMedia('(max-width: 900px)').matches) {
      host.style.display = 'none';
      scrollbar.style.display = 'none';
      if (findPanel) findPanel.style.right = '';
      if (totop) totop.style.right = '';
      root.style.removeProperty('--minimap-reserve');
      return;
    }
    host.style.display = '';
    scrollbar.style.display = '';
    const mainRect = main!.getBoundingClientRect();
    const cardRect = card!.getBoundingClientRect();
    const cardLeft = card!.offsetParent === main ? card!.offsetLeft : cardRect.left - mainRect.left;
    const cardTop = card!.offsetParent === main ? card!.offsetTop : cardRect.top - mainRect.top;
    const head = card!.querySelector<HTMLElement>('.island-head');
    const headHeight = head ? head.offsetHeight : 0;
    width = cssLength('--minimap-width', DEFAULT_WIDTH);
    gap = cssLength('--minimap-gap', DEFAULT_GAP);
    const contentRight = cardLeft + card!.clientLeft + card!.clientWidth;
    const railLeft = Math.round(contentRight - SCROLLBAR_WIDTH);
    const hostLeft = Math.round(railLeft - gap - width);
    dpr = Math.max(1, window.devicePixelRatio || 1);
    const codeElement = document.querySelector<HTMLElement>('.source .code code, .source-chunk .code code');
    const lineHeight = codeElement ? Number.parseFloat(getComputedStyle(codeElement).lineHeight) : 21;
    editorLineHeight = Number.isFinite(lineHeight) && lineHeight > 0 ? lineHeight : 21;
    const family = codeElement ? getComputedStyle(codeElement).fontFamily : 'monospace';
    if (glyphFont && glyphFont !== family) glyphMasks.clear();
    glyphFont = family;
    const bodyTop = Math.round(cardTop + card!.clientTop + headHeight);
    const bodyHeight = Math.round(Math.max(0, card!.clientHeight - headHeight - BOTTOM_GAP));
    host.style.width = `${width}px`;
    host.style.top = `${bodyTop}px`;
    // Leave the rounded bottom edge of the island untouched.
    host.style.height = `${bodyHeight}px`;
    host.style.left = `${hostLeft}px`;
    host.style.right = 'auto';
    railHeight = bodyHeight;
    scrollbar.style.left = `${railLeft}px`;
    scrollbar.style.top = `${bodyTop}px`;
    scrollbar.style.height = `${railHeight}px`;
    if (findPanel) findPanel.style.right = `${Math.round(SCROLLBAR_WIDTH + gap + width + EDGE_GAP)}px`;
    if (totop) totop.style.right = `${Math.round(window.innerWidth - mainRect.left - hostLeft + EDGE_GAP)}px`;
    root.style.setProperty('--minimap-reserve', `${Math.round(SCROLLBAR_WIDTH + gap + width + 8)}px`);
    const nextWidth = host.clientWidth;
    const nextHeight = host.clientHeight;
    if (nextWidth !== viewWidth || nextHeight !== viewHeight) {
      tiles.clear();
      viewWidth = nextWidth;
      viewHeight = nextHeight;
      canvas.width = Math.max(1, Math.round(viewWidth * dpr));
      canvas.height = Math.max(1, Math.round(viewHeight * dpr));
      canvas.style.width = `${viewWidth}px`;
      canvas.style.height = `${viewHeight}px`;
      context!.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    render();
  }

  function scheduleLayout(): void {
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      layout();
    });
  }

  function refreshColors(): void {
    colorTimer = 0;
    if (allDirty) {
      allDirty = false;
      dirtyChunks.clear();
      model = buildModel();
      tiles.clear();
      render();
      return;
    }
    for (const chunk of dirtyChunks) {
      const start = Math.max(0, (Number.parseInt(chunk.getAttribute('data-start') ?? '', 10) || 1) - 1);
      const entry = model.chunks.find((candidate) => candidate.start === start);
      if (entry) entry.lines = collectChunk(chunk);
    }
    dirtyChunks.clear();
    tiles.clear();
    render();
  }

  function scrollToPointer(clientY: number): void {
    if (sliderHeight <= 0 || viewHeight <= sliderHeight) return;
    const rect = host.getBoundingClientRect();
    const top = clamp(clientY - rect.top - grab, 0, rect.height - sliderHeight);
    const ratio = top / (rect.height - sliderHeight);
    const max = Math.max(0, card!.scrollHeight - card!.clientHeight);
    card!.scrollTop = Math.round(ratio * max);
  }

  function scrollToRail(clientY: number): void {
    if (railHeight <= 0 || thumbHeight <= 0) return;
    const rect = scrollbar.getBoundingClientRect();
    const max = Math.max(0, card!.scrollHeight - card!.clientHeight);
    const top = clamp(clientY - rect.top - railGrab, 0, rect.height - thumbHeight);
    const ratio = top / Math.max(1, rect.height - thumbHeight);
    card!.scrollTop = Math.round(ratio * max);
  }

  scrollbar.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    const thumbRect = scrollThumb.getBoundingClientRect();
    const inside = event.clientY >= thumbRect.top && event.clientY <= thumbRect.bottom;
    railGrab = inside ? event.clientY - thumbRect.top : thumbHeight / 2;
    railDragging = true;
    scrollbar.classList.add('is-dragging');
    try {
      scrollbar.setPointerCapture(event.pointerId);
    } catch {
      // Synthetic pointers cannot be captured; dragging still works inside the rail.
    }
    scrollToRail(event.clientY);
    event.preventDefault();
  });
  scrollbar.addEventListener('pointermove', (event) => {
    if (railDragging) scrollToRail(event.clientY);
  });
  const stopRailDragging = (): void => {
    railDragging = false;
    scrollbar.classList.remove('is-dragging');
  };
  scrollbar.addEventListener('pointerup', stopRailDragging);
  scrollbar.addEventListener('pointercancel', stopRailDragging);
  scrollbar.addEventListener(
    'wheel',
    (event) => {
      event.preventDefault();
      card!.scrollTop += event.deltaY;
    },
    { passive: false },
  );

  host.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    const sliderRect = view.getBoundingClientRect();
    const inside = event.clientY >= sliderRect.top && event.clientY <= sliderRect.bottom;
    grab = inside ? event.clientY - sliderRect.top : sliderHeight / 2;
    dragging = true;
    host.classList.add('is-scrolling');
    host.style.cursor = 'grabbing';
    try {
      host.setPointerCapture(event.pointerId);
    } catch {
      // Synthetic pointers cannot be captured; dragging still works inside the host.
    }
    scrollToPointer(event.clientY);
    event.preventDefault();
  });
  host.addEventListener('pointermove', (event) => {
    if (dragging) scrollToPointer(event.clientY);
  });
  const stopDragging = (): void => {
    dragging = false;
    host.style.cursor = 'pointer';
  };
  host.addEventListener('pointerup', stopDragging);
  host.addEventListener('pointercancel', stopDragging);
  host.addEventListener(
    'wheel',
    (event) => {
      if (view.hidden) return;
      event.preventDefault();
      card!.scrollTop += event.deltaY;
    },
    { passive: false },
  );

  card.addEventListener(
    'scroll',
    () => {
      host.classList.add('is-scrolling');
      scrollbar.classList.add('is-scrolling');
      window.clearTimeout(scrollTimer);
      scrollTimer = window.setTimeout(() => {
        host.classList.remove('is-scrolling');
        scrollbar.classList.remove('is-scrolling');
      }, SCROLL_FADE_MS);
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        render();
      });
    },
    { passive: true },
  );
  window.addEventListener('resize', scheduleLayout);
  if (typeof ResizeObserver === 'function') {
    const observer = new ResizeObserver(scheduleLayout);
    observer.observe(card);
    observer.observe(sourceWrap);
  }
  if (typeof MutationObserver === 'function') {
    const themeObserver = new MutationObserver(() => {
      model = buildModel();
      tiles.clear();
      render();
    });
    themeObserver.observe(root, {
      attributes: true,
      attributeFilter: ['data-theme', 'data-style', 'data-theme-mode'],
    });
    const colorObserver = new MutationObserver((mutations) => {
      for (const mutation of mutations) {
        const target = mutation.target.nodeType === Node.ELEMENT_NODE
          ? (mutation.target as HTMLElement)
          : mutation.target.parentElement;
        if (!target?.closest('.code')) continue;
        const chunk = target.closest<HTMLElement>('.source-chunk');
        if (chunk) dirtyChunks.add(chunk);
        else allDirty = true;
      }
      if (dirtyChunks.size === 0 && !allDirty) return;
      window.clearTimeout(colorTimer);
      colorTimer = window.setTimeout(refreshColors, COLOR_REFRESH_MS);
    });
    colorObserver.observe(sourceWrap, { subtree: true, childList: true, characterData: true });
  }

  layout();
}
