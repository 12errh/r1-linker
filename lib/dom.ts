export const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export async function waitFor<T>(
  fn: () => T | null | undefined,
  timeout = 15_000,
  interval = 200,
): Promise<T | null> {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    const value = fn();
    if (value) return value;
    await sleep(interval);
  }
  return null;
}

export function isVisible(el: Element | null): el is HTMLElement {
  if (!(el instanceof HTMLElement)) return false;
  const rect = el.getBoundingClientRect();
  if (rect.width === 0 || rect.height === 0) return false;
  const style = getComputedStyle(el);
  return style.display !== 'none' && style.visibility !== 'hidden' && style.opacity !== '0';
}

export function setNativeValue(
  el: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement,
  value: string,
): void {
  const proto = Object.getPrototypeOf(el) as object;
  const descriptor = Object.getOwnPropertyDescriptor(proto, 'value');
  if (descriptor?.set) descriptor.set.call(el, value);
  else el.value = value;

  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
  el.dispatchEvent(new Event('blur', { bubbles: true }));
}

export function clickElement(el: HTMLElement): void {
  el.scrollIntoView({ block: 'center', inline: 'center' });
  el.focus();
  el.click();
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const area = document.createElement('textarea');
      area.value = text;
      area.style.cssText = 'position:fixed;top:0;left:0;opacity:0;';
      document.body.appendChild(area);
      area.select();
      const ok = document.execCommand('copy');
      area.remove();
      return ok;
    } catch {
      return false;
    }
  }
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function absoluteUrl(raw: string): string {
  try {
    return new URL(raw, location.href).href;
  } catch {
    return raw;
  }
}

export interface ShadowMount {
  host: HTMLElement;
  root: ShadowRoot;
}

export function mountShadow(id: string, css: string): ShadowMount {
  const existing = document.getElementById(id);
  if (existing?.shadowRoot) return { host: existing, root: existing.shadowRoot };

  const host = document.createElement('div');
  host.id = id;
  host.style.cssText = 'all:initial;position:fixed;z-index:2147483000;';
  const root = host.attachShadow({ mode: 'open' });
  const style = document.createElement('style');
  style.textContent = css;
  root.appendChild(style);
  document.documentElement.appendChild(host);
  return { host, root };
}

export function onPointerDrag(
  handle: HTMLElement,
  options: {
    onStart?: () => void;
    onMove: (dy: number, velocity: number) => void;
    onEnd: (velocity: number) => void;
  },
): () => void {
  let startY = 0;
  let lastY = 0;
  let lastT = 0;
  let velocity = 0;
  let active = false;

  const down = (event: PointerEvent) => {
    active = true;
    startY = event.clientY;
    lastY = startY;
    lastT = performance.now();
    velocity = 0;
    handle.setPointerCapture(event.pointerId);
    options.onStart?.();
  };

  const move = (event: PointerEvent) => {
    if (!active) return;
    const now = performance.now();
    const dt = Math.max(1, now - lastT);
    velocity = ((event.clientY - lastY) / dt) * 1000;
    lastY = event.clientY;
    lastT = now;
    options.onMove(event.clientY - startY, velocity);
  };

  const up = () => {
    if (!active) return;
    active = false;
    options.onEnd(velocity);
  };

  handle.addEventListener('pointerdown', down);
  window.addEventListener('pointermove', move, { passive: true });
  window.addEventListener('pointerup', up);
  window.addEventListener('pointercancel', up);

  return () => {
    handle.removeEventListener('pointerdown', down);
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', up);
    window.removeEventListener('pointercancel', up);
  };
}
