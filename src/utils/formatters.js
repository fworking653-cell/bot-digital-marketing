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
