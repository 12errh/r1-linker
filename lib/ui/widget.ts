import { mountShadow, type ShadowMount } from '../dom';
import { contentCss } from './content-style';
import { icon, type IconName } from './icons';

export { icon, type IconName };

export interface MountedUi extends ShadowMount {
  rootEl: HTMLElement;
  toast: (message: string, ms?: number) => void;
}

/** Mount a dedicated shadow host for one page module. */
export function mountUi(id: string): MountedUi {
  const shadow = mountShadow(id, contentCss);
  const rootEl = shadow.root.querySelector<HTMLElement>('.r1-root') ?? document.createElement('div');
  if (!rootEl.isConnected) {
    rootEl.className = 'r1-root';
    shadow.root.appendChild(rootEl);
  }

  let toastTimer: number | undefined;
  const toast = (message: string, ms = 2400): void => {
    let el = shadow.root.querySelector<HTMLElement>('.r1-toast');
    if (!el) {
      el = document.createElement('div');
      el.className = 'r1-toast';
      shadow.root.appendChild(el);
    }
    el.textContent = message;
    el.classList.add('r1-show');
    if (toastTimer) window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => el?.classList.remove('r1-show'), ms);
  };

  return { ...shadow, rootEl, toast };
}

export function spinner(): string {
  return '<span class="r1-spinner" aria-hidden="true"></span>';
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function isTypingTarget(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el) return false;
  const tag = el.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
}
