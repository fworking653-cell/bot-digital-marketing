import { config } from '../config/config.js';

/**
 * Standard Mapping Dictionary for Country Names to 2-letter ISO Short Codes
 */
export const COUNTRY_NAME_TO_CODE = {
  'united states': 'US',
  'united states of america': 'US',
  'usa': 'US',
  'united kingdom': 'UK',
  'great britain': 'UK',
  'uk': 'UK',
  'cambodia': 'KH',
  'vietnam': 'VN',
  'viet nam': 'VN',
  'thailand': 'TH',
  'indonesia': 'ID',
  'philippines': 'PH',
  'malaysia': 'MY',
  'singapore': 'SG',
  'uzbekistan': 'UZ',
  'kazakhstan': 'KZ',
  'kyrgyzstan': 'KG',
  'tajikistan': 'TJ',
  'russia': 'RU',
  'russian federation': 'RU',
  'ukraine': 'UA',
  'belarus': 'BY',
  'india': 'IN',
  'pakistan': 'PK',
  'bangladesh': 'BD',
  'myanmar': 'MM',
  'laos': 'LA',
  'china': 'CN',
  'hong kong': 'HK',
  'taiwan': 'TW',
  'macau': 'MO',
  'japan': 'JP',
  'south korea': 'KR',
  'korea': 'KR',
  'germany': 'DE',
  'france': 'FR',
  'italy': 'IT',
  'spain': 'ES',
  'portugal': 'PT',
  'netherlands': 'NL',
  'poland': 'PL',
  'turkey': 'TR',
  'turkiye': 'TR',
  'sweden': 'SE',
  'norway': 'NO',
  'finland': 'FI',
  'denmark': 'DK',
  'brazil': 'BR',
  'argentina': 'AR',
  'colombia': 'CO',
  'chile': 'CL',
  'peru': 'PE',
  'mexico': 'MX',
  'canada': 'CA',
  'australia': 'AU',
  'new zealand': 'NZ',
  'egypt': 'EG',
  'nigeria': 'NG',
  'south africa': 'ZA',
  'kenya': 'KE',
  'ghana': 'GH',
  'morocco': 'MA',
  'united arab emirates': 'AE',
  'uae': 'AE',
  'saudi arabia': 'SA',
  'israel': 'IL',
};

/**
 * Resolves a clean 2-letter uppercase country short code (e.g. 'United States' -> 'US', 'cambodia' -> 'KH')
 */
export function getCountryShortCode(code, name = '') {
  const cleanCode = String(code || '').trim().toUpperCase();

  // If already 2-letter standard code
  if (cleanCode.length === 2 && /^[A-Z]{2}$/.test(cleanCode)) {
    return cleanCode;
  }

  // Check code/name against dictionary
  const cleanName = String(name || code || '').trim().toLowerCase();
  if (COUNTRY_NAME_TO_CODE[cleanName]) {
    return COUNTRY_NAME_TO_CODE[cleanName];
  }

  // Check partial match
  for (const [key, val] of Object.entries(COUNTRY_NAME_TO_CODE)) {
    if (cleanName.includes(key)) {
      return val;
    }
  }

  // Fallback to uppercase clean code or 2 chars
  return cleanCode.slice(0, 3) || 'US';
}

