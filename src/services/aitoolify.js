/**
 * ------------------------------------------------------------------
 * 🤖 DIGITAL SERVICES & AI TOOLS API CLIENT (src/services/aitoolify.js)
 * ------------------------------------------------------------------
 * Purpose:
 *  - Integrates with VersenAuto Partner API (https://versenauto.autos/api/v1)
 *  - Delivers ChatGPT, Claude, Grok, Gemini, Cursor, CapCut, Canva, etc.
 *  - Real-time stock checks, categories & automated order delivery.
 * ------------------------------------------------------------------
 */

import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { config } from '../config/config.js';

const PRODUCTS_CACHE_FILE = path.resolve('data/aitoolify_products_cache.json');
let productsCache = null;
let lastCacheTime = 0;
const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes cache TTL

// Load disk cache on initial module import for sub-millisecond instant cold start
try {
  if (fs.existsSync(PRODUCTS_CACHE_FILE)) {
    const raw = fs.readFileSync(PRODUCTS_CACHE_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      productsCache = parsed;
      lastCacheTime = Date.now();
    }
  }
} catch (e) {
  // ignore
}

/**
 * Determine display category for a product based on its name & description
 */
export function categorizeProduct(product) {
  const text = `${product.name} ${product.description || ''}`.toLowerCase();

  if (/gemini|claude|codex|cursor|grok|chatgpt|gpt|perplexity|deepseek|midjourney|sora|copilot|elevenlab|elevenreader|heygen|muse ai|\bai\b/.test(text)) {
    return 'ai_tools';
  }
  if (/canva|capcut|figma|adobe|picsart|photo|design|video edit/.test(text)) {
    return 'design';
  }
  if (/netflix|spotify|prime video|crunchyroll|music|stream|youtube/.test(text)) {
    return 'streaming';
  }
  if (/surfshark|hma|vpn|proxy|warp/.test(text)) {
    return 'vpn';
  }
  if (/stars|telegram premium|tg premium|energy|channel|tele\b/.test(text)) {
    return 'telegram_services';
  }
  if (/notion|microsoft|ms\s*365|office|coursera|udemy|duolingo|grammarly|ilovepdf|linkedin|outlook|zoom|apple|amazon|google|drive/.test(text)) {
    return 'productivity';
  }
  return 'software';
}

/**
 * Category metadata with localized icons & titles
 */
export const DIGITAL_CATEGORIES = [
  { id: 'all', icon: '📦', name: 'All Products', nameKm: 'ផលិតផលទាំងអស់', nameZh: '全部商品' },
  { id: 'ai_tools', icon: '🧠', name: 'AI Tools & APIs', nameKm: 'ប្រព័ន្ធ AI & APIs', nameZh: 'AI工具与API' },
  { id: 'design', icon: '🎨', name: 'Design & Video', nameKm: 'ឌីហ្សាញ & វីដេអូ', nameZh: '设计与剪辑' },
  { id: 'software', icon: '💻', name: 'Software & Tools', nameKm: 'កម្មវិធី & Software', nameZh: '软件与工具' },
  { id: 'productivity', icon: '📚', name: 'Productivity & Office', nameKm: 'ការងារ & Office', nameZh: '办公与学习' },
  { id: 'vpn', icon: '🛡️', name: 'VPN & Security', nameKm: 'VPN & សុវត្ថិភាព', nameZh: 'VPN与网络安全' },
  { id: 'streaming', icon: '🎬', name: 'Streaming & Media', nameKm: 'កម្សាន្ត & Streaming', nameZh: '影音与娱乐' },
  { id: 'telegram_services', icon: '⚡', name: 'TG Stars & Premium', nameKm: 'TG Stars & Premium', nameZh: 'TG会员与Stars' },
];

const folderCache = new Map();
const folderCountsCache = new Map();
let lastCountsWarmTime = 0;

