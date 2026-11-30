import fs from 'fs';
import path from 'path';
import { config } from '../config/config.js';

const cacheFile = path.resolve('data/countries_cache.json');

/**
 * Generic caller for TG-Lion API
 */
export async function callTGLion(action, params = {}) {
  const { apiKey, yourId, baseUrl } = config.tgLion;

  if (!apiKey || !yourId) {
    return {
      status: 'error',
      message: 'Missing TG_LION_API_KEY or TG_LION_YOUR_ID in .env file',
    };
  }

  try {
    const url = new URL(baseUrl);
    url.searchParams.set('action', action);
    url.searchParams.set('apiKey', apiKey);
    url.searchParams.set('YourID', yourId);

    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined && value !== null && value !== '') {
        url.searchParams.set(key, String(value));
      }
    }

    const response = await fetch(url.toString(), {
      signal: AbortSignal.timeout(8000),
      headers: {
        Accept: 'application/json',
      },
    });

    const text = await response.text();

    try {
      return JSON.parse(text);
    } catch {
      return {
        status: 'error',
        raw: text,
      };
    }
  } catch (error) {
    console.error(`TG-Lion API Error (${action}):`, error);
    return {
      status: 'error',
      message: error.message || 'Connection error with supplier API',
    };
  }
}

/**
 * Get current supplier account balance
 */
let inMemoryCountriesCache = null;
let lastCountriesCacheTime = 0;
const COUNTRIES_CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes TTL
let isRefreshingCountries = false;

// Pre-load disk cache immediately on module import for sub-millisecond instant cold start
try {
  if (fs.existsSync(cacheFile)) {
    const cached = JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
    if (cached && Object.keys(cached).length > 0) {
      inMemoryCountriesCache = { status: 'ok', countries: cached, fromCache: true };
      lastCountriesCacheTime = Date.now();
    }
  }
} catch (e) {}

/**
 * Background synchronization worker for TG-Lion countries catalog
 */
async function syncCountriesInBackground() {
  if (isRefreshingCountries) return;
  isRefreshingCountries = true;

  try {
    const res = await callTGLion('available_countries');
    if (res && res.status === 'ok' && res.countries && Object.keys(res.countries).length > 0) {
      inMemoryCountriesCache = res;
      lastCountriesCacheTime = Date.now();
      try {
        fs.writeFileSync(cacheFile, JSON.stringify(res.countries, null, 2), 'utf8');
      } catch {}
    }
  } catch (err) {
    console.error('Background TG-Lion sync error:', err.message);
  } finally {
    isRefreshingCountries = false;
  }
}

export async function getSupplierBalance() {
  return callTGLion('get_balance');
}

/**
 * Get all available countries from TG-Lion
 * Uses High-Speed Stale-While-Revalidate Caching for instant (sub-millisecond) responses!
 */
export async function getAvailableCountries(forceRefresh = false) {
  const now = Date.now();

  // 1. If in-memory cache exists and warm, return instantly (0.05ms)
  if (inMemoryCountriesCache && inMemoryCountriesCache.countries && Object.keys(inMemoryCountriesCache.countries).length > 0) {
    // If older than 1 minute or forceRefresh, sync quietly in background without making user wait
    if (forceRefresh || (now - lastCountriesCacheTime > 60 * 1000)) {
      syncCountriesInBackground();
    }
    return inMemoryCountriesCache;
  }

  // 2. If memory cache empty, check disk cache (sub-millisecond instant load)
  if (fs.existsSync(cacheFile)) {
    try {
      const cached = JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
      if (cached && Object.keys(cached).length > 0) {
        inMemoryCountriesCache = {
          status: 'ok',
          countries: cached,
          fromCache: true,
        };
        lastCountriesCacheTime = now;
        syncCountriesInBackground();
        return inMemoryCountriesCache;
      }
    } catch {}
  }

  // 3. Fallback: first run before any cache existed
  await syncCountriesInBackground();
  return inMemoryCountriesCache || { status: 'error', message: 'No countries available' };
}

/**
 * Get pricing/info for a specific country
 * Optimized with instant in-memory cache lookup!
 */
export async function getCountryInfo(countryCode) {
  const clean = String(countryCode || '').trim();
  const upper = clean.toUpperCase();

  // 1. Instant sub-millisecond check from cached countries in memory
  if (inMemoryCountriesCache && inMemoryCountriesCache.countries) {
    const match = inMemoryCountriesCache.countries[upper] || inMemoryCountriesCache.countries[clean];
    if (match) {
      return {
        name: match.name,
        code_Num: match.code_Num,
        code: match.code || upper,
        qty: match.qty ?? match.count ?? match.stock,
        price: match.price,
      };
    }
  }

  // 2. Fallback to supplier API if not found in cache
  return callTGLion('country_info', { country_code: clean });
}

/**
 * Order/buy a new number for a given country code
 */
export async function buyPhoneNumber(countryCode) {
  return callTGLion('getNumber', { country_code: countryCode });
}

/**
 * Fetch SMS verification code for an active phone number
 */
export async function fetchSmsVerificationCode(phoneNumber) {
  return callTGLion('getCode', { number: phoneNumber });
}