export const CODE_TO_COUNTRY_NAME = {
  'US': 'United States',
  'UK': 'United Kingdom',
  'GB': 'United Kingdom',
  'KH': 'Cambodia',
  'VN': 'Vietnam',
  'TH': 'Thailand',
  'ID': 'Indonesia',
  'PH': 'Philippines',
  'MY': 'Malaysia',
  'SG': 'Singapore',
  'UZ': 'Uzbekistan',
  'KZ': 'Kazakhstan',
  'KG': 'Kyrgyzstan',
  'TJ': 'Tajikistan',
  'RU': 'Russia',
  'UA': 'Ukraine',
  'BY': 'Belarus',
  'IN': 'India',
  'PK': 'Pakistan',
  'BD': 'Bangladesh',
  'MM': 'Myanmar',
  'LA': 'Laos',
  'CN': 'China',
  'HK': 'Hong Kong',
  'TW': 'Taiwan',
  'MO': 'Macau',
  'JP': 'Japan',
  'KR': 'South Korea',
  'DE': 'Germany',
  'FR': 'France',
  'IT': 'Italy',
  'ES': 'Spain',
  'PT': 'Portugal',
  'NL': 'Netherlands',
  'PL': 'Poland',
  'TR': 'Turkey',
  'SE': 'Sweden',
  'NO': 'Norway',
  'FI': 'Finland',
  'DK': 'Denmark',
  'BR': 'Brazil',
  'AR': 'Argentina',
  'CO': 'Colombia',
  'CL': 'Chile',
  'PE': 'Peru',
  'MX': 'Mexico',
  'CA': 'Canada',
  'AU': 'Australia',
  'NZ': 'New Zealand',
  'EG': 'Egypt',
  'NG': 'Nigeria',
  'ZA': 'South Africa',
  'KE': 'Kenya',
  'GH': 'Ghana',
  'MA': 'Morocco',
  'AE': 'United Arab Emirates',
  'SA': 'Saudi Arabia',
  'IL': 'Israel',
};

/**
 * Resolves full English country name from code and optional name string.
 */
export function getCountryFullName(code, name = '') {
  const shortCode = getCountryShortCode(code, name);
  if (name && name.trim().length > 2 && !/^[A-Z]{2}$/i.test(name.trim())) {
    return name.trim().split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(' ');
  }
  return CODE_TO_COUNTRY_NAME[shortCode] || name || shortCode;
}

/**
 * Converts a 2-letter ISO country code (or country name) into a flag emoji.
 * Fallback to 🌍 if invalid.
 */
export function getCountryFlag(code, name = '') {
  let cleanCode = getCountryShortCode(code, name);
  if (cleanCode === 'UK') cleanCode = 'GB'; // Flag for UK is GB in Unicode

  if (cleanCode.length === 2 && /^[A-Z]{2}$/.test(cleanCode)) {
    const codePoints = [...cleanCode].map((char) => 127397 + char.charCodeAt(0));
    return String.fromCodePoint(...codePoints);
  }
  return '🌍';
}

export const COUNTRY_DIAL_CODES = {
  AF: '93', AL: '355', DZ: '213', AI: '1264', AO: '244', AR: '54', AM: '374',
  AW: '297', AU: '61', AT: '43', AZ: '994', BS: '1242', BH: '973', BD: '880',
  BY: '375', BE: '32', BZ: '501', BM: '1441', BO: '591', BW: '267', BR: '55',
  BG: '359', BT: '975', KH: '855', CA: '1', CV: '238', CL: '56', CN: '86',
  CO: '57', KM: '269', CG: '242', CR: '506', CI: '225', HR: '385', CU: '53',
  CZ: '420', DK: '45', DJ: '253', DM: '1767', DO: '1809', EC: '593', EG: '20',
  SV: '503', EE: '372', ET: '251', FJ: '679', FI: '358', FR: '33', GA: '241',
  GE: '995', DE: '49', GH: '233', GL: '299', GP: '590', GR: '30', GD: '1473',
  GT: '502', GY: '592', HT: '509', HN: '504', HK: '852', HU: '36', IN: '91',
  ID: '62', IR: '98', IQ: '964', IE: '353', IL: '972', IT: '39', JP: '81',
  JO: '962', KZ: '7', KE: '254', KI: '686', KW: '965', KY: '1345', KG: '996',
  LA: '856', LV: '371', LB: '961', LS: '266', LY: '218', LT: '370', LU: '352',
  MO: '853', MG: '261', MW: '265', MY: '60', MV: '960', MT: '356', MR: '222',
  MU: '230', MX: '52', MD: '373', MN: '976', MA: '212', MM: '95', NP: '977',
  NL: '31', NZ: '64', NI: '505', NG: '234', NO: '47', OM: '968', PK: '92',
  PW: '680', PS: '970', PA: '507', PY: '595', PG: '675', PE: '51', PH: '63',
  PL: '48', PT: '351', PR: '1787', QA: '974', RO: '40', RU: '7', LC: '1758',
  VC: '1784', ST: '239', SA: '966', SN: '221', RS: '381', SC: '248', SL: '232',
  SG: '65', SK: '421', SI: '386', SB: '677', SO: '252', ZA: '27', KR: '82',
  ES: '34', LK: '94', SR: '597', SD: '249', SZ: '268', SE: '46', CH: '41',
  SY: '963', TW: '886', TJ: '992', TZ: '255', TD: '235', TH: '66', TO: '676',
  TT: '1868', TN: '216', TR: '90', TM: '993', UG: '256', UA: '380', AE: '971',
  GB: '44', UK: '44', US: '1', UZ: '998', VE: '58', VN: '84', WS: '685',
  YE: '967', ZM: '260',
};

