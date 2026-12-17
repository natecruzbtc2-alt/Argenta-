export const REQUEST_CURRENCIES = Object.freeze(['EUR', 'GBP', 'USD']);
export const REQUEST_MAX_MINOR = 100000000;

export function parseRequestAmount(value) {
  if (typeof value !== 'string' && typeof value !== 'number') return null;
  const text = String(value).trim();
  if (!/^\d{1,8}(?:\.\d{1,2})?$/.test(text)) return null;
  const [whole, fraction = ''] = text.split('.');
  const minor = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  return Number.isSafeInteger(minor) && minor > 0 && minor <= REQUEST_MAX_MINOR
    ? minor
    : null;
}