const FOLDERS_CACHE_FILE = path.resolve('data/aitoolify_folders_cache.json');
let diskFoldersCache = null;
try {
  if (fs.existsSync(FOLDERS_CACHE_FILE)) {
    diskFoldersCache = JSON.parse(fs.readFileSync(FOLDERS_CACHE_FILE, 'utf8'));
  }
} catch (e) {}

function getDiskFolder(fId) {
  if (!diskFoldersCache) return null;
  if (fId === 0) return diskFoldersCache.root || null;
  return diskFoldersCache.folders?.[String(fId)] || null;
}

/**
 * Maps folder names to beautiful emojis and clean short labels matching the owner's bot
 */
export function getFolderEmojiAndName(folder) {
  const rawName = folder?.name || '';
  const lower = rawName.toLowerCase();
  let emoji = folder?.emoji ? folder.emoji.split('#')[0].trim() : '';

  if (/telegram/.test(lower)) emoji = '✈️';
  else if (/tiktok/.test(lower)) emoji = '🎵';
  else if (/facebook/.test(lower)) emoji = '👥';
  else if (/instagram/.test(lower)) emoji = '📸';
  else if (/youtube/.test(lower)) emoji = '▶️';
  else if (/twitter|x \(twitter\)/.test(lower)) emoji = '𝕏';
  else if (/threads/.test(lower)) emoji = '🧵';
  else if (/spotify/.test(lower)) emoji = '🟢';
  else if (/discord/.test(lower)) emoji = '👾';
  else if (/linkedin/.test(lower)) emoji = '💼';
  else if (/twitch/.test(lower)) emoji = '🟣';
  else if (/soundcloud/.test(lower)) emoji = '🟠';
  else if (/kick/.test(lower)) emoji = '🎬';
  else if (/vk/.test(lower)) emoji = '🇷🇺';
  else if (/chatgpt/.test(lower)) emoji = '💬';
  else if (/claude/.test(lower)) emoji = '🧠';
  else if (/grok/.test(lower)) emoji = '⚡';
  else if (/gemini/.test(lower)) emoji = '✨';
  else if (/cursor/.test(lower)) emoji = '⌨️';
  else if (/perplexity/.test(lower)) emoji = '🔎';
  else if (/elevenlab/.test(lower)) emoji = '🎙';
  else if (/muse ai/.test(lower)) emoji = '🎨';
  else if (/capcut/.test(lower)) emoji = '🎬';
  else if (/canva/.test(lower)) emoji = '🖌';
  else if (/microsoft|ms\s*365|office/.test(lower)) emoji = '💼';
  else if (/notion/.test(lower)) emoji = '📝';
  else if (/adobe/.test(lower)) emoji = '🅰️';
  else if (/apple/.test(lower)) emoji = '🍎';
  else if (/vpn/.test(lower)) emoji = '🛡️';
  else if (/amazon/.test(lower)) emoji = '🎥';
  else if (/duolingo/.test(lower)) emoji = '🦉';
  else if (/heygen/.test(lower)) emoji = '🎭';
  else if (/bolt/.test(lower)) emoji = '🔩';
  else if (/zoom/.test(lower)) emoji = '📹';
  else if (/software/.test(lower)) emoji = '💻';
  else if (/group|channel/.test(lower)) emoji = '👥';
  else if (/premium|stars/.test(lower)) emoji = '⭐';
  else if (/energy/.test(lower)) emoji = '⚡';
  else if (/new\s*service/.test(lower)) emoji = '🆕';
  else if (/ads|click|traffic/.test(lower)) emoji = '🖱️';
  else if (/bot\s*start|start/.test(lower)) emoji = '🤖';
  else if (/views|watch|live\s*stream|concurrent/.test(lower)) emoji = '👁️';
  else if (/members|subscribers|followers|fake\s*member/.test(lower)) emoji = '👥';
  else if (/likes|reactions|hearts/.test(lower)) emoji = '❤️';
  else if (/comment|reply/.test(lower)) emoji = '💬';
  else if (/share|repost|retweet/.test(lower)) emoji = '🔁';
  else if (/play|listen/.test(lower)) emoji = '🎵';
  else if (/friend/.test(lower)) emoji = '🤝';
  else if (/boost|vote|poll|story/.test(lower)) emoji = '⚡';
  else if (/social media/.test(lower)) emoji = '🗳️';
  else if (/ai account/.test(lower)) emoji = '🧠';
  else if (!emoji) emoji = '📦';

  let cleanName = rawName;
  if (/^ai accounts$/i.test(rawName)) {
    cleanName = 'AI Accounts';
  } else {
    cleanName = rawName
      .replace(/\s*accounts\s*/gi, ' ')
      .replace(/\(\s+/g, '(')
      .replace(/\s+\)/g, ')')
      .replace(/(\w)\(/g, '$1 (')
      .replace(/\s{2,}/g, ' ')
      .trim();
  }
  if (!cleanName) cleanName = rawName;
  if (lower === 'other') cleanName = 'Other Tools';

  return { emoji, cleanName };
}

/**
 * Pre-warms or refreshes folder counts in memory for instant button rendering
 */
export async function warmFolderCounts() {
  const now = Date.now();
  if (now - lastCountsWarmTime < 5 * 60 * 1000 && folderCountsCache.size > 0) {
    return folderCountsCache;
  }
  lastCountsWarmTime = now;

  try {
    const [f46, f574] = await Promise.all([
      fetchFolderCatalog(46),
      fetchFolderCatalog(574),
    ]);

    // Set root counts
    folderCountsCache.set(574, (f574.folders || []).length || 21);
    folderCountsCache.set(46, (f46.folders || []).length || 14);
    folderCountsCache.set(2, 6);
    folderCountsCache.set(40, 8);
    folderCountsCache.set(44, 4);
    folderCountsCache.set(45, 2);

    // Warm 46 and 574 subfolder counts in parallel
    const subFetches = [
      ...(f46.folders || []).map(async (f) => {
        const res = await fetchFolderCatalog(f.id);
        const count = (res.folders || []).length || (res.products || []).length || 0;
        folderCountsCache.set(f.id, count);
      }),
      ...(f574.folders || []).map(async (f) => {
        const res = await fetchFolderCatalog(f.id);
        const count = (res.folders || []).length || (res.products || []).length || 0;
        folderCountsCache.set(f.id, count);
      }),
    ];
    await Promise.all(subFetches);
  } catch (err) {
    // Non-blocking
  }
  return folderCountsCache;
}

// Initial count pre-warm
warmFolderCounts().catch(() => {});

function mapProductRecord(p, fallbackFolderId = 0) {
  const kind = p.kind || 'RESALE';
  const stock = p.in_stock != null ? p.in_stock : (kind === 'SMM' ? 9999 : 99);
  const isAvailable = kind === 'SMM'
    ? (p.smm ? p.smm.available !== false : true)
    : (p.in_stock != null ? p.in_stock > 0 : (p.resale ? p.resale.available !== false : true));

  return {
    id: p.id,
    folderId: p.folder_id || fallbackFolderId,
    name: p.name,
    description: p.description || '',
    price: Number(p.price || 0),
    stock,
    inStock: isAvailable,
    category: categorizeProduct(p),
    kind,
    minQty: p.min_qty || 1,
    maxQty: p.max_qty || (kind === 'SMM' ? 1000000 : 100),
    smm: p.smm || null,
    type: kind || 'Digital',
  };
}

/**
 * Fetch a folder from VersenAuto API with subfolders, products, and counts.
 * Prioritizes live API with 5-minute memory caching and instant disk cache fallback.
 */
export async function getAitoolifyFolder(folderId = null, forceRefresh = false) {
  const fId = folderId ? Number(folderId) : 0;
  const cacheKey = `folder_${fId}`;
  const now = Date.now();
  const cached = folderCache.get(cacheKey);

  if (!forceRefresh && cached && (now - cached.time < CACHE_TTL_MS)) {
    return cached.data;
  }

  // 1. Try Live API first for 100% fresh, up-to-date products & real-time stock
  const endpoint = fId > 0 ? `/catalog?folder=${fId}` : '/catalog';
  try {
    const res = await callApi(endpoint, {}, 2);
    if (res.ok && res.data.ok && res.data.data) {
      const raw = res.data.data;
      const foldersWithMeta = (raw.folders || []).map((f) => {
        const { emoji, cleanName } = getFolderEmojiAndName(f);
        let count = folderCountsCache.get(f.id) || f.in_stock || 0;
        if (!count && diskFoldersCache?.folders?.[String(f.id)]) {
          const sub = diskFoldersCache.folders[String(f.id)];
          count = sub.folders?.length || sub.products?.length || 0;
        }
        return {
          ...f,
          emoji,
          cleanName,
          count,
        };
      });

      const productsEnriched = (raw.products || []).map((p) => mapProductRecord(p, fId));

      const result = {
        id: fId,
        path: raw.path || [],
        folders: foldersWithMeta,
        products: productsEnriched,
      };

      folderCache.set(cacheKey, { time: now, data: result });

      // Keep disk cache updated asynchronously
      try {
        if (!diskFoldersCache) diskFoldersCache = { root: null, folders: {} };
        if (fId === 0) {
          diskFoldersCache.root = raw;
        } else {
          if (!diskFoldersCache.folders) diskFoldersCache.folders = {};
          diskFoldersCache.folders[String(fId)] = raw;
        }
      } catch {}

      return result;
    }
  } catch (err) {
    // API failed or timed out — fall back to disk cache below
  }

  // 2. Fallback to Disk Cache if offline or API unreachable
  const diskData = getDiskFolder(fId);
  if (diskData) {
    const foldersWithMeta = (diskData.folders || []).map((f) => {
      const { emoji, cleanName } = getFolderEmojiAndName(f);
      let count = folderCountsCache.get(f.id) || f.in_stock || 0;
      if (!count && diskFoldersCache?.folders?.[String(f.id)]) {
        const sub = diskFoldersCache.folders[String(f.id)];
        count = sub.folders?.length || sub.products?.length || 0;
      }
      return {
        ...f,
        emoji,
        cleanName,
        count,
      };
    });

    const productsEnriched = (diskData.products || []).map((p) => mapProductRecord(p, fId));

    const result = {
      id: fId,
      path: diskData.path || [],
      folders: foldersWithMeta,
      products: productsEnriched,
    };
    folderCache.set(cacheKey, { time: now, data: result });
    return result;
  }

  return { id: fId, path: [], folders: [], products: [] };
}

/**
 * On-demand full sync of AI Accounts & SMM folders into disk cache
 */
export async function syncAitoolifyCache() {
  try {
    const rootRes = await callApi('/catalog', {}, 2);
    if (!rootRes.ok || !rootRes.data?.data) return false;

    const newCache = {
      root: rootRes.data.data,
      folders: {},
    };

    // 1. Sync AI accounts (574) and its 21 subfolders
    const aiRes = await callApi('/catalog?folder=574', {}, 2);
    if (aiRes.ok && aiRes.data?.data) {
      newCache.folders['574'] = aiRes.data.data;
      const aiSubs = aiRes.data.data.folders || [];
      for (const sub of aiSubs) {
        try {
          const subRes = await callApi(`/catalog?folder=${sub.id}`, {}, 2);
          if (subRes.ok && subRes.data?.data) {
            newCache.folders[String(sub.id)] = subRes.data.data;
          }
        } catch {}
      }
    }

    // 2. Sync Social Media Services (46)
    const smmRes = await callApi('/catalog?folder=46', {}, 2);
    if (smmRes.ok && smmRes.data?.data) {
      newCache.folders['46'] = smmRes.data.data;
      const smmSubs = smmRes.data.data.folders || [];
      for (const sub of smmSubs) {
        try {
          const subRes = await callApi(`/catalog?folder=${sub.id}`, {}, 2);
          if (subRes.ok && subRes.data?.data) {
            newCache.folders[String(sub.id)] = subRes.data.data;
          }
        } catch {}
      }
    }

    diskFoldersCache = newCache;
    fs.writeFileSync(FOLDERS_CACHE_FILE, JSON.stringify(newCache, null, 2), 'utf8');

    // Update products cache list
    const allProds = [];
    Object.values(newCache.folders).forEach((f) => {
      (f.products || []).forEach((p) => {
        allProds.push({
          id: p.id,
          name: p.name,
          description: p.description || '',
          price: Number(p.price || 0),
          stock: p.in_stock != null ? p.in_stock : 99,
          inStock: p.in_stock != null ? p.in_stock > 0 : (p.resale ? p.resale.available !== false : true),
          kind: p.kind || 'RESALE',
          type: p.kind || 'Digital',
          folderId: p.folder_id || f.id,
        });
      });
    });
    fs.writeFileSync(PRODUCTS_CACHE_FILE, JSON.stringify(allProds, null, 2), 'utf8');
    productsCache = allProds;
    lastCacheTime = Date.now();

    folderCache.clear();
    await warmFolderCounts();
    return true;
  } catch (err) {
    return false;
  }
}

/**
 * Generic API caller with Bearer authentication
 */
async function callApi(endpoint, options = {}, retries = 2) {
  const { baseUrl, apiKey } = config.aitoolify;

  if (!apiKey) {
    throw new Error('Digital Products API key is not configured in .env');
  }

  const url = `${baseUrl.replace(/\/$/, '')}${endpoint}`;
  const headers = {
    Authorization: `Bearer ${apiKey}`,
    Accept: 'application/json',
    ...(options.headers || {}),
  };

  let body = options.body;
  if (body && typeof body === 'object') {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(body);
  }

  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const response = await fetch(url, {
        ...options,
        body,
        headers,
        signal: AbortSignal.timeout(20000),
      });

      const rawText = await response.text();
      let data;
      try {
        data = JSON.parse(rawText);
      } catch {
        data = { ok: false, error: { code: 'PARSE_ERROR', message: rawText } };
      }

      return {
        status: response.status,
        ok: response.ok,
        data,
      };
    } catch (err) {
      if (attempt === retries) throw err;
      await new Promise((r) => setTimeout(r, 800));
    }
  }
}

