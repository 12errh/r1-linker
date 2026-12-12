export { icon, type IconName } from './icons';

/** Small helpers shared by the extension's own pages (popup, options, onboarding). */

export function $(selector: string, root: ParentNode = document): HTMLElement | null {
  return root.querySelector<HTMLElement>(selector);
}

export function must<T extends HTMLElement>(selector: string, root: ParentNode = document): T {
  const el = root.querySelector<T>(selector);
  if (!el) throw new Error(`Missing element: ${selector}`);
  return el;
}

export function html(strings: TemplateStringsArray, ...values: unknown[]): string {
  return strings.reduce((out, chunk, index) => out + chunk + (values[index] ?? ''), '');
}

export function toast(message: string, ms = 2200): void {
  let el = document.querySelector<HTMLElement>('.toast');
  if (!el) {
    el = document.createElement('div');
    el.className = 'toast';
    document.body.appendChild(el);
  }
  el.textContent = message;
  el.classList.add('show');
  window.setTimeout(() => el?.classList.remove('show'), ms);
}

export async function copyToClipboard(text: string): Promise<boolean> {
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

export function openTab(url: string): void {
  if (/^https:\/\//.test(url)) {
    void chrome.tabs.create({ url });
  }
}

export function openOptions(hash = ''): void {
  const url = chrome.runtime.getURL(`/options.html${hash ? `#${hash}` : ''}`);
  void chrome.tabs.create({ url });
}

export function openOnboarding(): void {
  void chrome.tabs.create({ url: chrome.runtime.getURL('/onboarding.html') });
}