/**
 * Resolves the international phone dial code (without '+') for a country ISO code.
 */
export function getCountryDialCode(code, name = '') {
  const shortCode = getCountryShortCode(code, name);
  return COUNTRY_DIAL_CODES[shortCode] || '';
}

/**
 * Converts a flag emoji (e.g. 🇰🇭) into its 2-letter ISO code (e.g. 'KH').
 * Returns empty string if no flag emoji is present.
 */
export function flagEmojiToIso(text) {
  const str = String(text || '');
  const codePoints = [...str].map((ch) => ch.codePointAt(0));
  for (let i = 0; i < codePoints.length - 1; i++) {
    const a = codePoints[i];
    const b = codePoints[i + 1];
    if (a >= 0x1F1E6 && a <= 0x1F1FF && b >= 0x1F1E6 && b <= 0x1F1FF) {
      return (
        String.fromCharCode(65 + (a - 0x1F1E6)) +
        String.fromCharCode(65 + (b - 0x1F1E6))
      );
    }
  }
  return '';
}

/**
 * Matches a country entry against a user search query:
 * supports dial code (+855 / 855), country name (cambodia), ISO code (KH), or flag emoji (🇰🇭).
 */
export function matchesCountryQuery(code, country, rawQuery) {
  const query = String(rawQuery || '').trim();
  if (!query) return false;

  const shortCode = getCountryShortCode(code, country?.name);
  const normalizedShort = shortCode === 'UK' ? 'GB' : shortCode;
  const stripAccents = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const fullName = stripAccents(getCountryFullName(code, country?.name));
  const rawName = stripAccents(country?.name || '');
  const dialCode = getCountryDialCode(code, country?.name);

  // 1. Flag emoji match (e.g. 🇰🇭 -> KH)
  const isoFromFlag = flagEmojiToIso(query);
  if (isoFromFlag) {
    const targetIso = isoFromFlag === 'UK' ? 'GB' : isoFromFlag;
    if (normalizedShort === targetIso) return true;
  }

  const qLower = stripAccents(query);
  const qCleanCode = qLower.replace(/[^a-z]/g, '').toUpperCase();
  const qDigits = query.replace(/[^0-9]/g, '');

  // 2. Dial code match (e.g. +855, 855, +1)
  if (qDigits && query.replace(/[+\s\-()0-9]/g, '').length === 0) {
    if (dialCode && (dialCode === qDigits || dialCode.startsWith(qDigits))) {
      return true;
    }
  }

  // 3. Exact ISO code match (e.g. KH, US, GB/UK)
  if (qCleanCode.length === 2 && (qCleanCode === shortCode || qCleanCode === normalizedShort || (qCleanCode === 'UK' && normalizedShort === 'GB'))) {
    return true;
  }

  // 4. Country name match (supports full or partial name, e.g. "cambodia", "camb", "united")
  if (qLower.length >= 3 && (fullName.includes(qLower) || rawName.includes(qLower))) {
    return true;
  }

  // 5. Combined query (e.g. "+855 cambodia 🇰🇭")
  const tokens = qLower.split(/\s+/).filter(Boolean);
  if (tokens.length > 1) {
    return tokens.some((tok) => matchesCountryQuery(code, country, tok));
  }

  return false;
}

