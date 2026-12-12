import '../ui.css';
import { normalizeConfig } from '../../lib/config';
import { sendOrThrow } from '../../lib/messages';
import type { AppConfig, ModuleFlags } from '../../lib/types';
import { icon, must, toast, type IconName } from '../../lib/ui/page';

const MODULES: Array<{ key: keyof ModuleFlags; name: string; desc: string; icon: IconName }> = [
  {
    key: 'mediaDownloader',
    name: 'Media downloader',
    desc: 'Collect main images, variant images, description images and video from product pages, then download at original resolution.',
    icon: 'image',
  },
  {
    key: 'addressFiller',
    name: 'Checkout address autofill',
    desc: 'Paste a US, UK or AU shipping address and fill the AliExpress address modal with React-safe events.',
    icon: 'cart',
  },
  {
    key: 'orderHelper',
    name: 'Order ID + cost helper',
    desc: 'Adds copy controls to AliExpress order pages and shows the latest order in a Google Sheets HUD.',
    icon: 'copy',
  },
  {
    key: 'research',
    name: 'Sourcing research',
    desc: 'Image-search AliExpress from eBay Research and jump straight to matching products.',
    icon: 'search',
  },
  {
    key: 'bundleDeal',
    name: 'Bundle / Dollar Express bypass',
    desc: 'Adds direct product-page actions to deal cards, deal modals and landing pages.',
    icon: 'bolt',
  },
  {
    key: 'ebayLister',
    name: 'eBay draft lister',
    desc: 'Fill an eBay listing form from the AliExpress product, including photos, description and variations. R1 stops before “List it”.',
    icon: 'list',
  },
  {
    key: 'earlyBird',
    name: 'Free-shipping finder',
    desc: 'At checkout, suggest low-cost Choice items that can close the free-shipping gap. Always confirm shipping in the cart.',
    icon: 'spark',
  },
];

let config: AppConfig = normalizeConfig(undefined);
let dirty = false;

