// Turns the phone number HubSpot passes to the calling panel into a tel: link Linkus can dial.

const COUNTRY_PREFIX = { BE: '32', NL: '31', FR: '33', DE: '49', LU: '352', GB: '44' };
const MIN_DIGITS = 6;

export function toTelUri(rawNumber, countryCode = 'BE') {
  const raw = String(rawNumber ?? '').trim();
  if (!raw) return { ok: false, reason: 'empty' };

  let number = raw
    .replace(/\s*(ext\.?|x|#)\s*\d+$/i, '') // extension: dial the main number
    .replace(/\(0\)/g, '');

  const plus = number.trimStart().startsWith('+');
  let digits = number.replace(/\D/g, '');

  if (!plus) {
    if (digits.startsWith('00')) {
      digits = digits.slice(2);
    } else if (digits.startsWith('0')) {
      const prefix = COUNTRY_PREFIX[String(countryCode || 'BE').toUpperCase()];
      if (!prefix) return { ok: false, reason: 'invalid' };
      digits = prefix + digits.slice(1);
    } else {
      return { ok: false, reason: 'invalid' };
    }
  }

  if (digits.length < MIN_DIGITS || /[a-z]/i.test(number.replace(/^\s*\+/, ''))) {
    return { ok: false, reason: 'invalid' };
  }

  const e164 = `+${digits}`;
  return { ok: true, e164, uri: `tel:${e164}` };
}
