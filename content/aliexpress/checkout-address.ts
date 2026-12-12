import { CONFIG_KEY, normalizeConfig } from '../../lib/config';
import { parseAddress, type ParsedAddress } from '../../lib/address/parse';
import { sleep, waitFor, isVisible, setNativeValue } from '../../lib/dom';
import { escapeHtml, mountUi, spinner } from '../../lib/ui/widget';
import { requestCheckoutState } from '../shared/checkout-bridge';
import type { AppConfig } from '../../lib/types';

type FieldRole =
  | 'firstName'
  | 'lastName'
  | 'street1'
  | 'street2'
  | 'city'
  | 'state'
  | 'zip'
  | 'phone'
  | 'country'
  | 'search'
  | 'other';

const FORBIDDEN_ATTR = /country|phone|tel|mobile|search|autocomplete|camera/i;

function describe(el: HTMLElement): string {
  const input = el as HTMLInputElement;
  const label =
    (input.labels && input.labels.length > 0 ? [...input.labels].map((l) => l.textContent ?? '').join(' ') : '') ||
    el.getAttribute('aria-label') ||
    input.placeholder ||
    input.name ||
    el.id ||
    el.closest('label')?.textContent ||
    '';
  return String(label).replace(/\s+/g, ' ').trim().slice(0, 120).toLowerCase();
}

function classify(el: HTMLElement): FieldRole {
  const text = describe(el);
  if (/phone|mobile|tel\b|telephone/.test(text)) return 'phone';
  if (/country|region\b/.test(text) && !/state|province/.test(text)) return 'country';
  if (/search|autocomplete|lookup/.test(text)) return 'search';
  if (/first\s*name|given\s*name|forename/.test(text)) return 'firstName';
  if (/last\s*name|surname|family\s*name/.test(text)) return 'lastName';
  if (/apt|suite|unit|address\s*2|address2|line\s*2|house\s*number/.test(text)) return 'street2';
  if (/street|address\s*1|address1|address\b|line\s*1/.test(text)) return 'street1';
  if (/city|town|suburb/.test(text)) return 'city';
  if (/state|province|county/.test(text)) return 'state';
  if (/zip|postal|post\s*code|postcode/.test(text)) return 'zip';
  return 'other';
}

function isForbidden(el: HTMLElement): boolean {
  if (el.matches('input[type="hidden"], input[type="search"]')) return true;
  if (el.getAttribute('role') === 'combobox' && classify(el) !== 'state') return true;
  if (el.closest('[class*="country" i], [class*="phone" i], [class*="search" i], [class*="autocomplete" i]')) {
    return true;
  }
  const role = classify(el);
  return role === 'phone' || role === 'country' || role === 'search';
}

function modalRoot(): HTMLElement | null {
  const candidates = [
    ...document.querySelectorAll<HTMLElement>(
      '.comet-modal, [role="dialog"], [class*="modal" i], [class*="drawer" i]',
    ),
  ].filter((el) => isVisible(el) && el.querySelector('input, select, textarea'));
  return candidates.find((el) => /address|street|city|postal|zip/i.test(el.textContent ?? '')) ?? candidates[0] ?? null;
}

function findFormInputs(root: HTMLElement): HTMLElement[] {
  return [...root.querySelectorAll<HTMLElement>('input, select, textarea')].filter(
    (el) => isVisible(el) && !isForbidden(el),
  );
}

async function ensureAddressForm(): Promise<HTMLElement | null> {
  const existing = modalRoot();
  if (existing && findFormInputs(existing).length >= 3) return existing;

  const scoped = [
    ...document.querySelectorAll<HTMLElement>(
      '[data-pl="address-list-item"] .ae-address-item-edit-btn, .ae-address-item-edit-btn, [data-pl="address-add"] button.add-address, [class*="address" i] button, [class*="address" i] a',
    ),
  ].filter((el) => isVisible(el));
  const change = scoped.find((el) => /^(change|edit)$/i.test((el.textContent ?? '').trim()));
  const add = scoped.find((el) => /add\s+(?:a\s+)?(?:new\s+)?address/i.test(el.textContent ?? ''));
  const target = change ?? add;
  if (!target) return null;

  target.click();
  return waitFor(
    () => {
      const modal = modalRoot();
      return modal && findFormInputs(modal).length >= 3 ? modal : null;
    },
    9000,
    250,
  );
}