function escapeHtml(value: string): string {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function setDirty(next: boolean): void {
  dirty = next;
  const badge = document.querySelector<HTMLElement>('#save-state');
  if (badge) {
    badge.textContent = next ? 'Unsaved changes' : 'Saved';
    badge.className = `badge ${next ? 'warn' : 'ok'}`;
  }
  const save = document.querySelector<HTMLButtonElement>('#save-all');
  if (save) save.disabled = !next;
}

function render(): void {
  const app = must('#app');
  app.innerHTML = `
    <header class="page-head">
      <div class="app-mark" aria-hidden="true"><span>R1</span></div>
      <div class="grow">
        <div class="page-title">R1 Linker</div>
        <div class="page-sub">Settings for sourcing, checkout and eBay drafts</div>
      </div>
      <span class="badge ok" id="save-state">Saved</span>
      <button class="btn" id="save-all" type="button" disabled>${icon('check')} Save changes</button>
    </header>

    <section>
      <div class="section-title">${icon('list')} Modules</div>
      <p class="section-note">Every module is independent. Nothing is locked behind an auto-redirect toggle.</p>
      <div class="grid-2" id="module-grid"></div>
    </section>

    <section>
      <div class="section-title">${icon('wand')} Automation</div>
      <div class="wide-card toggle-list" id="automation-list"></div>
    </section>

    <section>
      <div class="section-title">${icon('shield')} Data &amp; privacy</div>
      <div class="wide-card stack">
        <div class="row between" style="align-items:flex-start;gap:12px">
          <div>
            <div class="small strong">Local-only processing</div>
            <div class="hint" style="margin-top:2px">Product data, addresses and listing drafts stay in your browser. Orders copied to the Sheets HUD use chrome.storage.local only.</div>
          </div>
          <span class="badge ok">No analytics</span>
        </div>
        <div class="divider"></div>
        <div class="row between" style="align-items:flex-start;gap:12px">
          <div>
            <div class="small strong">Clipboard</div>
            <div class="hint" style="margin-top:2px">Copy buttons write only when you click them. R1 does not read the clipboard in the background.</div>
          </div>
          <span class="badge ok">On demand</span>
        </div>
        <div class="divider"></div>
        <div class="row between" style="align-items:flex-start;gap:12px">
          <div>
            <div class="small strong">eBay automation</div>
            <div class="hint" style="margin-top:2px">The lister fills a draft and stops before “List it”. Review the title, price, photos and variations before publishing. You are responsible for complying with eBay and AliExpress terms.</div>
          </div>
          <span class="badge warn">Review required</span>
        </div>
      </div>
    </section>

    <section>
      <div class="section-title">${icon('info')} About</div>
      <div class="wide-card">
        <div class="row between" style="gap:14px;flex-wrap:wrap">
          <div>
            <div class="strong">R1 Linker 0.1.0</div>
            <div class="hint">Clean-room rebuild. Original code, assets and embedded keys were not reused.</div>
          </div>
          <div class="row" style="gap:7px">
            <button class="btn secondary" id="open-guide" type="button">${icon('wand')} Quick start</button>
            <button class="btn secondary" id="reset-config" type="button">Reset settings</button>
          </div>
        </div>
      </div>
      <div class="page-footer">
        R1 Linker · Made by <span class="credit-name">Rehan Mazhar</span><br />
        Your AliExpress and eBay accounts, your rules.
      </div>
    </section>
  `;

  renderModules();
  renderAutomation();
  bind();
  setDirty(false);
}

function toggleRow(
  name: string,
  desc: string,
  checked: boolean,
  onChange: (checked: boolean) => void,
  iconName?: IconName,
): HTMLElement {
  const row = document.createElement('div');
  row.className = 'toggle-row';
  row.innerHTML = `
    <div class="toggle-text">
      <div class="toggle-name">${iconName ? icon(iconName) : ''} ${escapeHtml(name)}</div>
      <div class="toggle-desc">${escapeHtml(desc)}</div>
    </div>
    <label class="switch">
      <input type="checkbox" aria-label="${escapeHtml(name)}" ${checked ? 'checked' : ''} />
      <span></span>
    </label>
  `;
  row.querySelector('input')?.addEventListener('change', (event) => {
    onChange((event.target as HTMLInputElement).checked);
    setDirty(true);
  });
  return row;
}

function renderModules(): void {
  const grid = must('#module-grid');
  const cards = MODULES.map((module) => {
    const card = document.createElement('div');
    card.className = 'feature';
    card.innerHTML = `
      <div class="feature-icon">${icon(module.icon)}</div>
      <div class="row between" style="align-items:flex-start;gap:8px">
        <div>
          <div class="feature-name">${escapeHtml(module.name)}</div>
          <div class="feature-desc">${escapeHtml(module.desc)}</div>
        </div>
        <label class="switch">
          <input type="checkbox" aria-label="${escapeHtml(module.name)}" ${config.modules[module.key] ? 'checked' : ''} />
          <span></span>
        </label>
      </div>
    `;
    card.querySelector('input')?.addEventListener('change', (event) => {
      config = {
        ...config,
        modules: { ...config.modules, [module.key]: (event.target as HTMLInputElement).checked },
      };
      setDirty(true);
    });
    return card;
  });
  grid.replaceChildren(...cards);
}

function renderAutomation(): void {
  const list = must('#automation-list');
  list.replaceChildren(
    toggleRow(
      'Bundle Deal auto-open',
      'On supported Bundle Deals and Dollar Express landing pages, open the canonical item page automatically.',
      config.bundleDealAutoRedirect,
      (checked) => {
        config = { ...config, bundleDealAutoRedirect: checked };
      },
      'bolt',
    ),
  );
}

async function save(): Promise<AppConfig | null> {
  const saveButton = document.querySelector<HTMLButtonElement>('#save-all');
  if (saveButton) saveButton.disabled = true;
  try {
    config = await sendOrThrow<AppConfig>({ type: 'config.save', patch: config });
    setDirty(false);
    return config;
  } catch (error) {
    toast(error instanceof Error ? error.message : 'Could not save settings.');
    if (saveButton) saveButton.disabled = false;
    return null;
  }
}

function bind(): void {
  must('#save-all').addEventListener('click', () => void save());

  must('#reset-config').addEventListener('click', async () => {
    if (!window.confirm('Reset every R1 Linker setting to its defaults?')) return;
    config = normalizeConfig(undefined);
    try {
      await sendOrThrow<AppConfig>({ type: 'config.save', patch: config });
      render();
      toast('Settings reset.');
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Reset failed.');
    }
  });

  must('#open-guide').addEventListener('click', () => {
    void chrome.tabs.create({ url: chrome.runtime.getURL('/onboarding.html') });
  });

  document.addEventListener('keydown', (event) => {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') {
      event.preventDefault();
      void save();
    }
  });

  window.addEventListener('beforeunload', (event) => {
    if (dirty) {
      event.preventDefault();
      event.returnValue = '';
    }
  });
}

async function init(): Promise<void> {
  try {
    config = await sendOrThrow<AppConfig>({ type: 'config.get' });
  } catch {
    config = normalizeConfig(undefined);
    toast('Could not load saved settings.');
  }
  render();
  must('#app').setAttribute('aria-busy', 'false');
}

void init();
