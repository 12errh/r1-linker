import type { CheckoutBridgeState } from '../../lib/checkout';

/**
 * MAIN-world checkout bridge (read-only).
 *
 * Reads the checkout render payload that AliExpress already loaded and posts a
 * compact snapshot to the isolated content script. It never submits an order,
 * changes an address or touches payment state.
 */

const CS_SOURCE = 'R1_CHECKOUT_REQUEST';
const BRIDGE_SOURCE = 'R1_CHECKOUT_STATE';

interface MtopWindow extends Window {
  __R1_CHECKOUT_BRIDGE__?: boolean;
  __INIT_DATA_CALLBACK__?: unknown;
  __INIT_DATA__?: unknown;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function cookieMap(): Record<string, string> {
  const out: Record<string, string> = {};
  try {
    const match = document.cookie.match(/(?:^|;\s*)aep_usuc_f=([^;]+)/);
    if (!match?.[1]) return out;
    for (const pair of match[1].split('&')) {
      const index = pair.indexOf('=');
      if (index > 0) out[pair.slice(0, index)] = decodeURIComponent(pair.slice(index + 1));
    }
  } catch {
    // Cookies may be unavailable; URL params still work.
  }
  return out;
}

function extractState(renderData: unknown): CheckoutBridgeState {
  const root = isRecord(renderData) ? renderData : null;
  const dataSection = root && isRecord(root.data) ? root.data : null;
  const dataMap =
    dataSection && isRecord(dataSection.data)
      ? (dataSection.data as Record<string, unknown>)
      : dataSection ?? {};

  let itemsComponent: Record<string, unknown> | null = null;
  for (const [key, component] of Object.entries(dataMap)) {
    if (!key.startsWith('pc_checkout_group_product_') || !isRecord(component)) continue;
    const fields = isRecord(component.fields) ? component.fields : null;
    if (fields && Array.isArray(fields.intentionOrderList) && fields.intentionOrderList.length > 0) {
      itemsComponent = component;
      break;
    }
  }

  const fields = itemsComponent && isRecord(itemsComponent.fields) ? itemsComponent.fields : null;
  const rawList = fields && Array.isArray(fields.intentionOrderList) ? fields.intentionOrderList : [];
  const currentItems = rawList
    .filter(isRecord)
    .map((item) => {
      const quantity = item.quantity;
      const quantityValue = isRecord(quantity) ? quantity.current : quantity;
      return {
        itemId: String(item.itemId ?? '').trim(),
        skuId: String(item.skuId ?? '').trim(),
        quantity: Math.max(1, Number(quantityValue) || 1),
      };
    })
    .filter((item) => item.itemId && item.skuId);

  let shippingComponent: Record<string, unknown> | null = null;
  for (const [key, component] of Object.entries(dataMap)) {
    if (!key.startsWith('pc_checkout_group_shipping_') || !isRecord(component)) continue;
    const componentFields = isRecord(component.fields) ? component.fields : null;
    if (componentFields && componentFields.selectedFreightService) {
      shippingComponent = component;
      break;
    }
  }
  const shippingFields =
    shippingComponent && isRecord(shippingComponent.fields) ? shippingComponent.fields : null;
  const freight = shippingFields && isRecord(shippingFields.selectedFreightService)
    ? shippingFields.selectedFreightService
    : null;
  const freeFlag = freight ? freight.freeShipping : null;
  const freeShipping = freeFlag === true;
  const shippingStatus = freeFlag === true ? 'free' : freeFlag === false ? 'paid' : 'unknown';

  let addressCountry = '';
  let selectedAddressId = '';
  for (const [key, component] of Object.entries(dataMap)) {
    if (!key.startsWith('checkout_address_') || !isRecord(component)) continue;
    const componentFields = isRecord(component.fields) ? component.fields : null;
    const addresses = componentFields && Array.isArray(componentFields.addresses) ? componentFields.addresses : [];
    const selected =
      addresses.filter(isRecord).find((a) => a.selected === true || a.isSelected === true) ??
      addresses.filter(isRecord)[0];
    if (selected) {
      const code = String(selected.countryCode ?? selected.country ?? '').trim().toUpperCase();
      if (/^[A-Z]{2}$/.test(code)) addressCountry = code === 'UK' ? 'GB' : code;
      const id = String(selected.id ?? selected.addressId ?? '').trim();
      if (/^\d+$/.test(id)) selectedAddressId = id;
    }
    break;
  }

  let priceCurrency = '';
  if (rawList[0] && isRecord(rawList[0])) {
    const prices = isRecord(rawList[0].prices) ? rawList[0].prices : null;
    const children = prices && isRecord(prices.children) ? prices.children : null;
    const retail = children && isRecord(children.retailPrice) ? children.retailPrice : null;
    const amount = retail && isRecord(retail.amount) ? retail.amount : null;
    priceCurrency = String(retail?.currency ?? amount?.currencyCode ?? '').toUpperCase();
  }

  const aep = cookieMap();
  const params = new URLSearchParams(window.location.search);
  const urlCountry = String(params.get('countryCode') ?? '').toUpperCase();
  const resolvedCountry =
    addressCountry ||
    (/^[A-Z]{2}$/.test(urlCountry) && urlCountry !== 'CN' ? urlCountry : '') ||
    (aep.region && aep.region !== 'CN' ? String(aep.region).toUpperCase() : '');
  const country = resolvedCountry === 'UK' ? 'GB' : resolvedCountry;
  const currency =
    priceCurrency ||
    String(params.get('currency') ?? '').toUpperCase() ||
    String(aep.c_tp ?? '').toUpperCase() ||
    (country === 'AU' ? 'AUD' : country === 'GB' ? 'GBP' : 'USD');

  const locale = String(aep.b_locale ?? 'en_US');
  const site = country === 'US' ? String(aep.site ?? 'usa') : 'glo';

  return {
    currentItems,
    freeShipping,
    shippingStatus,
    neededAmount: null,
    currency,
    country,
    locale,
    addressId: String(params.get('addressId') ?? selectedAddressId ?? ''),
    addonTitle: undefined,
    addonItems: [],
  };
}

const bridgeWindow = window as MtopWindow;
if (!bridgeWindow.__R1_CHECKOUT_BRIDGE__) {
  bridgeWindow.__R1_CHECKOUT_BRIDGE__ = true;

  const readState = (): Promise<CheckoutBridgeState> =>
    new Promise((resolve) => {
      const fallback = (): void => resolve(extractState(bridgeWindow.__INIT_DATA__ ?? null));
      const callback = bridgeWindow.__INIT_DATA_CALLBACK__;
      if (typeof callback !== 'function') {
        fallback();
        return;
      }
      let settled = false;
      const timer = window.setTimeout(() => {
        if (!settled) {
          settled = true;
          fallback();
        }
      }, 1200);
      try {
        (callback as (onSuccess: (data: unknown) => void, onError: () => void) => void)(
          (data) => {
            if (settled) return;
            settled = true;
            window.clearTimeout(timer);
            resolve(extractState(data));
          },
          () => {
            if (settled) return;
            settled = true;
            window.clearTimeout(timer);
            fallback();
          },
        );
      } catch {
        if (!settled) {
          settled = true;
          window.clearTimeout(timer);
          fallback();
        }
      }
    });

  const announceReady = (): void => {
    window.postMessage(
      { source: BRIDGE_SOURCE, kind: 'READY' },
      window.location.origin === 'null' ? '*' : window.location.origin,
    );
  };

  window.addEventListener('message', (event) => {
    if (event.source !== window) return;
    const data = event.data as { source?: string; kind?: string } | null;
    if (!data || data.source !== CS_SOURCE || data.kind !== 'SNAPSHOT') return;
    void readState().then((state) => {
      window.postMessage(
        { source: BRIDGE_SOURCE, kind: 'SNAPSHOT', state },
        window.location.origin === 'null' ? '*' : window.location.origin,
      );
    });
  });

  announceReady();
  window.setTimeout(announceReady, 500);
}

export {};
