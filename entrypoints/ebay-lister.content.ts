import { defineContentScript } from 'wxt/utils/define-content-script';
import '../content/ebay/lister';

const MARKETPLACES = ['ebay.com', 'ebay.co.uk', 'ebay.de', 'ebay.fr', 'ebay.it', 'ebay.es', 'ebay.ca', 'ebay.com.au'];

export default defineContentScript({
  matches: [
    ...MARKETPLACES.flatMap((host) => [
      `https://*.${host}/itm/*`,
      `https://*.${host}/sl/list*`,
      `https://*.${host}/lstng*`,
    ]),
    ...MARKETPLACES.map((host) => `https://bulkedit.${host}/msku*`),
  ],
  allFrames: true,
  runAt: 'document_idle',
  main() {
    // content/ebay/lister.ts installs itself for this frame.
  },
});
