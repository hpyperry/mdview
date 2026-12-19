import { readPref, savePref } from '../utils';

type ThemeMode = 'system' | 'light' | 'dark';

const modes: ThemeMode[] = ['system', 'light', 'dark'];
const modeLabels: Record<ThemeMode, string> = {
  system: '跟随系统',
  light: '浅色',
  dark: '深色',
};

function readMode(): ThemeMode {
  const value = readPref('mirador-theme', 'system');
  return value === 'light' || value === 'dark' ? value : 'system';
}

function applyMode(mode: ThemeMode, pop: HTMLElement): void {
  const root = document.documentElement;
  root.dataset.themeMode = mode;
  if (mode === 'system') delete root.dataset.theme;
  else root.dataset.theme = mode;
  for (const option of Array.from(pop.querySelectorAll<HTMLElement>('[data-theme-opt]'))) {
    option.setAttribute('aria-checked', String(option.dataset.themeOpt === mode));
  }
}

export function mountAppearance(): void {
  const button = document.getElementById('appearance-toggle');
  const pop = document.getElementById('appearance-pop');
  if (!button || !pop) return;

  const status = document.getElementById('appearance-status');
  let statusTimer = 0;
  function announce(text: string): void {
    if (!status) return;
    status.textContent = text;
    status.classList.add('is-visible');
    window.clearTimeout(statusTimer);
    statusTimer = window.setTimeout(() => status.classList.remove('is-visible'), 1200);
  }

  let mode = readMode();

  function syncButton(): void {
    const label = `外观：Material 3，${modeLabels[mode]}`;
    button!.setAttribute('aria-label', label);
    button!.dataset.tip = `Material 3 · ${modeLabels[mode]}`;
  }

  applyMode(mode, pop);
  syncButton();

  function setOpen(open: boolean): void {
    pop!.hidden = !open;
    button!.setAttribute('aria-expanded', String(open));
  }

  button.addEventListener('click', (event) => {
    event.stopPropagation();
    setOpen(pop.hidden);
  });

  pop.addEventListener('click', (event) => {
    const target = (event.target as HTMLElement | null)?.closest<HTMLElement>('[data-theme-opt]');
    if (!target) return;
    event.stopPropagation();
    mode =
      target.dataset.themeOpt === 'light' || target.dataset.themeOpt === 'dark'
        ? target.dataset.themeOpt
        : 'system';
    savePref('mirador-theme', mode);
    applyMode(mode, pop);
    announce(`主题：${modeLabels[mode]}`);
    syncButton();
  });

  document.addEventListener('click', (event) => {
    if (!pop.hidden && !pop.contains(event.target as Node) && !button.contains(event.target as Node)) {
      setOpen(false);
    }
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !pop.hidden) {
      setOpen(false);
      button.focus();
    }
  });
}
