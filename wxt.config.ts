import { defineConfig } from 'wxt';

export default defineConfig({
  manifest: {
    name: 'R1 Linker',
    description:
      'AliExpress sourcing, media, checkout autofill and eBay listing assistant. Made by Rehan Mazhar.',
    version: '0.1.0',
    permissions: ['storage', 'downloads', 'contextMenus', 'clipboardWrite'],
    host_permissions: [
      'https://*.aliexpress.com/*',
      'https://aliexpress.com/*',
      'https://*.aliexpress.us/*',
      'https://aliexpress.us/*',
      'https://*.aliexpress.ru/*',
      'https://*.alicdn.com/*',
      'https://*.aliexpress-media.com/*',
      'https://*.ebayimg.com/*',
      'https://*.ebay.com/*',
      'https://*.ebay.co.uk/*',
      'https://*.ebay.de/*',
      'https://*.ebay.fr/*',
      'https://*.ebay.it/*',
      'https://*.ebay.es/*',
      'https://*.ebay.ca/*',
      'https://*.ebay.com.au/*',
      'https://docs.google.com/spreadsheets/*',
    ],
    action: {
      default_title: 'R1 Linker',
    },
  },
});
