import { currencySymbol, formatMoney } from './quantity';

const NBSP = String.fromCharCode(160);

describe('formatMoney', () => {
  it('prints dollars with two decimals and thousands separators', () => {
    expect(formatMoney(0)).toBe('$0.00');
    expect(formatMoney(21)).toBe('$21.00');
    expect(formatMoney(19.5)).toBe('$19.50');
    expect(formatMoney(1234.5)).toBe('$1,234.50');
    expect(formatMoney(1234567.891)).toBe('$1,234,567.89');
  });

  // fu 270: the shop's currency labels the same number; it never converts it.
  it("prints the shop's currency, en-US grouping, the currency's own decimals", () => {
    expect(formatMoney(1234.5, 'USD')).toBe('$1,234.50');
    expect(formatMoney(1234.5, 'CAD')).toBe('CA$1,234.50');
    expect(formatMoney(1234.5, 'GBP')).toBe('£1,234.50');
    expect(formatMoney(1234.5, 'EUR')).toBe('€1,234.50');
    expect(formatMoney(1234.5, 'AUD')).toBe('A$1,234.50');
    expect(formatMoney(1234.5, 'NZD')).toBe('NZ$1,234.50');
    expect(formatMoney(1234.5, 'CHF')).toBe(`CHF${NBSP}1,234.50`);
    expect(formatMoney(1234.5, 'SEK')).toBe(`SEK${NBSP}1,234.50`);
    expect(formatMoney(1234.5, 'JPY')).toBe('¥1,235');
  });

  it('never throws: a malformed code prints dollars', () => {
    expect(formatMoney(2, 'euro')).toBe('$2.00');
    expect(formatMoney(2, '')).toBe('$2.00');
  });
});

describe('currencySymbol', () => {
  it('is the symbol formatMoney prints', () => {
    expect(currencySymbol('USD')).toBe('$');
    expect(currencySymbol('GBP')).toBe('£');
    expect(currencySymbol('CAD')).toBe('CA$');
    expect(currencySymbol('CHF')).toBe('CHF');
    expect(currencySymbol('nope')).toBe('$');
  });
});