function countryFromPage(root: HTMLElement | null): string {
  const text = (root?.textContent ?? '').slice(0, 20_000);
  if (/united\s*kingdom|great\s*britain/i.test(text)) return 'UK';
  if (/australia/i.test(text)) return 'AU';
  if (/united\s*states/i.test(text)) return 'US';
  return '';
}

function expectedCountryCode(country: string): string {
  return country === 'UK' ? 'GB' : country;
}

function addressCountry(address: ParsedAddress): string {
  return address.country;
}

function pickOption(select: HTMLSelectElement, desired: string): boolean {
  const target = desired.trim().toLowerCase();
  if (!target) return false;
  const options = [...select.options];
  const apply = (option: HTMLOptionElement): boolean => {
    select.value = option.value;
    select.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  };
  const exact = options.find((option) => (option.textContent ?? '').trim().toLowerCase() === target);
  if (exact) return apply(exact);
  const partial = options.find((option) => {
    const text = (option.textContent ?? '').trim().toLowerCase();
    return text.length > 1 && (text.includes(target) || target.includes(text));
  });
  return partial ? apply(partial) : false;
}

interface FillPlan {
  firstName?: string;
  lastName?: string;
  street1?: string;
  street2?: string;
  city?: string;
  state?: string;
  zip?: string;
}

function planFor(address: ParsedAddress): FillPlan {
  if (address.country === 'US') {
    return {
      firstName: address.firstName,
      lastName: address.lastName,
      street1: address.street1,
      street2: address.street2,
      city: address.city,
      state: address.state,
      zip: address.zip,
    };
  }
  if (address.country === 'UK') {
    return {
      firstName: address.firstName,
      lastName: address.lastName,
      street1: address.street1,
      street2: address.street2,
      city: address.city,
      state: address.county ?? address.city,
      zip: address.postcode,
    };
  }
  return {
    firstName: address.firstName,
    lastName: address.lastName,
    street1: address.street1,
    street2: address.street2,
    city: address.suburb,
    state: address.state,
    zip: address.postcode,
  };
}

function fillField(el: HTMLElement, value: string): boolean {
  if (!value) return false;
  if (el instanceof HTMLSelectElement) {
    if (pickOption(el, value)) return true;
    if (pickOption(el, 'other')) return true;
    return false;
  }
  if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
    setNativeValue(el, value);
    return true;
  }
  return false;
}

