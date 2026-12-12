import '../ui.css';
import { icon, must, type IconName } from '../../lib/ui/page';

const FEATURES: Array<{ icon: IconName; name: string; desc: string }> = [
  {
    icon: 'image',
    name: 'Media, at full size',
    desc: 'Main gallery, variant photos, description images and video — deduplicated and downloaded into tidy folders.',
  },
  {
    icon: 'list',
    name: 'eBay drafts that respect review',
    desc: 'Build the photos, description and variation grid. R1 stops before “List it” so you can check every field.',
  },
  {
    icon: 'cart',
    name: 'Address autofill',
    desc: 'Paste a US, UK or AU address once. R1 fills the AliExpress address modal without touching the phone or country.',
  },
  {
    icon: 'copy',
    name: 'Orders into Sheets',
    desc: 'Copy the order ID and clean cost in two clicks. A draggable HUD on Google Sheets keeps the latest order handy.',
  },
  {
    icon: 'bolt',
    name: 'Deal-page bypass',
    desc: 'Jump from Bundle Deals and Dollar Express pages to the canonical product page.',
  },
  {
    icon: 'search',
    name: 'Sourcing research',
    desc: 'Reverse-image search AliExpress from eBay Research and jump straight to matching products.',
  },
];

function escapeHtml(value: string): string {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function render(): void {
  const status = `<span class="badge ok">All tools included</span>`;

  must('#app').innerHTML = `
    <header class="page-head">
      <div class="app-mark" aria-hidden="true"><span>R1</span></div>
      <div class="grow">
        <div class="page-title">R1 Linker</div>
        <div class="page-sub">A calmer sourcing workflow</div>
      </div>
      ${status}
      <button class="btn secondary" id="open-options" type="button">${icon('settings')} Settings</button>
    </header>

    <section class="hero">
      <div class="hero-eyebrow">Welcome</div>
      <h1 class="hero-title">Source on AliExpress.<br />Sell on eBay.</h1>
      <p class="hero-sub">Download the media, fill the checkout, draft the listing and keep your orders straight — without hopping between a dozen tabs. Every tool is included, and the final action stays yours.</p>
      <div class="hero-actions">
        <button class="btn" id="setup" type="button">${icon('settings')} Choose your tools</button>
        <button class="btn secondary" id="open-ali" type="button">${icon('external')} Open AliExpress</button>
      </div>
      <div class="hero-credit">A clean-room rebuild · Made by <span class="strong">Rehan Mazhar</span></div>
    </section>

    <div class="steps">
      <div class="step">
        <div class="step-num">1</div>
        <div class="step-name">Pick your tools</div>
        <div class="step-desc">Every module is independent. Turn on only what you use from the popup or settings.</div>
      </div>
      <div class="step">
        <div class="step-num">2</div>
        <div class="step-name">Work the product page</div>
        <div class="step-desc">Open the R1 button on a product page to grab media, copy a clean link or start an eBay draft.</div>
      </div>
      <div class="step">
        <div class="step-num">3</div>
        <div class="step-name">Review, then publish</div>
        <div class="step-desc">Checkout autofill and eBay drafts always leave the final action to you.</div>
      </div>
    </div>

    <div class="section-title">${icon('spark')} What is inside</div>
    <div class="feature-grid">
      ${FEATURES.map(
        (feature) => `
        <div class="feature">
          <div class="feature-icon">${icon(feature.icon)}</div>
          <div class="feature-name">${escapeHtml(feature.name)}</div>
          <div class="feature-desc">${escapeHtml(feature.desc)}</div>
        </div>`,
      ).join('')}
    </div>

    <div class="section-title">${icon('shield')} How it handles your data</div>
    <div class="wide-card stack">
      <div class="row" style="align-items:flex-start;gap:10px">
        <div class="feature-icon" style="margin:0">${icon('lock')}</div>
        <div>
          <div class="small strong">No developer server</div>
          <div class="hint">R1 talks directly to AliExpress and eBay from your browser. There is no analytics endpoint and no account with us.</div>
        </div>
      </div>
      <div class="divider"></div>
      <div class="row" style="align-items:flex-start;gap:10px">
        <div class="feature-icon" style="margin:0">${icon('lock')}</div>
        <div>
          <div class="small strong">Your accounts stay yours</div>
          <div class="hint">R1 has no developer server and no account of its own. It works inside the AliExpress and eBay pages you are already signed in to.</div>
        </div>
      </div>
      <div class="divider"></div>
      <div class="row" style="align-items:flex-start;gap:10px">
        <div class="feature-icon" style="margin:0">${icon('list')}</div>
        <div>
          <div class="small strong">You press the final button</div>
          <div class="hint">Checkout addresses are filled, not submitted. eBay drafts are populated, not published. Order syncing only copies to the clipboard or the local Sheets HUD.</div>
        </div>
      </div>
    </div>

    <div class="section-title">${icon('wand')} Where R1 appears</div>
    <div class="wide-card row between" style="gap:12px;flex-wrap:wrap">
      <div>
        <div class="small strong">Look for the R1 button</div>
        <div class="hint">On AliExpress product, checkout, order and deal pages, on eBay listing and research pages, and on Google Sheets.</div>
      </div>
    </div>

    <div class="page-footer">
      R1 Linker · Made by <span class="credit-name">Rehan Mazhar</span><br />
      AliExpress and eBay are trademarks of their respective owners. R1 Linker is an independent tool.
    </div>
  `;

  must('#setup').addEventListener('click', () => {
    void chrome.tabs.create({ url: chrome.runtime.getURL('/options.html') });
  });
  must('#open-options').addEventListener('click', () => {
    void chrome.tabs.create({ url: chrome.runtime.getURL('/options.html') });
  });
  must('#open-ali').addEventListener('click', () => {
    void chrome.tabs.create({ url: 'https://www.aliexpress.com/' });
  });

  must('#app').setAttribute('aria-busy', 'false');
}

function init(): void {
  render();
}

init();
