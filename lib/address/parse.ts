export type AddressCountry = 'US' | 'UK' | 'AU';

interface ParsedAddressBase {
  country: AddressCountry;
  fullName: string;
  firstName: string;
  lastName: string;
  street1: string;
  street2?: string;
  confidence: number;
  notes: string[];
  raw: string;
}

export interface UsAddress extends ParsedAddressBase {
  country: 'US';
  city: string;
  state: string;
  zip: string;
}

export interface UkAddress extends ParsedAddressBase {
  country: 'UK';
  city: string;
  county?: string;
  postcode: string;
}

export interface AuAddress extends ParsedAddressBase {
  country: 'AU';
  suburb: string;
  state: string;
  postcode: string;
}

export type ParsedAddress = UsAddress | UkAddress | AuAddress;

export type ParseOutcome =
  | { ok: true; address: ParsedAddress }
  | { ok: false; error: string; detected?: AddressCountry };

const US_STATES = new Set(
  'AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY'.split(
    ' ',
  ),
);

const AU_STATES: Record<string, string> = {
  'new south wales': 'NSW',
  victoria: 'VIC',
  queensland: 'QLD',
  'western australia': 'WA',
  'south australia': 'SA',
  tasmania: 'TAS',
  'australian capital territory': 'ACT',
  'northern territory': 'NT',
  nsw: 'NSW',
  vic: 'VIC',
  qld: 'QLD',
  wa: 'WA',
  sa: 'SA',
  tas: 'TAS',
  act: 'ACT',
  nt: 'NT',
};

const COUNTRY_LINE = /^(?:united states(?: of america)?|u\.?s\.?a?\.?|us|united kingdom|u\.?k\.?|great britain|england|scotland|wales|northern ireland|australia|au)$/i;
const UK_POSTCODE = /\b([A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2})\b/i;
const US_STATE_ZIP = /\b([A-Z]{2})\s+(\d{5}(?:-\d{4})?)\b/;
const AU_STATE_POSTCODE = /\b([A-Z]{2,3})\s+(\d{4})\b/;

const STREET_WORDS =
  /\b(street|st|road|rd|avenue|ave|lane|ln|drive|dr|boulevard|blvd|court|ct|place|pl|way|terrace|tce|close|gardens|grove|crescent|cres|highway|hwy|parkway|pkwy|circle|cir|square|sq|trail|trl|unit|apt|apartment|suite|flat|house|building|bldg|floor|rm|room)\b/i;