/**
 * Check reseller account balance & profile
 */
export async function getAitoolifyBalance() {
  try {
    const res = await callApi('/me');
    if (res.ok && res.data.ok && res.data.data) {
      return {
        success: true,
        balance: Number(res.data.data.balance || 0),
        currency: 'USDT',
      };
    }
    return {
      success: false,
      balance: 0,
      error: res.data?.error?.code || 'Failed to fetch balance',
    };
  } catch (err) {
    console.error('Digital API getBalance error:', err.message);
    return { success: false, balance: 0, error: err.message };
  }
}

/**
 * Get reseller profile & stats
 */
export async function getAitoolifyProfile() {
  try {
    const res = await callApi('/me');
    if (res.ok && res.data.ok && res.data.data) {
      return {
        success: true,
        userId: res.data.data.id,
        tgId: res.data.data.tg_id,
        username: res.data.data.username,
        balance: Number(res.data.data.balance || 0),
        currency: 'USDT',
        apiCalls: 0,
      };
    }
    return { success: false, error: res.data?.error?.code || 'Failed' };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

let isRefreshing = false;

/**
 * Helper to fetch a single folder's catalog
 */
async function fetchFolderCatalog(folderId) {
  try {
    const res = await callApi(`/catalog?folder=${folderId}`);
    if (res.ok && res.data.ok && res.data.data) {
      return res.data.data;
    }
    return { folders: [], products: [] };
  } catch {
    return { folders: [], products: [] };
  }
}

/**
 * Background synchronization worker for VersenAuto catalog
 */
async function syncAitoolifyProducts() {
  if (isRefreshing) return productsCache || [];
  isRefreshing = true;

  try {
    // 1. Get root folders for AI accounts (574)
    const rootAi = await fetchFolderCatalog(574);
    const subFolderIds = (rootAi.folders || []).map((f) => f.id);

    // 2. Additional top categories: Software (2), Group-Channel (40), Premium & Stars (44), TRC20 Energy (45)
    const extraFolderIds = [2, 40, 44, 45];
    const allFolderIds = [...subFolderIds, ...extraFolderIds];

    // 3. Fetch all products in parallel
    const folderResults = await Promise.all(
      allFolderIds.map((fid) => fetchFolderCatalog(fid))
    );

    const rawProducts = folderResults.flatMap((res) => res.products || []);

    const enriched = rawProducts.map((p) => {
      const stock = p.in_stock != null ? p.in_stock : 99;
      const isAvailable = p.in_stock != null ? p.in_stock > 0 : (p.resale ? p.resale.available !== false : true);
      return {
        id: p.id,
        name: p.name,
        description: p.description || '',
        price: Number(p.price || 0),
        stock,
        inStock: isAvailable,
        category: categorizeProduct(p),
        kind: p.kind || 'RESALE',
        minQty: p.min_qty || 1,
        maxQty: p.max_qty || 100,
        requiresEmail: false,
        requiresAccount: false,
        type: p.kind || 'Digital',
      };
    });

    if (enriched.length > 0) {
      productsCache = enriched;
      lastCacheTime = Date.now();

      // Persist to disk for permanent cold-start performance
      try {
        fs.writeFileSync(PRODUCTS_CACHE_FILE, JSON.stringify(enriched, null, 2), 'utf8');
      } catch (err) {
        console.error('Failed to write products cache file:', err.message);
      }
      return enriched;
    }
    return productsCache || [];
  } catch (err) {
    console.error('Digital API sync error:', err.message);
    return productsCache || [];
  } finally {
    isRefreshing = false;
  }
}

/**
 * List all available products from Digital API
 * Uses High-Speed Stale-While-Revalidate Caching for instant (sub-millisecond) responses!
 */
export async function getAitoolifyProducts(forceRefresh = false) {
  const now = Date.now();

  // 1. If in-memory cache exists and warm:
  if (productsCache && productsCache.length > 0) {
    if (forceRefresh || (now - lastCacheTime > CACHE_TTL_MS)) {
      syncAitoolifyProducts();
    }
    return productsCache;
  }

  // 2. If memory cache empty, check disk cache
  try {
    if (fs.existsSync(PRODUCTS_CACHE_FILE)) {
      const raw = fs.readFileSync(PRODUCTS_CACHE_FILE, 'utf8');
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        productsCache = parsed;
        lastCacheTime = now;
        syncAitoolifyProducts();
        return parsed;
      }
    }
  } catch {}

  // 3. Fallback: first run before any cache existed
  return syncAitoolifyProducts();
}

/**
 * Get a single product by ID (checks live API when not in cache or missing SMM details)
 */
export async function getAitoolifyProductById(productId) {
  const numId = Number(productId);
  if (!Number.isFinite(numId) || numId <= 0) return null;

  // Check cached folder memory first so SMM fields are preserved if recently browsed
  for (const entry of folderCache.values()) {
    const inFolder = entry.data?.products?.find((p) => p.id === numId);
    if (inFolder) return inFolder;
  }

  // Always check live API for exact up-to-date stock, SMM rates, and min/max bounds
  try {
    const res = await callApi(`/products/${numId}`);
    if (res.ok && res.data.ok && res.data.data) {
      return mapProductRecord(res.data.data);
    }
  } catch {}

  const products = await getAitoolifyProducts();
  return products.find((p) => p.id === numId) || null;
}

/**
 * Search products by product ID, SMM service number, or keyword across cached folders
 */
export async function searchAitoolifyProducts(query) {
  const clean = String(query || '').trim();
  if (!clean) return [];

  const numId = Number(clean.replace(/[^0-9]/g, ''));
  if (Number.isFinite(numId) && numId > 0 && /^[0-9#]+$/.test(clean)) {
    const direct = await getAitoolifyProductById(numId);
    if (direct) return [direct];
  }

  const lower = clean.toLowerCase();
  const seen = new Set();
  const results = [];

  const collect = (list = []) => {
    for (const p of list) {
      if (!p || seen.has(p.id)) continue;
      const matchesService = numId > 0 && p.smm?.service === numId;
      const matchesName = (p.name || '').toLowerCase().includes(lower);
      if (matchesService || matchesName) {
        seen.add(p.id);
        results.push(p);
      }
    }
  };

  for (const entry of folderCache.values()) {
    collect(entry.data?.products);
  }
  const allProds = await getAitoolifyProducts();
  collect(allProds);

  return results.slice(0, 12);
}

/**
 * Helper to extract deliverable credentials/links/files from a VersenAuto ApiOrder object
 */
export async function extractDeliveredFromOrder(order, allowDownloadLookup = true) {
  const delivered = [];
  if (!order) return delivered;

  // 1. Resale lines (accounts / passwords / 2FA / offer links)
  if (order.resale && Array.isArray(order.resale.lines) && order.resale.lines.length > 0) {
    delivered.push(...order.resale.lines);
  }

  // 2. License key
  if (order.license && order.license.key) {
    delivered.push(`License Key: ${order.license.key}`);
  }

  // 3. Chat / Group handover
  if (order.chat && Array.isArray(order.chat.chats) && order.chat.chats.length > 0) {
    for (const c of order.chat.chats) {
      delivered.push(c.username ? `@${c.username}` : (c.title || JSON.stringify(c)));
    }
  }

  // 4. Download URLs if still empty and order code exists
  if (delivered.length === 0 && allowDownloadLookup && order.code) {
    try {
      const dlRes = await callApi(`/orders/${encodeURIComponent(order.code)}/download`);
      if (dlRes.ok && dlRes.data.ok && Array.isArray(dlRes.data.data?.urls)) {
        delivered.push(...dlRes.data.data.urls);
      }
    } catch {}
  }

  return delivered;
}

/**
 * Unwraps VersenAuto's ApiPurchase ({ order, balance, created }) or direct ApiOrder payload
 */
export function parseOrderPayload(rawData) {
  if (!rawData) return { order: null, balanceRemaining: 0 };
  if (rawData.order && typeof rawData.order === 'object') {
    return {
      order: rawData.order,
      balanceRemaining: Number(rawData.balance || 0),
    };
  }
  return {
    order: rawData,
    balanceRemaining: 0,
  };
}

/**
 * Place a real purchase order on VersenAuto API
 * - Supports Digital/AI resale accounts, keys, and SMM services (with smm.link)
 * - Deducts from VersenAuto wallet
 */
export async function placeAitoolifyOrder({ productId, quantity = 1, smm = null, resalePrice = null }) {
  const numId = Number(productId);
  const numQty = Math.max(1, Number(quantity) || 1);
  const idempotencyKey = `ord-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;

  const payload = {
    product_id: numId,
    qty: numQty,
  };

  if (smm && smm.link) {
    payload.smm = { link: String(smm.link).trim() };
  }
  if (resalePrice != null && Number.isFinite(Number(resalePrice))) {
    payload.resale_price = Number(resalePrice).toFixed(2);
  }

  try {
    const res = await callApi('/orders', {
      method: 'POST',
      headers: {
        'Idempotency-Key': idempotencyKey,
      },
      body: payload,
    });

    if (res.ok && res.data.ok && res.data.data) {
      let { order, balanceRemaining } = parseOrderPayload(res.data.data);
      const isSmmOrder = Boolean(smm || order?.smm);

      // For instant AI/digital items, poll briefly if still PROCESSING/PENDING until lines/status finalize
      if (!isSmmOrder && order?.code && (order.status === 'PROCESSING' || order.status === 'PENDING')) {
        for (let i = 0; i < 5; i++) {
          await new Promise((r) => setTimeout(r, 1500));
          const check = await callApi(`/orders/${encodeURIComponent(order.code)}`);
          if (check.ok && check.data.ok && check.data.data) {
            order = check.data.data.order || check.data.data;
            if (order.status !== 'PROCESSING' && order.status !== 'PENDING') break;
          }
        }
      }

      if (order?.status === 'FAILED' || order?.status === 'REFUNDED') {
        return {
          success: false,
          errorCode: 'ORDER_FAILED',
          error: isSmmOrder
            ? 'Supplier could not process this order (check target link/public access).'
            : 'Supplier could not fulfill this order and refunded it.',
        };
      }

      const delivered = [];
      if (isSmmOrder) {
        delivered.push(`Order Code: ${order?.code || 'N/A'}`);
        if (smm?.link) delivered.push(`Target: ${smm.link}`);
        delivered.push(`Quantity: ${order?.qty || numQty}`);
        delivered.push(`Status: ${order?.status || 'PROCESSING'}`);
      } else {
        const extracted = await extractDeliveredFromOrder(order, true);
        delivered.push(...extracted);

        // Fallback if order is still waiting on supplier fulfillment
        if (delivered.length === 0) {
          delivered.push(`Order Code: ${order?.code || 'N/A'} (Status: ${order?.status || 'PROCESSING'})`);
        }
      }

      return {
        success: true,
        isSmm: isSmmOrder,
        orderRef: order?.code || '',
        orderId: order?.id || 0,
        product: order?.product_id || numId,
        productId: order?.product_id || numId,
        quantity: order?.qty || numQty,
        amountCharged: Number(order?.total || 0),
        balanceRemaining,
        status: order?.status || 'COMPLETED',
        createdAt: order?.created_at || new Date().toISOString(),
        delivered,
      };
    }

    // Extract human-friendly error message
    const errCode = res.data?.error?.code || 'ORDER_FAILED';
    let errMsg = res.data?.error?.message || errCode;
    if (errCode === 'INSUFFICIENT_FUNDS') {
      errMsg = 'Supplier wallet balance is low. Please notify admin.';
    } else if (errCode === 'OUT_OF_STOCK') {
      errMsg = 'This product is currently out of stock with supplier.';
    } else if (errCode === 'PRICE_CHANGED') {
      errMsg = 'Supplier product price recently updated. Please refresh.';
    }

    return {
      success: false,
      errorCode: errCode,
      error: errMsg,
    };
  } catch (err) {
    console.error('Digital API placeOrder error:', err.message);
    return {
      success: false,
      errorCode: 'NETWORK_ERROR',
      error: err.message || 'Connection error with supplier API',
    };
  }
}

/**
 * Fetch a previously placed order by orderRef
 */
export async function getAitoolifyOrder(orderRef) {
  try {
    const res = await callApi(`/orders/${encodeURIComponent(orderRef)}`);
    if (res.ok && res.data.ok) {
      return {
        success: true,
        order: res.data.data,
      };
    }
    return { success: false, error: res.data?.error?.code || 'Failed to fetch order' };
  } catch (err) {
    return { success: false, error: err.message };
  }
}
