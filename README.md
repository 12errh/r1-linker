<div align="center">

<img src="public/icon/128.png" width="96" height="96" alt="R1 Linker logo" />

# R1 Linker

**AliExpress sourcing, media, checkout and eBay listing assistant for Chrome.**

[![Chrome MV3](https://img.shields.io/badge/Chrome-Manifest%20V3-4285F4?logo=googlechrome&logoColor=white)](https://developer.chrome.com/docs/extensions/develop/migrate/what-is-mv3)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Built with WXT](https://img.shields.io/badge/Built%20with-WXT-0A84FF)](https://wxt.dev/)
[![Tests](https://img.shields.io/badge/tests-123%20passing-34C759)](./TESTING.md)
[![License: PolyForm Noncommercial](https://img.shields.io/badge/license-PolyForm%20Noncommercial-FF9F0A)](./LICENSE)
[![Status](https://img.shields.io/badge/status-active-34C759)](#)

Made by **Rehan Mazhar**

</div>

---

R1 Linker is a Chrome extension for people who source on AliExpress and sell on eBay. It collects product media, autofills checkout addresses, finds cheap items to close a free-shipping gap, copies order IDs and costs, and prepares eBay listing drafts that you always review before publishing.

It is a clean-room build: no original AliLinker code, assets, strings or embedded keys are reused.

## Features

| Module | What it does |
| --- | --- |
| **Media downloader** | Collects main, variant, description and video media from AliExpress product pages, de-duplicates resized CDN URLs, separates the categories, and downloads originals into `R1 Linker/<item>_<title>/`. HLS videos are stitched in the page and saved as MP4. |
| **eBay draft lister** | Opens a reference eBay listing, clicks **Sell similar**, fills photos, title, price, quantity, description and the MSKU variation grid, then stops. It never presses **List it**. |
| **Checkout address autofill** | Parses a pasted US, UK or Australian address and fills the AliExpress address modal with React-safe events. Country, phone and the address search box are never touched. |
| **Free-shipping finder (Early Bird)** | Reads the current checkout, finds the free-shipping gap, ranks low-cost Choice items and can merge one item + SKU into the checkout URL. Nothing is ordered. |
| **Order helper** | Adds a two-stage copy control to AliExpress order cards: first the order ID, then the numeric cost. |
| **Google Sheets HUD** | Shows the latest copied order on Google Sheets with copy/clear controls. It never writes to your sheet. |
| **Sourcing research** | On eBay Research rows, upgrades the thumbnail to full size and sends the photo to AliExpress visual search. |
| **Bundle / Dollar Express bypass** | Adds direct-product actions to deal cards, modals and landing pages, with an optional auto-open setting. |
| **Visual-search helper** | Receives a pending product photo on AliExpress and hands it to the camera / paste flow. |
| **eBay order helper** | Copies the eBay order number, then the net earnings, from order pages. |

Every module is independent. There is no account, API key, subscription or “PRO” gate.

## Installation

R1 Linker is not on the Chrome Web Store yet. Load it from source:

### Prerequisites

- [Node.js](https://nodejs.org/) 20 or newer
- [pnpm](https://pnpm.io/) 9 or newer
- Google Chrome or another Chromium browser (Chrome 111+)

### Build and load

```bash
git clone https://github.com/12errh/r1-linker.git
cd r1-linker
pnpm install
pnpm build
```

1. Open `chrome://extensions`.
2. Turn on **Developer mode** (top right).
3. Click **Load unpacked**.
4. Select the generated folder: `.output/chrome-mv3`.
5. Pin **R1 Linker** from the puzzle-piece menu.

### Update after a rebuild

```bash
pnpm build
```

Then press the reload arrow on the R1 Linker card in `chrome://extensions` and refresh the page you are testing. Content scripts do not hot-reload.

## Setup

1. Click the R1 toolbar icon.
2. Choose which modules you want. All seven are available; **Free-shipping finder** is off by default.
3. Sign in to the sites whose account features you want to use:
   - **AliExpress** for checkout, address autofill, Early Bird and order pages.
   - **eBay** for the draft lister, Research and the eBay order helper.
   - **Google** for the Sheets HUD.
4. Open a supported page. The R1 button appears where it is relevant (product pages, checkout, orders, eBay listing/research pages, Google Sheets).

No R1 account is created and no credentials are sent anywhere.

### Permissions

| Permission | Why it is needed |
| --- | --- |
| `storage` | Saves your module settings and the latest order shown in the Sheets HUD. |
| `downloads` | Saves product images and videos. |
| `contextMenus` | Adds “Search AliExpress by this image” to the image right-click menu. |
| `clipboardWrite` | Copies order IDs, costs, links and image data only when you click a copy action. |
| Host access (`aliexpress.com`, `aliexpress.us`, `aliexpress.ru`, `alicdn.com`, `aliexpress-media.com`, `ebay.com`, `ebayimg.com`, `docs.google.com/spreadsheets`) | Reads the pages you use, fetches image bytes and shows the in-page panels. |

## Usage

### Product page

- Press the **R1** button (bottom right).
- **Media**: filter by Main / Variant / Description / Video, select assets, then **Download**.
- **eBay**: paste a reference eBay listing URL, choose markup, quantity, title and single/variation mode, then **Start eBay draft**.

### Checkout

- Paste an address in the left R1 card and press **Fill address form**. Review it, then press Save yourself.
- Enable **Free-shipping finder** to get the Early Bird HUD on the right. Press **Find filler items**, then **Add → Confirm** to merge an item into the checkout URL.

### Orders and Sheets

- On an AliExpress order page, press the R1 pill once for the order ID and again for the cost.
- Open a Google Sheet to see the latest order in the R1 HUD. Paste into column E (ID) and column I (cost); columns F, G and H are never touched.

### eBay Research

- Open Seller Hub → Research and press **📷 Ali** on a row. AliExpress opens with the image-search helper ready.

### Bundle Deals / Dollar Express

- Open a deal page: R1 shows **Open product page** and **Copy link**.
- On storefront cards, press the **⚡ Direct** pill.
- Turn on **Bundle Deal auto-open** in the popup if you want the real product page opened automatically.

## Development

```bash
pnpm install
pnpm dev        # WXT dev server
pnpm build      # production build in .output/chrome-mv3
pnpm compile    # TypeScript, no emit
pnpm test       # Vitest unit tests
pnpm zip        # package the extension
```

## Testing

- `pnpm test` runs the unit suite (media extraction and categorization, product extraction, address parsing, checkout merging, Early Bird ranking and SKU selection, order parsing, eBay description/variation generation, bundle helpers, download filenames, config, job broker and more).
- `TESTING.md` contains a feature-by-feature manual test guide.
- Browser smoke tests were run in Chrome via the DevTools Protocol on fixture pages for the popup, settings, onboarding, product panel, checkout address fill, bundle bypass and order helper.

## Project structure

```text
entrypoints/            WXT entrypoints: background, popup, options, onboarding, content scripts
background/             service worker: media downloads, image fetch/search, eBay job broker, Early Bird
content/
  aliexpress/           product panel, media bridge, checkout widgets, orders, bundle, search helper
  ebay/                 listing assistant, research inspector, order helper
  google/               Google Sheets HUD
  shared/               page bridges
lib/                    pure, testable logic (URLs, media, address parser, checkout, eBay builders, UI kit, config)
public/icon/            R1 Linker logo
tests/                  DOM-level tests
```

## Privacy

- No analytics, telemetry or developer server.
- Product data, pasted addresses and listing drafts stay in your browser.
- Clipboard writes happen only from a click.
- The checkout filler never saves or submits an address; the eBay lister never publishes a listing.
- Your AliExpress, eBay and Google accounts remain yours.

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| Nothing appears | Is the module enabled? Reload the extension in `chrome://extensions`, then refresh the tab. |
| Media counts look wrong | Reload the extension (the page may be running an older build), refresh the product page and press **Rescan** by reopening the panel. |
| eBay draft does nothing | Make sure the reference URL is a real `/itm/` listing and you are signed in to eBay. Check the R1 HUD message. |
| Address button disabled | The pasted address must include name, street, city and postcode. Check the preview and error line. |
| Early Bird finds nothing | Enable the module, open checkout and press **Scan more**. A dynamic search shell yields no results. |
| Downloads fail | Check `chrome://downloads`; some CDN URLs expire and need a page refresh. |

## License

R1 Linker is **source-available** under the [PolyForm Noncommercial License 1.0.0](./LICENSE).

- **Free for noncommercial use**: personal projects, study, research, hobby use, and noncommercial organizations.
- **No selling or commercial use**: you may not sell the extension, bundle it into a paid product, or use it commercially without a separate license from the licensor.

This is not an OSI open-source license. Commercial licensing requires a separate agreement with Rehan Mazhar.

## Credits

Made by **Rehan Mazhar**.

AliExpress and eBay are trademarks of their respective owners. R1 Linker is an independent tool and is not affiliated with either company.
