import '../ui.css';
import { normalizeConfig } from '../../lib/config';
import { sendOrThrow } from '../../lib/messages';
import type { AppConfig, ModuleFlags } from '../../lib/types';
import { $, icon, must, openOnboarding, openOptions, toast } from '../../lib/ui/page';

const MODULES: Array<{
  key: keyof ModuleFlags;
  name: string;
  desc: string;
  icon: Parameters<typeof icon>[0];
}> = [
  {
    key: 'mediaDownloader',
    name: 'Media downloader',
    desc: 'Save product images and videos at full resolution.',
    icon: 'image',
  },
  {
    key: 'addressFiller',
    name: 'Checkout autofill',
    desc: 'Paste a US, UK or AU address into the AliExpress address form.',
    icon: 'cart',
  },
  {
    key: 'orderHelper',
    name: 'Order helper',
    desc: 'Copy order ID and total; surfaces the latest order on Google Sheets.',
    icon: 'copy',
  },
  {
    key: 'research',
    name: 'Sourcing research',
    desc: 'Reverse-image search and shortlist AliExpress matches.',
    icon: 'search',
  },
  {
    key: 'bundleDeal',
    name: 'Bundle bypass',
    desc: 'Open the real product page from Bundle Deals and Dollar Express.',
    icon: 'bolt',
  },
  {
    key: 'ebayLister',
    name: 'eBay draft lister',
    desc: 'Draft a listing from an AliExpress product. You review before publishing.',
    icon: 'list',
  },
  {
    key: 'earlyBird',
    name: 'Free-shipping finder',
    desc: 'Suggest cheap Choice fillers for the free-shipping threshold.',
    icon: 'spark',
  },
];

let config: AppConfig = normalizeConfig(undefined);

function renderShell(): void {
  const app = must('#app');
  app.innerHTML = `
    <header class="popup-head">
      <div class="app-mark" aria-hidden="true"><span>R1</span></div>
      <div class="grow">
        <div class="app-name">R1 Linker</div>
        <div class="app-sub">AliExpress sourcing, checkout &amp; eBay drafts</div>
      </div>
      <button class="icon-btn" id="open-settings" type="button" aria-label="Open settings">${icon('settings')}</button>
    </header>

    <section class="card tight">
      <div class="card-head" style="padding:2px 2px 4px">
        <div class="card-title">${icon('list')} Modules</div>
        <span class="card-sub" style="margin:0">Independent</span>
      </div>
      <div class="toggle-list" id="module-list"></div>
    </section>

    <section class="card tight">
      <div class="card-head" style="padding:2px 2px 4px">
        <div class="card-title">${icon('bolt')} Automation</div>
      </div>
      <div id="automation-list"></div>
    </section>

    <div class="btn-row" style="margin-top:0">
      <button class="btn secondary grow" id="open-guide" type="button">${icon('wand')} Quick start</button>
      <button class="btn secondary grow" id="open-options" type="button">${icon('settings')} Settings</button>
    </div>

    <footer class="footer-credit">R1 Linker · Made by Rehan Mazhar</footer>
  `;
  app.setAttribute('aria-busy', 'false');
}

function toggleRow(
  name: string,
  desc: string,
  checked: boolean,
  onChange: (checked: boolean) => void | Promise<void>,
  iconName?: Parameters<typeof icon>[0],
): HTMLElement {
  const row = document.createElement('div');
  row.className = 'toggle-row';
  row.innerHTML = `
    <div class="toggle-text">
      <div class="toggle-name">${iconName ? icon(iconName) : ''} ${name}</div>
      <div class="toggle-desc">${desc}</div>
    </div>
    <label class="switch">
      <input type="checkbox" aria-label="${name.replace(/"/g, '&quot;')}" ${checked ? 'checked' : ''} />
      <span></span>
    </label>
  `;
  const input = row.querySelector<HTMLInputElement>('input');
  input?.addEventListener('change', async () => {
    if (!input) return;
    const next = input.checked;
    try {
      await onChange(next);
    } catch (error) {
      input.checked = !next;
      toast(error instanceof Error ? error.message : 'Could not save that setting.');
    }
  });
  return row;
}

function renderToggles(): void {
  const moduleList = $('#module-list');
  const automationList = $('#automation-list');
  if (!moduleList || !automationList) return;
  moduleList.replaceChildren(
    ...MODULES.map((module) =>
      toggleRow(
        module.name,
        module.desc,
        config.modules[module.key],
        async (checked) => {
          config = await sendOrThrow<AppConfig>({
            type: 'config.save',
            patch: { modules: { ...config.modules, [module.key]: checked } },
          });
        },
        module.icon,
      ),
    ),
  );

  automationList.replaceChildren(
    toggleRow(
      'Bundle Deal auto-open',
      'Skips Bundle Deals / Dollar Express landing pages and opens the item page.',
      config.bundleDealAutoRedirect,
      async (checked) => {
        config = await sendOrThrow<AppConfig>({
          type: 'config.save',
          patch: { bundleDealAutoRedirect: checked },
        });
      },
      'bolt',
    ),
  );
}

async function init(): Promise<void> {
  renderShell();
  try {
    config = await sendOrThrow<AppConfig>({ type: 'config.get' });
  } catch {
    config = normalizeConfig(undefined);
    toast('Could not load settings. Using defaults.');
  }
  renderToggles();

  $('#open-settings')?.addEventListener('click', () => openOptions());
  $('#open-options')?.addEventListener('click', () => openOptions());
  $('#open-guide')?.addEventListener('click', () => openOnboarding());
}

void init();
