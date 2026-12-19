const RAIL_WIDTH = 10;
const RAIL_INSET = 10;
const BOTTOM_GAP = 8;
const EDGE_GAP = 14;
const TOTOP_GAP = 12;
const SCROLL_MIN = 24;
const SCROLL_FADE_MS = 900;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function mountCardScrollbar(): void {
  const card = document.querySelector<HTMLElement>('.content-card');
  const main = card?.parentElement;
  if (!card || !main) return;
  // 普通源码页由 minimap 岛统一管理滚动条；轻量源码页没有 minimap，改由
  // 通用滚动条岛接管，轨道同样从 sticky 页头下方开始并避开底部圆角。
  if (document.body.dataset.page === 'source' && document.body.dataset.sourceLite !== '1') return;

  const rail = document.createElement('div');
  rail.className = 'card-scrollbar';
  rail.setAttribute('aria-hidden', 'true');
  const thumb = document.createElement('div');
  thumb.className = 'card-scrollbar-thumb';
  rail.appendChild(thumb);
  main.appendChild(rail);
  document.body.classList.add('has-card-scrollbar');

  const findPanel = document.querySelector<HTMLElement>('.find-panel');
  let railHeight = 0;
  let thumbHeight = 0;
  let dragging = false;
  let grab = 0;
  let layoutFrame = 0;
  let scrollFrame = 0;
  let fadeTimer = 0;

  function scrollRatio(): number {
    const max = card!.scrollHeight - card!.clientHeight;
    return max > 0 ? clamp(card!.scrollTop / max, 0, 1) : 0;
  }

  function render(): void {
    const scrollable = card!.scrollHeight > card!.clientHeight;
    if (railHeight > 0) {
      thumbHeight = scrollable
        ? clamp(Math.round((railHeight * card!.clientHeight) / Math.max(card!.scrollHeight, 1)), SCROLL_MIN, railHeight)
        : 0;
      thumb.style.height = `${thumbHeight}px`;
      thumb.style.top = `${Math.round(scrollRatio() * Math.max(0, railHeight - thumbHeight))}px`;
      thumb.hidden = !scrollable;
      rail.style.pointerEvents = scrollable ? '' : 'none';
    }
  }

  function layout(): void {
    const totop = document.querySelector<HTMLElement>('.totop');
    if (window.matchMedia('(max-width: 900px)').matches) {
      rail.style.display = 'none';
      if (findPanel) findPanel.style.right = '';
      if (totop) totop.style.right = '';
      return;
    }
    rail.style.display = '';
    const mainRect = main!.getBoundingClientRect();
    const cardRect = card!.getBoundingClientRect();
    const cardLeft = card!.offsetParent === main ? card!.offsetLeft : cardRect.left - mainRect.left;
    const cardTop = card!.offsetParent === main ? card!.offsetTop : cardRect.top - mainRect.top;
    const head = card!.querySelector<HTMLElement>('.island-head');
    const headHeight = head ? head.offsetHeight : 0;
    const contentRight = cardLeft + card!.clientLeft + card!.clientWidth;
    // Keep the thumb inside the island's rounded corners and clearly off the edge.
    const railLeft = Math.round(contentRight - RAIL_WIDTH - RAIL_INSET);
    // Pages without a sticky header start just below the island's rounded top edge.
    const topGap = headHeight > 0 ? 0 : BOTTOM_GAP;
    const railTop = Math.round(cardTop + card!.clientTop + headHeight + topGap);
    railHeight = Math.round(Math.max(0, card!.clientHeight - headHeight - topGap - BOTTOM_GAP));
    rail.style.left = `${railLeft}px`;
    rail.style.top = `${railTop}px`;
    rail.style.height = `${railHeight}px`;
    if (findPanel) findPanel.style.right = `${RAIL_WIDTH + RAIL_INSET + EDGE_GAP}px`;
    if (totop) {
      totop.style.right = `${Math.round(window.innerWidth - mainRect.left - railLeft + TOTOP_GAP)}px`;
    }
    render();
  }

  function scheduleLayout(): void {
    if (layoutFrame) return;
    layoutFrame = requestAnimationFrame(() => {
      layoutFrame = 0;
      layout();
    });
  }

  function scrollToPointer(clientY: number): void {
    if (railHeight <= 0 || thumbHeight <= 0) return;
    const rect = rail.getBoundingClientRect();
    const max = Math.max(0, card!.scrollHeight - card!.clientHeight);
    const top = clamp(clientY - rect.top - grab, 0, rect.height - thumbHeight);
    const ratio = top / Math.max(1, rect.height - thumbHeight);
    card!.scrollTop = Math.round(ratio * max);
  }

  rail.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    const thumbRect = thumb.getBoundingClientRect();
    const inside = event.clientY >= thumbRect.top && event.clientY <= thumbRect.bottom;
    grab = inside ? event.clientY - thumbRect.top : thumbHeight / 2;
    dragging = true;
    rail.classList.add('is-dragging');
    try {
      rail.setPointerCapture(event.pointerId);
    } catch {
      // Synthetic pointers cannot be captured; dragging still works inside the rail.
    }
    scrollToPointer(event.clientY);
    event.preventDefault();
  });
  rail.addEventListener('pointermove', (event) => {
    if (dragging) scrollToPointer(event.clientY);
  });
  const stopDragging = (): void => {
    dragging = false;
    rail.classList.remove('is-dragging');
  };
  rail.addEventListener('pointerup', stopDragging);
  rail.addEventListener('pointercancel', stopDragging);
  rail.addEventListener(
    'wheel',
    (event) => {
      event.preventDefault();
      card!.scrollTop += event.deltaY;
    },
    { passive: false },
  );

  card.addEventListener(
    'scroll',
    () => {
      rail.classList.add('is-scrolling');
      window.clearTimeout(fadeTimer);
      fadeTimer = window.setTimeout(() => rail.classList.remove('is-scrolling'), SCROLL_FADE_MS);
      if (scrollFrame) return;
      scrollFrame = requestAnimationFrame(() => {
        scrollFrame = 0;
        render();
      });
    },
    { passive: true },
  );
  window.addEventListener('resize', scheduleLayout);
  document.addEventListener('load', scheduleLayout, true);
  const resizeObserver = typeof ResizeObserver === 'function'
    ? new ResizeObserver(scheduleLayout)
    : null;
  const observed = new Set<Element>();
  function observeContents(): void {
    if (!resizeObserver) return;
    for (const element of Array.from(observed)) {
      if (!card!.contains(element)) {
        resizeObserver.unobserve(element);
        observed.delete(element);
      }
    }
    const targets = [card!, ...Array.from(card!.children)];
    for (const element of targets) {
      if (observed.has(element)) continue;
      observed.add(element);
      resizeObserver.observe(element);
    }
  }
  observeContents();
  if (typeof MutationObserver === 'function') {
    const mutationObserver = new MutationObserver(() => {
      observeContents();
      scheduleLayout();
    });
    mutationObserver.observe(card, { childList: true, subtree: true });
  }

  layout();
}
