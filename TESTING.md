# Testing R1 Linker

This guide walks through every feature with a concrete action and the result you should see. It also lists the automated checks that are already in the repository.

## 1. Load the build

```bash
cd r1-linker
pnpm install
pnpm build
```

1. Open `chrome://extensions`.
2. Turn on **Developer mode**.
3. Press **Load unpacked** and choose `r1-linker/.output/chrome-mv3`.
4. Pin R1 Linker to the toolbar.

After any rebuild, press the reload arrow on the R1 card in `chrome://extensions`, then refresh the tab you are testing. Content scripts do not hot-reload.

## 2. Automated checks

```bash
pnpm compile   # TypeScript
pnpm test      # 121 unit tests
```

The unit suite covers the pure logic: URL parsing, media extraction and canonicalization, product extraction, the address parser, checkout merging, Early Bird ranking and SKU choice, order parsing, eBay description/variation generation, bundle helpers, image upgrades, download filenames, config and the eBay job broker.

## 3. UI sanity check (popup, settings, onboarding)

1. Click the R1 toolbar icon.
   - **Pass:** seven module rows (Media downloader, Checkout autofill, Order helper, Sourcing research, Bundle bypass, eBay draft lister, Free-shipping finder), one Automation row (Bundle Deal auto-open), and no Affiliate/API card.
   - Icons are small (13 px), aligned with their labels.
2. Open **Settings** (from the popup or the extension details page).
   - **Pass:** module cards with 15 px icons, one Automation toggle, no AliExpress API/App key/secret section.
   - Every icon is inside its rounded square; nothing overflows.
3. Open **Quick start** (`onboarding.html`).
   - **Pass:** no API/credential wording, no Shortcut section; “Choose your tools” opens Settings.
4. Toggle a module off in the popup, reload an AliExpress tab, and confirm that feature no longer appears. Toggle it back on.

## 4. Feature tests

### Media downloader

1. Open any AliExpress product page: `https://www.aliexpress.com/item/<id>.html`.
2. Press the R1 floating button (bottom-right), keep the **Media** tab.
3. Check the counts: All / Main / Variant / Description / Video.
4. Select a few thumbnails (or **Select all**) and press **Download N**.
5. Open `chrome://downloads`.

**Pass:** files land under `Downloads/R1 Linker/<item>_<title>/` as `Main_01.jpg`, `Variant_02_Red.jpg`, `Desc_03.jpg`, and the toast reports the started count. Video items that are HLS playlists are stitched in the page and saved as MP4.

**If it fails:** the page may lazy-load its gallery. Scroll the product images once, reopen the panel, and try again. Check the AliExpress tab console for errors.

### eBay draft lister

Preparation: be signed in to eBay and have a reference listing URL (`https://www.ebay.com/itm/...`) that has a category and item specifics.

1. Open the AliExpress product page → R1 → **eBay**.
2. Paste the reference URL, set markup (`%` or fixed), quantity and single/variation mode.
3. Press **Start eBay draft**.
4. A new eBay tab opens on the reference listing and R1 clicks **Sell similar**.

**Pass:**
- The R1 HUD (bottom-right on the eBay tab) shows the stage and status.
- On the listing form, photos, title, price, quantity and the description are filled.
- For variations, the MSKU grid rows show SKU/price/qty.
- R1 never presses **List it**. The HUD ends at the review stage.

**If it fails:** eBay changes its DOM often. Read the HUD error (for example “Sell similar was not found”). Make sure the reference URL is a real item listing, not a search page. Check the eBay tab console and the extension’s service worker console.

### Checkout address autofill

Use this US example:

```
John Doe
123 Main St
Los Angeles, CA 90001
United States
```

UK example:

```
Jane Smith
10 Downing Street
London
SW1A 2AA
United Kingdom
```

AU example:

```
Alex Chen
25 Harbour Street
Sydney NSW 2000
Australia
```

1. Go to an AliExpress checkout (`/p/trade/confirm.html`).
2. In the address box on the left, paste the address.
3. Check the preview table (name, street, city, state, postcode) and the confidence badge.
4. Press **Fill address form**. If the address editor is closed, R1 clicks Change/Edit or Add address itself.

**Pass:**
- First/last name, street, apartment, city, state/county and ZIP/postcode are filled.
- **Country is unchanged** and **phone is untouched**.
- R1 stops and says to review, then press Save. It never saves or orders.

**Negative test:** paste a UK address while the checkout address country is the United States. R1 must refuse with a country-mismatch message and fill nothing.

### Free-shipping finder (Early Bird)

1. Enable **Free-shipping finder** in the popup.
2. Open checkout. A second R1 HUD appears at the bottom-right.
3. It shows either “Shipping is already free” or the remaining amount.
4. Press **Find filler items**.
5. Browse the ranked suggestions; press **Add** once (it turns into **Confirm**) and confirm.

