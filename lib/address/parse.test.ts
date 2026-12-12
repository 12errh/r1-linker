import { describe, expect, it } from 'vitest';
import { parseAddress } from './parse';

describe('parseAddress', () => {
  it('parses a US address with an apartment', () => {
    const outcome = parseAddress(`John Smith
123 Main St Apt 4B
Springfield, IL 62704
United States
Phone: 555-123-4567`);

    expect(outcome.ok).toBe(true);
    if (!outcome.ok) return;
    expect(outcome.address.country).toBe('US');
    expect(outcome.address.firstName).toBe('John');
    expect(outcome.address.lastName).toBe('Smith');
    expect(outcome.address.street1).toBe('123 Main St');
    expect(outcome.address.street2).toBe('Apt 4B');
    if (outcome.address.country === 'US') {
      expect(outcome.address.city).toBe('Springfield');
      expect(outcome.address.state).toBe('IL');
      expect(outcome.address.zip).toBe('62704');
    }
  });

  it('parses a US address with ZIP+4 and no country line', () => {
    const outcome = parseAddress(`Maria Garcia
500 Market Street
Unit 12
San Francisco CA 94105-1234
ebayt2s7jnt`);
    expect(outcome.ok).toBe(true);
    if (!outcome.ok || outcome.address.country !== 'US') return;
    expect(outcome.address.city).toBe('San Francisco');
    expect(outcome.address.state).toBe('CA');
    expect(outcome.address.zip).toBe('94105-1234');
    expect(outcome.address.street1).toBe('500 Market Street');
    expect(outcome.address.street2).toBe('Unit 12');
  });

  it('parses a US address where city is on the line above the state', () => {
    const outcome = parseAddress(`Bob Jones
77 Elm Road
Apt 9
Austin
TX 78701`);
    expect(outcome.ok).toBe(true);
    if (!outcome.ok || outcome.address.country !== 'US') return;
    expect(outcome.address.city).toBe('Austin');
    expect(outcome.address.state).toBe('TX');
  });

  it('parses a UK address with county', () => {
    const outcome = parseAddress(`Jane Doe
10 Downing Street
Flat 2
London, Greater London
SW1A 2AA
United Kingdom`);
    expect(outcome.ok).toBe(true);
    if (!outcome.ok) return;
    expect(outcome.address.country).toBe('UK');
    expect(outcome.address.street1).toBe('10 Downing Street');
    expect(outcome.address.street2).toBe('Flat 2');
    if (outcome.address.country === 'UK') {
      expect(outcome.address.city).toBe('London');
      expect(outcome.address.county).toBe('Greater London');
      expect(outcome.address.postcode).toBe('SW1A 2AA');
    }
  });

  it('parses a UK address with city on the postcode line', () => {
    const outcome = parseAddress(`Sam Taylor
4 Baker Street
Manchester M1 1AE
UK`);
    expect(outcome.ok).toBe(true);
    if (!outcome.ok || outcome.address.country !== 'UK') return;
    expect(outcome.address.city).toBe('Manchester');
    expect(outcome.address.postcode).toBe('M1 1AE');
    expect(outcome.address.street1).toBe('4 Baker Street');
  });

  it('parses a UK address with no spaces in the postcode', () => {
    const outcome = parseAddress(`Alex Winter
22 High Street
Bristol
BS1 4DJ`);
    expect(outcome.ok).toBe(true);
    if (!outcome.ok || outcome.address.country !== 'UK') return;
    expect(outcome.address.city).toBe('Bristol');
    expect(outcome.address.postcode).toBe('BS1 4DJ');
  });

  it('parses an Australian address', () => {
    const outcome = parseAddress(`Jane Citizen
12 Beach Rd
Bondi NSW 2026
Australia`);
    expect(outcome.ok).toBe(true);
    if (!outcome.ok) return;
    expect(outcome.address.country).toBe('AU');
    expect(outcome.address.street1).toBe('12 Beach Rd');
    if (outcome.address.country === 'AU') {
      expect(outcome.address.suburb).toBe('Bondi');
      expect(outcome.address.state).toBe('NSW');
      expect(outcome.address.postcode).toBe('2026');
    }
  });

  it('parses an Australian address with state on the next line', () => {
    const outcome = parseAddress(`Noah King
9 Koala Place
Southbank
VIC 3006
AU`);
    expect(outcome.ok).toBe(true);
    if (!outcome.ok || outcome.address.country !== 'AU') return;
    expect(outcome.address.suburb).toBe('Southbank');
    expect(outcome.address.state).toBe('VIC');
    expect(outcome.address.postcode).toBe('3006');
  });

  it('detects country from the postcode when no country line exists', () => {
    const uk = parseAddress(`Amy Pond
3 Tardis Lane
Cardiff
CF10 1AA`);
    expect(uk.ok).toBe(true);
    if (uk.ok) expect(uk.address.country).toBe('UK');

    const au = parseAddress(`Bluey Heeler
8 Brisbane Rd
Sydney NSW 2000`);
    expect(au.ok).toBe(true);
    if (au.ok) expect(au.address.country).toBe('AU');
  });

  it('rejects an empty paste', () => {
    const outcome = parseAddress('   ');
    expect(outcome.ok).toBe(false);
  });

  it('rejects text with no valid country', () => {
    const outcome = parseAddress(`Some Person
Some Street 1
Some City 99999`);
    expect(outcome.ok).toBe(false);
  });
});
