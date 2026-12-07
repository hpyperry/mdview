const MINIMAP_WIDTH = 80;
const MIN_VIEW_HEIGHT = 18;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function mountMinimap(): void {
  if (window.matchMedia('(max-width: 900px)').matches) return;
  const card = document.querySelector<HTMLElement>('.content-card');
  const main = card?.parentElement;
  const code = document.querySelector<HTMLElement>('.source .code code, .source-chunk .code code');
  if (!card || !main || !code) return;

  const host = document.createElement('div');
  host.className = 'minimap';
  host.setAttribute('aria-hidden', 'true');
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
  let dragging = false;

  function layout(): void {
    const mainRect = main!.getBoundingClientRect();
    const cardRect = card!.getBoundingClientRect();
    const head = card!.querySelector<HTMLElement>('.island-head');
    const headHeight = head ? head.offsetHeight : 0;
    // 只占内容区域：从页头下方开始，不覆盖文件名与操作栏。
    host.style.top = `${Math.round(cardRect.top - mainRect.top + headHeight)}px`;
    host.style.height = `${Math.round(Math.max(0, cardRect.height - headHeight))}px`;
    host.style.left = `${Math.round(cardRect.left - mainRect.left + cardRect.width - MINIMAP_WIDTH - 8)}px`;
    host.style.right = 'auto';
    draw();
    updateView();
  }

  interface LineRow {
    text: string;
    y: number;
  }

  function collectRows(): LineRow[] {
    const rows: LineRow[] = [];
    const chunked = Array.from(document.querySelectorAll<HTMLElement>('.source-chunk'));
    if (chunked.length > 0) {
      let y = 0;
      for (const chunk of chunked) {
        const code = chunk.querySelector<HTMLElement>('.code code');
        if (!code?.textContent) continue;
        y += 14;
        for (const text of code.textContent.split('\n')) {
          if (!text.trim()) { y += 21; continue; }
          rows.push({ text, y });
          y += 21;
        }
        y += 14;
      }
    } else {
      const code = document.querySelector<HTMLElement>('.source .code code');
      if (code?.textContent) {
        let y = 14;
        for (const text of code.textContent.split('\n')) {
          if (text.trim()) rows.push({ text, y });
          y += 21;
        }
      }
    }
    const contentHeight = Math.max(0, card!.scrollHeight - headHeight());
    return rows.filter((row) => row.y < contentHeight);
  }

  function headHeight(): number {
    const head = card!.querySelector<HTMLElement>('.island-head');
    return head ? head.offsetHeight : 0;
  }

  function draw(): void {
    const height = host.clientHeight;
    const docHeight = Math.max(0, card!.scrollHeight - headHeight());
    if (!height || !docHeight) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(MINIMAP_WIDTH * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.width = `${MINIMAP_WIDTH}px`;
    canvas.style.height = `${height}px`;
    context!.setTransform(dpr, 0, 0, dpr, 0, 0);
    context!.clearRect(0, 0, MINIMAP_WIDTH, height);

    const styles = getComputedStyle(document.documentElement);
    const fg = styles.getPropertyValue('--fg').trim() || '#1d1d1f';
    const muted = styles.getPropertyValue('--muted').trim() || '#6e6e73';
    let lastY = -1;
    for (const row of collectRows()) {
      const y = Math.floor((row.y / docHeight) * height);
      if (y === lastY || y >= height) continue;
      lastY = y;
      const trimmed = row.text.trimStart();
      const indent = row.text.length - trimmed.length;
      const isComment = /^(\/\/|#|\*|\/\*|--)/.test(trimmed);
      context!.fillStyle = isComment ? muted : fg;
      context!.globalAlpha = isComment ? 0.5 : 0.38;
      const x = Math.min(MINIMAP_WIDTH - 6, 4 + (indent / 4) * 3);
      const width = Math.max(2, Math.min(MINIMAP_WIDTH - x - 4, trimmed.length * 0.42));
      context!.fillRect(x, y, width, 1);
    }
    context!.globalAlpha = 1;
  }

  function updateView(): void {
    const height = host.clientHeight;
    const docHeight = Math.max(0, card!.scrollHeight - headHeight());
    if (!height || !docHeight) return;
    const viewportHeight = Math.max(0, card!.clientHeight - headHeight());
    const viewHeight = clamp((viewportHeight / docHeight) * height, MIN_VIEW_HEIGHT, height);
    const maxTop = Math.max(0, height - viewHeight);
    view.style.height = `${Math.round(viewHeight)}px`;
    view.style.top = `${Math.round(clamp((card!.scrollTop / docHeight) * height, 0, maxTop))}px`;
  }

  function scrollToPointer(clientY: number): void {
    const rect = host.getBoundingClientRect();
    const ratio = clamp((clientY - rect.top) / rect.height, 0, 1);
    const max = Math.max(0, card!.scrollHeight - card!.clientHeight);
    card!.scrollTop = Math.round(ratio * max);
  }

  host.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    dragging = true;
    host.setPointerCapture?.(event.pointerId);
    scrollToPointer(event.clientY);
    event.preventDefault();
  });
  host.addEventListener('pointermove', (event) => {
    if (dragging) scrollToPointer(event.clientY);
  });
  const stop = (): void => {
    dragging = false;
  };
  host.addEventListener('pointerup', stop);
  host.addEventListener('pointercancel', stop);

  card.addEventListener('scroll', updateView, { passive: true });
  window.addEventListener('resize', layout);
  if (typeof ResizeObserver === 'function') {
    const observer = new ResizeObserver(() => {
      layout();
    });
    observer.observe(card);
    const source = document.querySelector<HTMLElement>('.source-wrap');
    if (source) observer.observe(source);
  }
  if (typeof MutationObserver === 'function') {
    new MutationObserver(() => {
      draw();
      updateView();
    }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  }

  layout();
}