**Pass:** a list of low-cost Choice items with image, title and price appears. Confirming merges the item and its SKU into the checkout URL and reloads checkout with both items. Nothing is ordered.

**If it fails:** AliExpress may serve a client-rendered search page (the HUD reports it). Try **Scan more** or wait a few minutes. You can also enable the module and try a different product page.

### Order helper + Google Sheets HUD

1. Open an AliExpress order list or order detail page.
2. Find the R1 pill next to an order ID.
3. Click once → **✓ ID copied** (button becomes “Copy cost”). Click again → cost copied.
4. Open a Google Sheet (`https://docs.google.com/spreadsheets/d/...`).

**Pass:** a HUD at the bottom-right shows the latest order ID and cost with Copy ID / Copy cost / Clear. The HUD never writes to the sheet. Paste into column E (ID) and column I (cost); columns F, G, H are untouched.

### Sourcing research (eBay Research → AliExpress image search)

1. Open eBay Seller Hub → Research (`https://www.ebay.com/sh/research`).
2. On a result row, press **📷 Ali**.
3. AliExpress opens in a new tab.

**Pass:** the R1 sourcing inspector HUD appears on Research; AliExpress opens with the R1 visual-search banner, the product photo is handed to the camera, and the search results follow. If the camera does not open automatically, paste the photo with Ctrl+V in the search box.

### Bundle / Dollar Express bypass

1. Open a Bundle Deals or Dollar Express page, or a search result card that links to one.
2. On a landing page, R1 shows a banner with **Open product page** and **Copy link**.
3. On storefront cards, a small **⚡ Direct** pill appears on deal cards.
4. Turn on **Bundle Deal auto-open** in the popup and reopen a deal landing page.

**Pass:** the banner opens the real `/item/<id>.html` page, the pill opens it in a new tab, and with auto-open enabled the landing page is replaced once (no redirect loop).

### Visual-search helper

1. Trigger image search from eBay Research or the right-click menu on an image.
2. AliExpress opens.

**Pass:** an R1 banner appears, the camera receives the image, and you can confirm the search. The banner’s fallback text tells you to press Ctrl+V if the camera did not open.

## 5. Negative and safety tests

- **eBay lister ownership:** open an eBay tab that is not part of a job. No HUD appears. Start a job, wait 30+ minutes, then reload: the expired job is cancelled and not reused.
- **No publish:** in every eBay flow, verify R1 never clicks “List it”, “Publish” or a payment button.
- **Address PII:** after filling an address, open DevTools → Application → Storage. No pasted address should appear in `chrome.storage.local`.
- **Country guard:** with a US checkout address, a UK paste must be refused.
- **Sheets:** the HUD must never modify a cell. Type in a sheet cell while the HUD is visible; nothing changes on its own.
- **No affiliate surface:** the popup, settings and product panel contain no Affiliate/API/credential/Link-tab UI.

## 6. Advanced: the browser smoke tests used during development

The build was also loaded in headless Chrome through the DevTools Protocol and exercised on local fixture pages. To reproduce the approach:

```bash
# 1. Start Chrome with CDP and extension debugging enabled
google-chrome-stable --headless=new --no-sandbox --disable-gpu \
  --remote-debugging-port=9333 \
  --user-data-dir=/tmp/r1-browser-test \
  --enable-unsafe-extension-debugging about:blank

# 2. In another terminal, load .output/chrome-mv3 with
#    Extensions.loadUnpacked over CDP, then open chrome-extension://<id>/popup.html
#    or navigate a tab to an AliExpress URL and serve a fixture with Fetch.fulfillRequest.
```

This is the same mechanism used to verify:
- popup/options/onboarding rendering with no runtime exceptions,
- the PDP panel and MAIN-world media bridge on a fixture product page,
- checkout address filling on a fixture checkout (US fields filled; phone and country unchanged),
- the bundle banner/pill and order copy pill.

Fixture tests cannot replace a logged-in run. For the eBay lister, research page, checkout, and order pages you need your own signed-in browser.

## 7. Troubleshooting

| Symptom | Check |
| --- | --- |
| Nothing appears | Is the module enabled? Did you reload the tab after reloading the extension? |
| Wrong region | Use the matching AliExpress domain (`com`, `us`, `ru`); the extension supports all three. |
| eBay lister does nothing | Reference URL must be an `/itm/` listing; check the HUD error and the service worker console. |
| Address button disabled | The address must parse (name, street, city, postcode). Check the preview and the error line. |
| Early Bird finds nothing | Enable the module, open checkout, press Scan more. A dynamic shell page yields no results. |
| Downloads fail | Check `chrome://downloads`; some CDN URLs expire and need a page refresh. |
| Icons look wrong | Hard-refresh the popup/settings page after reloading the extension. |