const APT_RE =
  /\s+((?:apt|apartment|unit|suite|ste|bldg|building|floor|fl|rm|room|#)\s*\.?\s*[\w-]+(?:\s*[\w-]+)?)/i;

function cleanLines(raw: string): string[] {
  return raw
    .replace(/\r\n?/g, '\n')
    .replace(/\u00a0/g, ' ')
    .replace(/[\u200b-\u200d\ufeff]/g, '')
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean);
}

function stripNoise(line: string): string {
  return line
    .replace(/\bebay[a-z0-9]{4,}\b/gi, ' ')
    .replace(/\b(?:phone|tel|telephone|mobile|cell)\b\s*[:#-]?\s*[\d+().\s-]{6,}/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isPhoneLine(line: string): boolean {
  if (/\b(?:phone|tel|telephone|mobile|cell)\b/i.test(line)) return true;
  const digits = line.replace(/\D/g, '').length;
  return digits >= 7 && digits >= line.replace(/\s/g, '').length * 0.45 && !/[a-z]{2,}/i.test(line);
}

function isCountryLine(line: string): boolean {
  return COUNTRY_LINE.test(line.trim());
}

function isAddressLike(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed) return false;
  if (/^\d/.test(trimmed)) return true;
  if (APT_RE.test(trimmed)) return true;
  return STREET_WORDS.test(trimmed);
}

function splitName(line: string): { fullName: string; firstName: string; lastName: string } {
  const fullName = line.replace(/\s+/g, ' ').trim();
  const parts = fullName.split(' ').filter(Boolean);
  if (parts.length === 0) return { fullName: '', firstName: '', lastName: '' };
  if (parts.length === 1) return { fullName, firstName: parts[0] ?? '', lastName: '' };
  return {
    fullName,
    firstName: parts[0] ?? '',
    lastName: parts.slice(1).join(' '),
  };
}

function splitStreet(lines: string[]): { street1: string; street2?: string; rest: string[] } {
  const usable = [...lines];
  if (usable.length >= 2 && /^\d+[A-Za-z]?$/.test(usable[0] ?? '') && !/^\d+[A-Za-z]?$/.test(usable[1] ?? '')) {
    usable[0] = `${usable[0]} ${usable[1]}`;
    usable.splice(1, 1);
  }

  let street1 = usable.shift() ?? '';
  let street2 = usable.join(', ');

  const apt = street1.match(APT_RE);
  if (apt?.[1]) {
    street1 = street1.slice(0, apt.index).trim();
    street2 = street2 ? `${apt[1]}, ${street2}` : apt[1];
  }

  return {
    street1,
    street2: street2 || undefined,
    rest: usable,
  };
}

function findCountry(lines: string[]): { country?: AddressCountry; withoutCountry: string[] } {
  let country: AddressCountry | undefined;
  const withoutCountry = lines.filter((line) => {
    if (!country && isCountryLine(line)) {
      if (/australia|^au$/i.test(line)) country = 'AU';
      else if (/kingdom|britain|england|scotland|wales|ireland|^u\.?k\.?$|^uk$/i.test(line)) country = 'UK';
      else country = 'US';
      return false;
    }
    return true;
  });
  return { country, withoutCountry };
}

function detectCountry(lines: string[]): AddressCountry | undefined {
  const joined = lines.join('\n');
  if (UK_POSTCODE.test(joined.toUpperCase())) return 'UK';
  if (AU_STATE_POSTCODE.test(joined.toUpperCase())) {
    for (const line of lines) {
      const m = line.toUpperCase().match(/\b([A-Z]{2,3})\s+(\d{4})\b/);
      if (m?.[1] && AU_STATES[m[1].toLowerCase()]) return 'AU';
    }
  }
  for (const line of lines) {
    const upper = line.toUpperCase();
    const m = upper.match(US_STATE_ZIP);
    if (m?.[1] && US_STATES.has(m[1])) return 'US';
  }
  for (const line of lines) {
    const upper = line.toUpperCase();
    const m = upper.match(/\b([A-Z]{2})\s+(\d{5}(?:-\d{4})?)\b/);
    if (m?.[1] && US_STATES.has(m[1])) return 'US';
  }
  return undefined;
}

function parseUs(lines: string[]): ParseOutcome {
  const notes: string[] = [];
  let stateZipIndex = -1;
  let state = '';
  let zip = '';
  let city = '';

  for (let i = lines.length - 1; i >= 0; i -= 1) {
    const upper = (lines[i] ?? '').toUpperCase();
    const match = upper.match(US_STATE_ZIP);
    if (!match?.[1] || !US_STATES.has(match[1])) continue;
    stateZipIndex = i;
    state = match[1];
    zip = match[2] ?? '';
    const before = (lines[i] ?? '').slice(0, match.index).replace(/[,\s]+$/, '').trim();
    if (before) city = before;
    break;
  }

  if (!state || !zip) {
    return { ok: false, error: 'Could not find a valid US state and ZIP code.' };
  }

  if (!city && stateZipIndex > 0) {
    const previous = lines[stateZipIndex - 1] ?? '';
    if (previous && !isAddressLike(previous) && !/^\d/.test(previous)) {
      city = previous.replace(/,$/, '').trim();
      notes.push('City was taken from the line above the state.');
    }
  }

  const nameIndex = 0;
  const nameLine = lines[nameIndex] ?? '';
  const name = splitName(nameLine);
  const addressLines: string[] = [];
  for (let i = 1; i < lines.length; i += 1) {
    if (i === stateZipIndex) continue;
    if (city && lines[i] === city) continue;
    addressLines.push(lines[i] ?? '');
  }

  const street = splitStreet(addressLines);
  if (!city) notes.push('City was not detected.');
  if (!street.street1) notes.push('Street address was not detected.');

  return {
    ok: true,
    address: {
      country: 'US',
      ...name,
      street1: street.street1,
      street2: street.street2,
      city,
      state,
      zip,
      confidence: [name.fullName, street.street1, city, state, zip].filter(Boolean).length / 5,
      notes,
      raw: lines.join('\n'),
    },
  };
}

function parseUk(lines: string[]): ParseOutcome {
  const notes: string[] = [];
  let postcodeIndex = -1;
  let postcode = '';

  for (let i = lines.length - 1; i >= 0; i -= 1) {
    const match = (lines[i] ?? '').toUpperCase().match(UK_POSTCODE);
    if (!match?.[1]) continue;
    postcodeIndex = i;
    postcode = match[1].toUpperCase().replace(/\s+/, ' ');
    break;
  }

  if (!postcode) return { ok: false, error: 'Could not find a valid UK postcode.' };

  const postcodeLine = lines[postcodeIndex] ?? '';
  const beforePostcode = postcodeLine
    .slice(0, postcodeLine.toUpperCase().indexOf(postcode.replace(/\s+/, ' ')))
    .replace(/[,\s]+$/, '')
    .trim();

  const cityCandidates: string[] = [];
  if (beforePostcode) cityCandidates.push(beforePostcode);

  for (let i = postcodeIndex - 1; i >= 1 && cityCandidates.length < 2; i -= 1) {
    const candidate = (lines[i] ?? '').replace(/,$/, '').trim();
    if (!candidate) continue;
    if (isAddressLike(candidate)) break;
    if (/^\d/.test(candidate)) break;
    cityCandidates.unshift(candidate);
  }

  let city = '';
  let county: string | undefined;
  if (cityCandidates.length >= 2) {
    city = cityCandidates[0] ?? '';
    county = cityCandidates.slice(1).join(', ');
    if (city.includes(',')) {
      const parts = city.split(',');
      city = parts.shift()?.trim() ?? city;
      county = [parts.join(',').trim(), county].filter(Boolean).join(', ');
    }
  } else if (cityCandidates.length === 1) {
    const candidate = cityCandidates[0] ?? '';
    if (candidate.includes(',')) {
      const parts = candidate.split(',');
      city = parts.shift()?.trim() ?? candidate;
      county = parts.join(',').trim() || undefined;
    } else {
      city = candidate;
    }
  }

  const cityLineIndexes = new Set<number>();
  if (beforePostcode) cityLineIndexes.add(postcodeIndex);
  for (let i = postcodeIndex - 1; i >= 1 && cityLineIndexes.size < 3; i -= 1) {
    const candidate = (lines[i] ?? '').replace(/,$/, '').trim();
    if (!candidate || isAddressLike(candidate) || /^\d/.test(candidate)) break;
    if (cityCandidates.includes(candidate)) cityLineIndexes.add(i);
  }

  const name = splitName(lines[0] ?? '');
  const addressLines: string[] = [];
  for (let i = 1; i < lines.length; i += 1) {
    if (i === postcodeIndex) continue;
    if (cityLineIndexes.has(i)) continue;
    addressLines.push(lines[i] ?? '');
  }

  const street = splitStreet(addressLines);
  if (!city) notes.push('City was not detected.');
  if (!street.street1) notes.push('Street address was not detected.');

  return {
    ok: true,
    address: {
      country: 'UK',
      ...name,
      street1: street.street1,
      street2: street.street2,
      city,
      county,
      postcode,
      confidence: [name.fullName, street.street1, city, postcode].filter(Boolean).length / 4,
      notes,
      raw: lines.join('\n'),
    },
  };
}

function parseAu(lines: string[]): ParseOutcome {
  const notes: string[] = [];
  let stateIndex = -1;
  let state = '';
  let postcode = '';
  let suburb = '';

  for (let i = lines.length - 1; i >= 0; i -= 1) {
    const upper = (lines[i] ?? '').toUpperCase();
    let match = upper.match(AU_STATE_POSTCODE);
    if (!match) {
      const full = upper.match(/\b([A-Z ]+?)\s+(\d{4})\b/);
      if (full?.[1] && AU_STATES[full[1].trim().toLowerCase()]) {
        const mapped = AU_STATES[full[1].trim().toLowerCase()];
        if (mapped) {
          match = [full[0], mapped, full[2] ?? ''] as unknown as RegExpMatchArray;
        }
      }
    }
    if (!match?.[1] || !match[2]) continue;
    const candidateState = AU_STATES[match[1].toLowerCase()] ?? (AU_STATES[match[1].toLowerCase()] ? match[1] : '');
    if (!candidateState) continue;
    stateIndex = i;
    state = candidateState;
    postcode = match[2];
    const before = (lines[i] ?? '').slice(0, match.index).replace(/[,\s]+$/, '').trim();
    if (before) suburb = before;
    break;
  }

  if (!state || !postcode) {
    return { ok: false, error: 'Could not find a valid Australian state and postcode.' };
  }

  if (!suburb && stateIndex > 0) {
    const previous = lines[stateIndex - 1] ?? '';
    if (previous && !isAddressLike(previous) && !/^\d/.test(previous)) {
      suburb = previous.replace(/,$/, '').trim();
      notes.push('Suburb was taken from the line above the state.');
    }
  }

  const name = splitName(lines[0] ?? '');
  const addressLines: string[] = [];
  for (let i = 1; i < lines.length; i += 1) {
    if (i === stateIndex) continue;
    if (suburb && lines[i] === suburb) continue;
    addressLines.push(lines[i] ?? '');
  }

  const street = splitStreet(addressLines);
  if (!suburb) notes.push('Suburb was not detected.');
  if (!street.street1) notes.push('Street address was not detected.');

  return {
    ok: true,
    address: {
      country: 'AU',
      ...name,
      street1: street.street1,
      street2: street.street2,
      suburb,
      state,
      postcode,
      confidence: [name.fullName, street.street1, suburb, state, postcode].filter(Boolean).length / 5,
      notes,
      raw: lines.join('\n'),
    },
  };
}

/**
 * Parse a pasted US / UK / AU shipping address into structured fields.
 * Pure function: no DOM, no storage, no logging of personal data.
 */
export function parseAddress(raw: string): ParseOutcome {
  if (!raw || !raw.trim()) return { ok: false, error: 'Paste an address first.' };

  const initial = cleanLines(raw);
  const { country: declared, withoutCountry } = findCountry(initial);
  const lines = withoutCountry
    .map(stripNoise)
    .filter((line) => line && !isPhoneLine(line));

  if (lines.length < 3) {
    return { ok: false, error: 'The address needs a name, street, city and postcode.' };
  }

  const detected = detectCountry(lines);
  const country = declared ?? detected;
  if (!country) {
    return {
      ok: false,
      error: 'Could not detect the country. Use a US, UK or Australian address, or include the country name.',
    };
  }

  const result =
    country === 'US' ? parseUs(lines) : country === 'UK' ? parseUk(lines) : parseAu(lines);

  if (!result.ok) return { ...result, detected: country };
  return result;
}
