import { defineContentScript } from 'wxt/utils/define-content-script';
import { mountSheetsHud } from '../content/google/sheets';

export default defineContentScript({
  matches: ['https://docs.google.com/spreadsheets/*'],
  runAt: 'document_idle',
  main() {
    mountSheetsHud();
  },
});
