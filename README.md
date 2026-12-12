# R1 Linker

A Chrome extension for AliExpress sourcing, media collection, checkout autofill and eBay draft listing. It is an independent clean-room build: no original AliLinker code, assets, strings or embedded keys are reused.

Made by Rehan Mazhar.

## Modules

Every module is independent and included. There is no account, API key or upgrade gate.

| Module | Where it runs | What it does |
| --- | --- | --- |
| Media downloader | AliExpress product pages | Collects main, variant, description and video media from the page, SSR payloads and network responses, deduplicates resized URLs and downloads the originals into `R1 Linker/<item>_<title>/`. |
| eBay draft lister | eBay item, sell-similar, listing and MSKU frames | Opens a reference listing, clicks “Sell similar”, fills photos, title, price, quantity, description and variation rows, and stops. It never presses “List it”. |
| Checkout address | AliExpress checkout | Parses a pasted US, UK or AU address and fills the address modal with React-safe events. Country, phone and the address search box are never touched, and nothing is saved or submitted. |
| Free-shipping finder (Early Bird) | AliExpress checkout | Reads the current checkout, finds the free-shipping gap, ranks cheap Choice fillers and can merge one into the checkout URL. Nothing is ordered. |
| Order helper | AliExpress order pages, Google Sheets | Adds a two-stage “copy order ID → copy cost” control to order cards and shows the latest order in a floating HUD on Google Sheets. |
| Sourcing research | eBay Research | Upgrades eBay thumbnails to full size and sends a product photo to AliExpress visual search with one click. |
| Bundle bypass | Bundle Deals / Dollar Express / storefronts | Detects wrapper links, adds direct-product actions to cards, modals and landing pages, and can auto-open the real product page. |

## Requirements

- Node 20+ and pnpm
- Chrome or another Chromium browser

No AliExpress API key, affiliate account or R1 account is needed.

## Development

```bash
cd r1-linker
pnpm install
pnpm dev        # WXT dev server
pnpm build      # production build in .output/chrome-mv3
pnpm compile    # TypeScript, no emit
pnpm test       # Vitest unit tests
```

Load `.output/chrome-mv3` from `chrome://extensions` with **Load unpacked**.

## eBay draft flow

1. Open an AliExpress product page and press the R1 button → **eBay**.
2. Paste a reference eBay listing URL, choose markup, quantity and single or variation mode.
3. R1 opens the reference listing and clicks **Sell similar**.
4. R1 fills the form and, for multi-variation listings, the MSKU grid.
5. Review everything on eBay and press **List it** yourself.

The lister only operates in a tab owned by the current job. It refuses expired jobs, jobs from other tabs and non-eBay reference URLs. It never clicks a publish button.

## Checkout autofill safety

- Only the address-modal fields are touched: name, street, apartment, city, state/county and postcode.
- The country selector, phone fields and address autocomplete/search are explicitly excluded.
- If the page country is known and differs from the pasted address, R1 refuses to fill and asks you to switch the country yourself.
- If the country cannot be read, R1 fills the rest and warns you to verify it.
- R1 stops after filling. It does not press Save or place an order.
- Pasted addresses are kept in memory only; they are never written to extension storage or logged.

## Orders and Google Sheets

On an AliExpress order page the R1 control copies the order ID first, then the numeric total. The latest order is mirrored to a HUD on Google Sheets through `chrome.storage.local`.

The HUD never writes to the sheet. Paste into column E (ID) and column I (cost) yourself; columns F, G and H are never touched.

## Privacy

- No analytics, telemetry or developer server.
- Product data, addresses and listing drafts stay in the browser.
- Clipboard writes happen only from a click.
- Your AliExpress and eBay accounts and final actions remain yours.

## Architecture

```
entrypoints/            WXT entrypoints (background, popup, options, onboarding, content scripts)
background/             service worker: media downloads, image fetch/search, eBay job broker, Early Bird
content/
  aliexpress/           PDP panel, media bridge, checkout widgets, orders, bundle, search helper
  ebay/                 lister, research inspector, order helper
  google/               Sheets HUD
  shared/               page bridges
lib/                    pure, testable logic (URL parsing, media, address parser, checkout,
                        eBay description/variations, UI kit, config)
public/icon/            extension icons
```

MAIN-world scripts are read-only bridges: one for product media/HLS on AliExpress item pages, one for checkout state.

## Testing

- 121 Vitest unit tests cover URL parsing, media canonicalization/extraction and DOM filtering, product extraction, address parsing, checkout merging, Early Bird ranking and SKU selection, order parsing, eBay description/variation generation, bundle helpers, image URL upgrades, download filenames, config and the eBay job broker.
- Build output was smoke-tested in headless Chrome through the DevTools Protocol: the popup, options and onboarding pages render without errors; fixture AliExpress pages mount the PDP panel (2 media assets from DOM + MAIN bridge, Media and eBay tabs only), the checkout address widget (US address filled; phone and country untouched), the bundle banner and card pill, and the order copy pill.

Run the checked-in suite with `pnpm test` and `pnpm compile`. A feature-by-feature manual test guide is in [TESTING.md](./TESTING.md).

## Known limitations

- eBay and AliExpress change their DOM regularly. The lister and address filler use defensive, best-effort selectors and report when a field cannot be found rather than guessing.
- eBay photo upload may be blocked by a browser-level file dialog in some eBay variants; the dropzone path is attempted as a fallback.
- The MSKU grid is filled by matching row labels; if eBay changes the grid markup, the HUD reports the rows that need manual review.
- Real-network end-to-end runs against AliExpress/eBay were not performed in this environment; the integration smoke tests use local fixtures served over CDP. Live pages require your logged-in browser session.

## License

Private project. AliExpress and eBay are trademarks of their respective owners. R1 Linker is an independent tool and is not affiliated with either company.