/**
 * Resolves a single 2-letter ISO code from a user query (flag emoji, dial code, ISO code, or country name).
 * Returns '' if no clear single match is found.
 */
export function resolveIsoFromQuery(rawQuery) {
  const query = String(rawQuery || '').trim();
  if (!query) return '';

  // 1. Flag emoji (e.g. 🇰🇭 -> KH)
  const isoFromFlag = flagEmojiToIso(query);
  if (isoFromFlag) return isoFromFlag === 'UK' ? 'GB' : isoFromFlag;

  const qLower = query.toLowerCase();
  const qCleanCode = qLower.replace(/[^a-z]/g, '').toUpperCase();
  const qDigits = query.replace(/[^0-9]/g, '');

  // 2. Exact dial code (e.g. +855 -> KH)
  if (qDigits && query.replace(/[+\s\-()0-9]/g, '').length === 0) {
    const exactDialMatches = Object.entries(COUNTRY_DIAL_CODES)
      .filter(([iso, dial]) => dial === qDigits && iso !== 'UK');
    if (exactDialMatches.length === 1) return exactDialMatches[0][0];
  }

  // 3. Exact ISO code (e.g. KH -> KH)
  if (qCleanCode.length === 2 && COUNTRY_DIAL_CODES[qCleanCode]) {
    return qCleanCode === 'UK' ? 'GB' : qCleanCode;
  }

  // 4. Exact country name match (e.g. cambodia -> KH)
  if (COUNTRY_NAME_TO_CODE[qLower]) {
    const mapped = COUNTRY_NAME_TO_CODE[qLower];
    return mapped === 'UK' ? 'GB' : mapped;
  }

  // 5. Lookup against CODE_TO_COUNTRY_NAME
  const nameMatch = Object.entries(CODE_TO_COUNTRY_NAME)
    .find(([_, name]) => name.toLowerCase() === qLower);
  if (nameMatch) return nameMatch[0] === 'UK' ? 'GB' : nameMatch[0];

  return '';
}

/**
 * Normalizes price values from API or database.
 */
export function normalizePrice(value) {
  if (value === undefined || value === null || value === '') {
    return Number.MAX_SAFE_INTEGER;
  }
  const parsed = Number(String(value).replace(/[^0-9.]/g, ''));
  return Number.isFinite(parsed) ? parsed : Number.MAX_SAFE_INTEGER;
}

/**
 * Formats a number as a clean currency string ($X.XX).
 */
export function formatCurrency(amount) {
  const parsed = Number(amount);
  if (!Number.isFinite(parsed)) return '$0.00';
  return `$${parsed.toFixed(2)}`;
}

/**
 * Calculates the customer price based on supplier base price,
 * store profit margin, and customer max price cap.
 */
export function calculateCustomerPrice(basePrice) {
  const base = normalizePrice(basePrice);
  if (!Number.isFinite(base) || base <= 0 || base === Number.MAX_SAFE_INTEGER) {
    return 0;
  }

  const margin = config.pricing.profitMarginPercent;
  const maxPrice = config.pricing.customerMaxPrice;

  const withMarkup = base * (1 + margin / 100);
  const customerCap = Number.isFinite(maxPrice) && maxPrice > 0 ? maxPrice : Number.MAX_SAFE_INTEGER;
  return Math.min(withMarkup, customerCap);
}

/**
 * Checks if a country's price is permitted by customer access rules.
 */
export function isCustomerAllowed(countryPrice) {
  const maxPrice = config.pricing.customerMaxPrice;
  if (!Number.isFinite(maxPrice) || maxPrice <= 0) {
    return true;
  }
  return normalizePrice(countryPrice) <= maxPrice;
}

/**
 * Calculates customer price specifically for AI Tools & Digital Products
 * based on AI profit margin and AI price cap.
 */
export function calculateAiCustomerPrice(basePrice) {
  const base = normalizePrice(basePrice);
  if (!Number.isFinite(base) || base <= 0 || base === Number.MAX_SAFE_INTEGER) {
    return 0;
  }

  const margin = Number.isFinite(config.pricing.aiProfitMarginPercent)
    ? config.pricing.aiProfitMarginPercent
    : config.pricing.profitMarginPercent;

  const withMarkup = base * (1 + margin / 100);
  return Math.round(withMarkup * 100) / 100;
}

