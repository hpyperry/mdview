/**
 * Highlight very large code blocks in a dedicated worker so the main thread
 * stays responsive. Requests are serialized: one slow block can only time out
 * itself, not other blocks that would otherwise share the worker. After a
 * timeout the worker is discarded and the next queued block gets a fresh one.
 */
const WORKER_TIMEOUT = 3000;

interface Job {
  id: number;
  code: string;
  language: string;
  timeout: number;
  resolve: (html: string | null) => void;
}

interface ActiveJob {
  id: number;
  timer: number;
  worker: Worker;
  resolve: (html: string | null) => void;
}

let worker: Worker | null = null;
let active: ActiveJob | null = null;
let sequence = 0;
const queue: Job[] = [];

function workerUrl(): string | null {
  const script = document.querySelector<HTMLScriptElement>('script[src*="/_assets/app.js"]');
  if (!script) return null;
  return script.src.replace('/_assets/app.js', '/_assets/hlworker.js');
}

function ensureWorker(): Worker | null {
  if (worker) return worker;
  const url = workerUrl();
  if (!url || typeof Worker === 'undefined') return null;
  let created: Worker;
  try {
    created = new Worker(url);
  } catch {
    return null;
  }
  worker = created;
  created.onmessage = (event: MessageEvent) => {
    const data = event.data || {};
    if (!active || active.worker !== created || data.id !== active.id) return;
    const done = active;
    active = null;
    window.clearTimeout(done.timer);
    done.resolve(typeof data.html === 'string' ? data.html : null);
    pump();
  };
  created.onerror = () => {
    if (worker === created) worker = null;
    created.terminate();
    if (active && active.worker === created) {
      const done = active;
      active = null;
      window.clearTimeout(done.timer);
      done.resolve(null);
    }
    pump();
  };
  return created;
}

function pump(): void {
  if (active || queue.length === 0) return;
  const job = queue.shift()!;
  const current = ensureWorker();
  if (!current) {
    job.resolve(null);
    pump();
    return;
  }
  const timer = window.setTimeout(() => {
    if (!active || active.id !== job.id) return;
    active = null;
    current.terminate();
    if (worker === current) worker = null;
    job.resolve(null);
    pump();
  }, job.timeout);
  active = { id: job.id, timer, worker: current, resolve: job.resolve };
  current.postMessage({ id: job.id, code: job.code, language: job.language });
}

export function highlightInWorker(
  code: string,
  language: string,
  timeout = WORKER_TIMEOUT,
): Promise<string | null> {
  return new Promise((resolve) => {
    queue.push({ id: ++sequence, code, language, timeout, resolve });
    pump();
  });
}