export async function mountAddressFiller(): Promise<void> {
  let config: AppConfig = normalizeConfig(undefined);
  try {
    config = await new Promise<AppConfig>((resolve) => {
      chrome.storage.local.get([CONFIG_KEY], (items) => {
        void chrome.runtime.lastError;
        resolve(normalizeConfig(items[CONFIG_KEY] as AppConfig | undefined));
      });
    });
  } catch {
    // Defaults keep the filler available.
  }
  if (!config.modules.addressFiller) return;

  const ui = mountUi('r1-address-ui');
  let parsed: ParsedAddress | null = null;
  let parseError = '';
  let filling = false;
  let status = '';

  const render = (): void => {
    const preview = parsed
      ? `
        <div class="r1-card" style="margin:8px 0 0">
          <div class="r1-row r1-between">
            <span class="r1-badge r1-ok">${escapeHtml(parsed.country)} address</span>
            <span class="r1-tiny r1-muted">${Math.round(parsed.confidence * 100)}% parsed</span>
          </div>
          <table class="r1-table" style="margin-top:6px">
            <tbody>
              <tr><td class="r1-muted">Name</td><td>${escapeHtml(parsed.fullName)}</td></tr>
              <tr><td class="r1-muted">Street</td><td>${escapeHtml(parsed.street1)}${
                parsed.street2 ? `<br />${escapeHtml(parsed.street2)}` : ''
              }</td></tr>
              <tr><td class="r1-muted">City</td><td>${escapeHtml(
                parsed.country === 'AU' ? parsed.suburb : parsed.city,
              )}</td></tr>
              <tr><td class="r1-muted">State</td><td>${escapeHtml(
                parsed.country === 'UK' ? parsed.county ?? '' : parsed.state,
              )}</td></tr>
              <tr><td class="r1-muted">Postcode</td><td>${escapeHtml(
                parsed.country === 'UK' ? parsed.postcode : parsed.country === 'AU' ? parsed.postcode : parsed.zip,
              )}</td></tr>
            </tbody>
          </table>
          ${
            parsed.notes.length > 0
              ? `<div class="r1-note" style="margin-top:6px">${parsed.notes.map(escapeHtml).join('<br />')}</div>`
              : ''
          }
        </div>`
      : '';

    ui.rootEl.innerHTML = `
      <div class="r1-hud" style="right:auto;left:18px;bottom:18px">
        <div class="r1-floating">
          <div class="r1-row">
            <div class="r1-brand">R1</div>
            <div class="r1-grow">
              <div class="r1-strong">Checkout address</div>
              <div class="r1-small r1-muted">Paste a US, UK or AU address. Country and phone are never touched.</div>
            </div>
            <button type="button" class="r1-iconbtn" data-action="close" aria-label="Close">✕</button>
          </div>
          <textarea class="r1-textarea" data-field="address" placeholder="Full name&#10;Street address&#10;City, State ZIP&#10;Country" style="margin-top:9px"></textarea>
          ${
            parseError
              ? `<div class="r1-banner r1-warn" style="margin-top:8px"><span>⚠</span><div>${escapeHtml(parseError)}</div></div>`
              : ''
          }
          ${preview}
          <div class="r1-actions" style="margin-top:9px">
            <button type="button" class="r1-btn r1-grow" data-action="fill" ${filling || !parsed ? 'disabled' : ''}>
              ${filling ? spinner() : 'Fill address form'}
            </button>
            <button type="button" class="r1-btn r1-btn-secondary" data-action="clear">Clear</button>
          </div>
          ${status ? `<div class="r1-note" style="margin-top:7px">${escapeHtml(status)}</div>` : ''}
          <div class="r1-note" style="margin-top:7px">R1 fills the fields and stops. Review the address and press Save yourself.</div>
        </div>
      </div>
    `;

    const textarea = ui.rootEl.querySelector<HTMLTextAreaElement>('[data-field="address"]');
    if (textarea) {
      textarea.addEventListener('input', () => {
        const outcome = parseAddress(textarea.value);
        if (outcome.ok) {
          parsed = outcome.address;
          parseError = '';
        } else {
          parsed = null;
          parseError = textarea.value.trim() ? outcome.error : '';
        }
        const cursor = textarea.selectionStart;
        render();
        const next = ui.rootEl.querySelector<HTMLTextAreaElement>('[data-field="address"]');
        if (next) {
          next.value = textarea.value;
          next.focus();
          next.setSelectionRange(cursor, cursor);
        }
      });
    }
    ui.rootEl.querySelector('[data-action="close"]')?.addEventListener('click', () => ui.host.remove());
    ui.rootEl.querySelector('[data-action="clear"]')?.addEventListener('click', () => {
      parsed = null;
      parseError = '';
      status = '';
      render();
    });
    ui.rootEl.querySelector('[data-action="fill"]')?.addEventListener('click', () => void fill());
  };

  const fill = async (): Promise<void> => {
    if (!parsed || filling) return;
    filling = true;
    status = 'Opening the address form…';
    render();
    try {
      const root = await ensureAddressForm();
      if (!root) {
        status = 'Could not find the address form. Open “Change” or “Add address” on the checkout page, then retry.';
        return;
      }

      const checkout = await requestCheckoutState().catch(() => null);
      const pageCountry = countryFromPage(root) || checkout?.country || '';
      const wanted = expectedCountryCode(addressCountry(parsed));
      if (pageCountry && wanted && pageCountry !== wanted && !(pageCountry === 'UK' && wanted === 'GB')) {
        status = `The checkout address is set to ${pageCountry}, but this address is ${parsed.country}. R1 will not change the country: switch it yourself or paste a matching address.`;
        return;
      }

      const plan = planFor(parsed);
      const inputs = findFormInputs(root);
      const filled = new Set<string>();
      for (const el of inputs) {
        const role = classify(el);
        const value = plan[role as keyof FillPlan];
        if (!value) continue;
        if (filled.has(role)) continue;
        if (fillField(el, value)) filled.add(role);
      }

      const expected = Object.entries(plan).filter(([, value]) => Boolean(value));
      const missing = expected.filter(([key]) => !filled.has(key)).map(([key]) => key);
      const countryNote = pageCountry
        ? ''
        : ' The country could not be read from this page, so verify it before saving.';
      if (filled.size === 0) {
        status = 'No matching address fields were found. Open the address editor and retry.';
      } else if (missing.length > 0) {
        status = `Filled ${filled.size} fields. Check ${missing.join(', ')} manually, then save.${countryNote}`;
      } else {
        status = `Filled ${filled.size} fields. Review the address and press Save.${countryNote}`;
      }
      await sleep(150);
    } catch {
      status = 'Address filling failed. Nothing was submitted.';
    } finally {
      filling = false;
      render();
    }
  };

  render();
}