/**
 * Checks if an AI product price is permitted under AI price limit rules.
 */
export function isAiCustomerAllowed(basePrice) {
  const maxPrice = config.pricing.aiCustomerMaxPrice;
  if (!Number.isFinite(maxPrice) || maxPrice <= 0) {
    return true;
  }
  const custPrice = calculateAiCustomerPrice(basePrice);
  return custPrice <= maxPrice;
}

/**
 * Extracts wholesale price per 1,000 units for an SMM product or raw rate.
 */
export function getSmmBasePricePer1000(productOrRate) {
  if (productOrRate && typeof productOrRate === 'object') {
    if (productOrRate.smm?.price_per_1000 != null) {
      return Number(productOrRate.smm.price_per_1000) || 0;
    }
    return (Number(productOrRate.price) || 0) * 1000;
  }
  return Number(productOrRate) || 0;
}

/**
 * Calculates customer price per 1,000 units for Social Media Services (SMM).
 */
export function calculateSmmPricePer1000(productOrRate) {
  const basePer1k = getSmmBasePricePer1000(productOrRate);
  if (!Number.isFinite(basePer1k) || basePer1k <= 0) {
    return 0;
  }

  const margin = Number.isFinite(config.pricing.smmProfitMarginPercent)
    ? config.pricing.smmProfitMarginPercent
    : (Number.isFinite(config.pricing.aiProfitMarginPercent) ? config.pricing.aiProfitMarginPercent : 100);

  const withMarkup = basePer1k * (1 + margin / 100);
  // Keep 3 decimal precision for ultra-cheap rates (< $0.10 per 1K), otherwise 2 decimals
  return withMarkup < 0.1
    ? Math.round(withMarkup * 1000) / 1000
    : Math.round(withMarkup * 100) / 100;
}

/**
 * Formats an SMM per-1,000 price cleanly ($0.025 if tiny, $0.70 otherwise).
 */
export function formatSmmRate(amount) {
  const parsed = Number(amount);
  if (!Number.isFinite(parsed) || parsed <= 0) return '$0.01';
  if (parsed < 0.1 && Math.round(parsed * 1000) % 10 !== 0) {
    return `$${parsed.toFixed(3)}`;
  }
  return `$${parsed.toFixed(2)}`;
}

/**
 * Calculates customer total USD charge for a given SMM quantity (minimum $0.01).
 */
export function calculateSmmOrderTotal(productOrRate, quantity) {
  const custPer1k = calculateSmmPricePer1000(productOrRate);
  const qty = Math.max(1, Number(quantity) || 1);
  const total = (custPer1k / 1000) * qty;
  return Math.max(0.01, Math.round(total * 100) / 100);
}

/**
 * Checks if an SMM service's price per 1,000 is allowed under SMM price cap.
 */
export function isSmmCustomerAllowed(productOrRate) {
  const maxPrice = config.pricing.smmCustomerMaxPrice;
  if (!Number.isFinite(maxPrice) || maxPrice <= 0) {
    return true;
  }
  const custPer1k = calculateSmmPricePer1000(productOrRate);
  return custPer1k <= maxPrice;
}

/**
 * Formats stock availability status for display.
 * Example: "🟢 Available 200"
 */
export function formatStock(count) {
  if (count === undefined || count === null || count === '') {
    return '🟢 Available (Ready to Deliver)';
  }
  const parsed = Number(count);
  if (!Number.isFinite(parsed)) {
    return '🟢 Available (Ready to Deliver)';
  }
  if (parsed <= 0) {
    return '🔴 Out of Stock';
  }
  return `🟢 Available ${parsed}`;
}

/**
 * Formats Telegram monospaced text (useful for copy-on-tap numbers and codes).
 */
export function mono(text) {
  return `<code>${escapeHtml(String(text || ''))}</code>`;
}

/**
 * Escapes HTML characters for safe Telegram HTML parse mode.
 */
export function escapeHtml(text) {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}
