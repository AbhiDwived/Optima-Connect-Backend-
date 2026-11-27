
export const normalizePhoneE164 = (raw: string, defaultCountryCode = '+91'): string => {
  let p = (raw || '').trim().replace(/[\s-]/g, '');

  if (p.startsWith('+')) return p;
  if (p.startsWith('91') && p.length === 12) return `+${p}`;
  if (p.startsWith('0')) p = p.replace(/^0+/, '');
  return `${defaultCountryCode}${p}`;
};

export const toDigitsOnly = (e164Phone: string): string => e164Phone.replace(/^\+/, '');
