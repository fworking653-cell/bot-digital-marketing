/**
 * ------------------------------------------------------------------
 * 📱 CATALOG & PURCHASE HANDLER (src/handlers/catalog.js)
 * ------------------------------------------------------------------
 * Purpose:
 *  - Displays available countries with live stock ("Available 55855").
 *  - Renders the Telegram Account Confirmation preview screen.
 *  - Handles account purchase & balance deduction.
 *
 * 👉 Edit this file to customize:
 *  - Account purchase confirmation message & layout.
 *  - Country list pagination size (PAGE_SIZE).
 * ------------------------------------------------------------------
 */

import { Markup } from 'telegraf';
import { config } from '../config/config.js';
import { getWallet, adjustWallet, recordOrder, getUserLanguage } from '../db/index.js';
import { getAvailableCountries, getCountryInfo, buyPhoneNumber } from '../services/tglion.js';
import {
  getAitoolifyProducts,
  getAitoolifyProductById,
  placeAitoolifyOrder,
  getAitoolifyOrder,
  getAitoolifyFolder,
  getFolderEmojiAndName,
  DIGITAL_CATEGORIES,
} from '../services/aitoolify.js';
import {
  activeNumbers,
  pendingPurchases,
  customerCart,
  clearUserCartState,
  clearAllUserInteractiveStates,
  pendingServiceSearchByUser,
  pendingCountrySearchByUser,
  pendingSmmOrderByUser,
  clearUserSmmState,
} from '../utils/state.js';
import { sendOrderNotification } from '../utils/notifications.js';
import { checkSupplierBalancesAndAlert } from '../utils/monitor.js';

// Concurrency mutex lock to prevent double-click / rapid spam purchases
const activePurchasingUsers = new Set();
import { t } from '../utils/i18n.js';
import {
  getCountryFlag,
  getCountryShortCode,
  getCountryFullName,
  getCountryDialCode,
  matchesCountryQuery,
  resolveIsoFromQuery,
  formatCurrency,
  formatStock,
  calculateCustomerPrice,
  calculateAiCustomerPrice,
  calculateSmmPricePer1000,
  calculateSmmOrderTotal,
  formatSmmRate,
  isCustomerAllowed,
  isAiCustomerAllowed,
  isSmmCustomerAllowed,
  normalizePrice,
  mono,
  escapeHtml,
} from '../utils/formatters.js';
import {
  getCountriesPaginationKeyboard,
  getPurchaseConfirmKeyboard,
  getActiveNumberKeyboard,
  getMainInlineKeyboard,
} from '../keyboards/userKeyboards.js';

/**
 * Display available countries with pagination & pricing
 */
export async function showCountries(ctx, page = 1, forceRefresh = false) {
  if (ctx.callbackQuery) {
    await ctx.answerCbQuery().catch(() => {});
  }
  const userId = ctx.from?.id;
  if (userId) clearAllUserInteractiveStates(userId);
  const lang = userId ? await getUserLanguage(userId) : 'en';
  const result = await getAvailableCountries(forceRefresh);

  if (result.status !== 'ok' || !result.countries) {
    const title = `⚡ <b>${t(lang, 'stock_updating_title')}</b>`;
    const desc = t(lang, 'stock_updating_desc');
    const statusText = t(lang, 'stock_status_updating');
    const retryText = t(lang, 'stock_check_back');

    const text = [
      title,
      `━━━━━━━━━━━━━━━━━━━━`,
      `${desc}`,
      ``,
      `⏳ <b>Status:</b> <code>${statusText}</code>`,
      `📌 <b>${retryText}</b>`,
      ``,
      `💡 <i>Wallet, History & Top Up active.</i>`,
      `💬 <i>Support: ${config.brand.supportContact || config.brand.support}</i>`,
    ].join('\n');

    const maintenanceKeyboard = {
      reply_markup: {
        inline_keyboard: [
          [{ text: t(lang, 'btn_refresh'), callback_data: 'countries' }],
          [
            { text: t(lang, 'btn_account'), callback_data: 'wallet' },
            { text: t(lang, 'btn_menu'), callback_data: 'menu' },
          ],
        ],
      },
    };

    if (ctx.callbackQuery) {
      try {
        await ctx.editMessageText(text, {
          parse_mode: 'HTML',
          ...maintenanceKeyboard,
        });
        return;
      } catch {}
    }

    await ctx.reply(text, {
      parse_mode: 'HTML',
      ...maintenanceKeyboard,
    });
    return;
  }

  // Filter allowed countries based on customer limit and stock availability
  const allowed = Object.entries(result.countries).filter(([_, country]) => {
    const rawStock = country?.qty ?? country?.count ?? country?.stock ?? country?.quantity;
    const hasStock = rawStock === undefined || rawStock === null || Number(rawStock) > 0;
    return hasStock && isCustomerAllowed(country.price);
  });

  if (!allowed.length) {
    const limitText = config.pricing.customerMaxPrice > 0
      ? formatCurrency(config.pricing.customerMaxPrice)
      : 'No limit';
    await ctx.reply(
      `ℹ️ No countries are currently available under the price limit: <b>${limitText}</b>.\nPlease check back soon or contact support.`,
      {
        parse_mode: 'HTML',
        ...getMainInlineKeyboard(),
      }
    );
    return;
  }

  const PAGE_SIZE = 20;
  const totalPages = Math.max(1, Math.ceil(allowed.length / PAGE_SIZE));
  const safePage = Math.min(Math.max(Number(page) || 1, 1), totalPages);

  // Calculate total stock countries & total available accounts across all countries
  const totalCountries = allowed.length;
  const totalAccounts = allowed.reduce((sum, [_, country]) => {
    const rawStock = country?.qty ?? country?.count ?? country?.stock ?? country?.quantity;
    const num = Number(rawStock);
    return sum + (Number.isFinite(num) && num > 0 ? num : 0);
  }, 0);
  const totalAccountsFormatted = totalAccounts.toLocaleString('en-US');

  const availTitle = lang === 'km'
    ? `🌍 <b>ប្រទេសមានក្នុងស្តុកសរុប៖</b> <code>${totalCountries}</code> ប្រទេស`
    : (lang === 'zh'
      ? `🌍 <b>有货国家总数：</b> <code>${totalCountries}</code> 个`
      : `🌍 <b>Stock Countries Total:</b> <code>${totalCountries}</code>`);
  const accountsTotalLine = lang === 'km'
    ? `📦 <b>គណនីមានក្នុងស្តុកសរុប៖</b> <code>${totalAccountsFormatted}</code> គណនី`
    : (lang === 'zh'
      ? `📦 <b>可用账号总数：</b> <code>${totalAccountsFormatted}</code> 个`
      : `📦 <b>Total Accounts Available:</b> <code>${totalAccountsFormatted}</code>`);
  const pageLabel = lang === 'km' ? 'ទំព័រ' : (lang === 'zh' ? '页码' : 'Page');
  const stockLabel = lang === 'km' ? 'ស្ថានភាពស្តុក' : (lang === 'zh' ? '库存状态' : 'Stock Status');
  const instantLabel = lang === 'km' ? '🟢 ផ្ញើលេខស្វ័យប្រវត្តិភ្លាមៗ' : (lang === 'zh' ? '🟢 全自动即时发货' : '🟢 Instant Automated Delivery');
  const tapHint = lang === 'km'
    ? '👇 <i>ចុចស្វែងរក ឬជ្រើសរើសប្រទេសខាងក្រោមដើម្បីទិញ៖</i>'
    : (lang === 'zh'
      ? '👇 <i>点击上方搜索或点击下方国家按钮查看详情并购买：</i>'
      : '👇 <i>Tap Search or any country below to select and buy:</i>');

  const text = [
    `⚡ <b>${config.brand.name.toUpperCase()}</b> ⚡`,
    `<i>${t(lang, 'welcome_tagline')}</i>`,
    `━━━━━━━━━━━━━━━━━━━━`,
    availTitle,
    ...(totalAccounts > 0 ? [accountsTotalLine] : []),
    `📄 <b>${pageLabel}:</b> <code>${safePage} / ${totalPages}</code>`,
    `⚡ <b>${stockLabel}:</b> <b>${instantLabel}</b>`,
    `━━━━━━━━━━━━━━━━━━━━`,
    tapHint,
  ].join('\n');

  const keyboard = getCountriesPaginationKeyboard(allowed, safePage, PAGE_SIZE, lang);

  if (ctx.callbackQuery) {
    try {
      await ctx.editMessageText(text, {
        parse_mode: 'HTML',
        ...keyboard,
      });
      return;
    } catch {
      // Fallback if message hasn't changed or edit fails
    }
  }

  await ctx.reply(text, {
    parse_mode: 'HTML',
    ...keyboard,
  });
}

/**
 * Prompt customer to search a country by dial code (+855), name (cambodia), ISO (KH), or flag emoji (🇰🇭)
 */
export async function promptSearchCountry(ctx) {
  if (ctx.callbackQuery) {
    await ctx.answerCbQuery().catch(() => {});
  }
  const userId = String(ctx.from?.id);
  clearAllUserInteractiveStates(userId);
  const lang = ctx.from?.id ? await getUserLanguage(ctx.from.id) : 'en';
  pendingCountrySearchByUser.set(userId, true);

  const text = [
    t(lang, 'search_country_title'),
    `━━━━━━━━━━━━━━━━━━━━`,
    t(lang, 'search_country_prompt'),
    `━━━━━━━━━━━━━━━━━━━━`,
    t(lang, 'search_country_hint'),
  ].join('\n');

  const keyboard = Markup.inlineKeyboard([
    [Markup.button.callback(t(lang, 'btn_back_countries'), 'countries')],
  ]);

  if (ctx.callbackQuery) {
    try {
      await ctx.editMessageText(text, { parse_mode: 'HTML', ...keyboard });
      return;
    } catch {}
  }

  await ctx.reply(text, { parse_mode: 'HTML', ...keyboard });
}

/**
 * Execute country search query and display results (or open preview directly if 1 match)
 */
export async function handleCountrySearch(ctx, query) {
  const userId = ctx.from?.id;
  const lang = userId ? await getUserLanguage(userId) : 'en';
  const result = await getAvailableCountries(false);

  if (result.status !== 'ok' || !result.countries) {
    await ctx.reply(t(lang, 'stock_updating_desc'), {
      parse_mode: 'HTML',
      ...Markup.inlineKeyboard([
        [Markup.button.callback(t(lang, 'btn_back_countries'), 'countries')],
        [Markup.button.callback(t(lang, 'btn_menu'), 'menu')],
      ]),
    });
    return;
  }

  const allowed = Object.entries(result.countries).filter(([_, country]) => {
    const rawStock = country?.qty ?? country?.count ?? country?.stock ?? country?.quantity;
    const hasStock = rawStock === undefined || rawStock === null || Number(rawStock) > 0;
    return hasStock && isCustomerAllowed(country.price);
  });

  const matches = allowed.filter(([code, country]) => matchesCountryQuery(code, country, query));

  // Exact single match -> open purchase preview directly for fast buying!
  if (matches.length === 1) {
    return buyCountry(ctx, matches[0][0]);
  }

  const safeQuery = escapeHtml(query);

  if (matches.length > 1) {
    const displayItems = matches.slice(0, 20);
    const rows = [
      [Markup.button.callback(t(lang, 'btn_search_country_again'), 'search_country')],
    ];

    for (let i = 0; i < displayItems.length; i += 2) {
      const chunk = displayItems.slice(i, i + 2);
      rows.push(
        chunk.map(([code, country]) => {
          const shortCode = getCountryShortCode(code, country.name);
          const flag = getCountryFlag(shortCode);
          const dial = getCountryDialCode(shortCode, country.name);
          const dialTag = dial ? ` +${dial}` : '';
          const price = calculateCustomerPrice(country.price);
          const displayPrice = formatCurrency(price);
          const rawStock = country.qty ?? country.count ?? country.stock ?? country.quantity;
          const stockNum = Number.isFinite(Number(rawStock)) ? Number(rawStock) : null;
          const stockLabel = stockNum !== null ? ` (${stockNum})` : '';
          return Markup.button.callback(
            `${flag} ${shortCode}${dialTag} • ${displayPrice}${stockLabel}`,
            `country:${code}`
          );
        })
      );
    }

    rows.push([
      Markup.button.callback(t(lang, 'btn_back_countries'), 'countries'),
      Markup.button.callback(t(lang, 'btn_menu'), 'menu'),
    ]);

    const foundHeader = lang === 'km'
      ? `🔍 <b>រកឃើញ ${matches.length} ប្រទេសសម្រាប់៖</b> <code>${safeQuery}</code>\n👇 <i>ចុចលើប្រទេសខាងក្រោមដើម្បីទិញ៖</i>`
      : (lang === 'zh'
        ? `🔍 <b>找到 ${matches.length} 个匹配国家：</b> <code>${safeQuery}</code>\n👇 <i>点击下方国家查看详情并购买：</i>`
        : `🔍 <b>Found ${matches.length} matching countries for:</b> <code>${safeQuery}</code>\n👇 <i>Tap a country below to select and buy:</i>`);

    await ctx.reply(foundHeader, {
      parse_mode: 'HTML',
      ...Markup.inlineKeyboard(rows),
    });
    return;
  }

  // Live supplier check fallback: resolves exact country (e.g. +855 -> KH) even if cache missed it or it is out of stock
  const fallbackIso = resolveIsoFromQuery(query);
  if (fallbackIso) {
    const liveInfo = await getCountryInfo(fallbackIso);
    if (liveInfo && (liveInfo.code || liveInfo.name)) {
      const liveCode = getCountryShortCode(liveInfo.code || fallbackIso, liveInfo.name);
      const liveQty = Number(liveInfo.qty ?? liveInfo.count ?? liveInfo.stock ?? liveInfo.quantity ?? 0);
      const liveFlag = getCountryFlag(liveCode);
      const liveName = getCountryFullName(liveCode, liveInfo.name);
      const liveDial = getCountryDialCode(liveCode, liveInfo.name);
      const dialText = liveDial ? ` (+${liveDial})` : '';

      // If supplier actually HAS live stock and price is allowed -> open purchase preview immediately!
      if (liveQty > 0 && isCustomerAllowed(liveInfo.price)) {
        return buyCountry(ctx, liveCode);
      }

      if (liveQty <= 0) {
        const cleanLiveName = escapeHtml(liveName.replace(/[\u{1F1E6}-\u{1F1FF}]/gu, '').trim());
        const outOfStockText = lang === 'km'
          ? [
              `⚠️ <b>${liveFlag} ${cleanLiveName}${dialText} — អស់ពីស្តុកបណ្តោះអាសន្ន</b>`,
              `━━━━━━━━━━━━━━━━━━━━`,
              `📦 <b>ស្ថានភាពស្តុក៖</b> 🔴 អស់ពីស្តុក (<code>0</code>)`,
              `ℹ️ <i>សូមអភ័យទោស! គណនីសម្រាប់ ${cleanLiveName} កំពុងអស់ពីស្តុកបណ្តោះអាសន្ន ហើយនឹងបញ្ចូលស្តុកវិញឆាប់ៗនេះ។</i>`,
              ``,
              `👇 <i>សូមជ្រើសរើសប្រទេសផ្សេង ឬពិនិត្យម្តងទៀតនៅពេលក្រោយ៖</i>`,
            ].join('\n')
          : (lang === 'zh'
            ? [
                `⚠️ <b>${liveFlag} ${cleanLiveName}${dialText} — 暂时缺货</b>`,
                `━━━━━━━━━━━━━━━━━━━━`,
                `📦 <b>库存状态：</b> 🔴 缺货 (<code>0</code>)`,
                `ℹ️ <i>抱歉！${cleanLiveName} 账号暂时售罄，我们会尽快补货。</i>`,
                ``,
                `👇 <i>请选择其他国家或稍后再试：</i>`,
              ].join('\n')
            : [
                `⚠️ <b>${liveFlag} ${cleanLiveName}${dialText} — Currently Out of Stock</b>`,
                `━━━━━━━━━━━━━━━━━━━━`,
                `📦 <b>Stock Status:</b> 🔴 Out of Stock (<code>0</code>)`,
                `ℹ️ <i>Sorry, ${cleanLiveName} accounts are temporarily sold out and will be restocked soon.</i>`,
                ``,
                `👇 <i>Please choose another country or check back later:</i>`,
              ].join('\n'));

        await ctx.reply(outOfStockText, {
          parse_mode: 'HTML',
          ...Markup.inlineKeyboard([
            [Markup.button.callback(t(lang, 'btn_search_country_again'), 'search_country')],
            [
              Markup.button.callback(t(lang, 'btn_back_countries'), 'countries'),
              Markup.button.callback(t(lang, 'btn_menu'), 'menu'),
            ],
          ]),
        });
        return;
      }
    }
  }

  const notFoundText = lang === 'km'
    ? `⚠️ <b>រកមិនឃើញប្រទេសក្នុងស្តុកសម្រាប់៖</b> <code>${safeQuery}</code>\n\nប្រទេសនេះអាចអស់ពីស្តុកបណ្តោះអាសន្ន ឬសូមសាកល្បងស្វែងរកតាមកូដ (+855), ឈ្មោះ (Cambodia) ឬទង់ជាតិ (🇰🇭)។`
    : (lang === 'zh'
      ? `⚠️ <b>未找到有货的匹配国家：</b> <code>${safeQuery}</code>\n\n该国家可能暂时缺货，或请尝试输入区号 (+855)、名称 (Cambodia) 或国旗 (🇰🇭) 重新搜索。`
      : `⚠️ <b>No in-stock country found for:</b> <code>${safeQuery}</code>\n\nThis country may be temporarily out of stock, or try searching by dial code (+855), name (Cambodia), ISO (KH), or flag (🇰🇭).`);

  await ctx.reply(notFoundText, {
    parse_mode: 'HTML',
    ...Markup.inlineKeyboard([
      [Markup.button.callback(t(lang, 'btn_search_country_again'), 'search_country')],
      [
        Markup.button.callback(t(lang, 'btn_back_countries'), 'countries'),
        Markup.button.callback(t(lang, 'btn_menu'), 'menu'),
      ],
    ]),
  });
}

/**
 * Handle Country Selection / Order Preview
 */
export async function buyCountry(ctx, countryCode) {
  const userId = String(ctx.from.id);
  const lang = ctx.from?.id ? await getUserLanguage(ctx.from.id) : 'en';
  const countryInfo = await getCountryInfo(countryCode);
  const countryPrice = countryInfo?.price || countryInfo?.countries?.[countryCode]?.price;

  if (!isCustomerAllowed(countryPrice)) {
    if (ctx.callbackQuery) await ctx.answerCbQuery('Country above price limit', { show_alert: true }).catch(() => {});
    await ctx.reply('⚠️ This country is currently unavailable under your account limits.');
    return;
  }

  const basePrice = normalizePrice(countryPrice);
  const customerCharge = calculateCustomerPrice(countryPrice);
  const shortCode = getCountryShortCode(countryCode, countryInfo?.name);
  const flag = getCountryFlag(shortCode);
  const fullName = getCountryFullName(countryCode, countryInfo?.name);
  const countryDisplay = `${flag} ${shortCode} (${fullName} ${flag})`;

  const rawStock = countryInfo?.count ?? countryInfo?.stock ?? countryInfo?.countries?.[countryCode]?.count ?? countryInfo?.countries?.[countryCode]?.stock ?? countryInfo?.quantity ?? countryInfo?.available ?? countryInfo?.qty ?? countryInfo?.numbers_count;
  if (rawStock !== undefined && rawStock !== null && Number(rawStock) <= 0) {
    if (ctx.callbackQuery) await ctx.answerCbQuery('Sold out / Out of stock', { show_alert: true }).catch(() => {});
    await ctx.reply('⚠️ Sorry, this country is currently sold out. Please choose another country!', getMainInlineKeyboard(false, lang));
    return;
  }
  if (ctx.callbackQuery) {
    await ctx.answerCbQuery().catch(() => {});
  }
  const stockText = formatStock(rawStock);

  const wallet = await getWallet(ctx.from.id);
  const currentBal = Number(wallet?.balance || 0);

  // Store in user cart / pending
  pendingPurchases.set(userId, {
    countryCode,
    countryName: shortCode,
    basePrice,
    customerCharge,
  });
  customerCart.set(userId, {
    countryCode,
    countryName: shortCode,
    customerCharge,
    createdAt: Date.now(),
  });

  const previewText = lang === 'km'
    ? [
        `🛒 <b>ការបញ្ជាទិញគណនី TELEGRAM</b>`,
        `━━━━━━━━━━━━━━━━━━━━`,
        `🌍 <b>ប្រទេស៖</b> ${countryDisplay}`,
        `📱 <b>ផលិតផល៖</b> គណនី Telegram រួចជាស្រេច`,
        `📦 <b>ស្ថានភាពស្តុក៖</b> ${stockText}`,
        `💰 <b>តម្លៃ៖</b> <code>${formatCurrency(customerCharge)}</code>`,
        `💳 <b>សមតុល្យកាបូប៖</b> <code>${formatCurrency(currentBal)}</code>`,
        `💵 <b>សមតុល្យនៅសល់៖</b> <code>${formatCurrency(Math.max(0, currentBal - customerCharge))}</code>`,
        `━━━━━━━━━━━━━━━━━━━━`,
        `⏱️ <b>សុពលភាពកូដ OTP៖</b> ១ នាទី (៦០ វិនាទី)`,
        '',
        currentBal < customerCharge
          ? `⚠️ <i>សមតុល្យមិនគ្រប់គ្រាន់ទេ។ សូមបញ្ចូលលុយជាមុនសិន។</i>`
          : `✅ <i>ចុចបញ្ជាក់ខាងក្រោមដើម្បីទទួលលេខទូរស័ព្ទភ្លាមៗ។</i>`,
      ].join('\n')
    : (lang === 'zh'
      ? [
          `🛒 <b>TELEGRAM 账号下单确认</b>`,
          `━━━━━━━━━━━━━━━━━━━━`,
          `🌍 <b>国家：</b> ${countryDisplay}`,
          `📱 <b>商品：</b> Telegram 现号 (支持秒接验证码)`,
          `📦 <b>库存状态：</b> ${stockText}`,
          `💰 <b>价格：</b> <code>${formatCurrency(customerCharge)}</code>`,
          `💳 <b>钱包余额：</b> <code>${formatCurrency(currentBal)}</code>`,
          `💵 <b>购买后余额：</b> <code>${formatCurrency(Math.max(0, currentBal - customerCharge))}</code>`,
          `━━━━━━━━━━━━━━━━━━━━`,
          `⏱️ <b>验证码时效：</b> 1 分钟 (60秒)`,
          '',
          currentBal < customerCharge
            ? `⚠️ <i>钱包余额不足，请先充值后再购买。</i>`
            : `✅ <i>点击下方按钮确认下单，立即获取账号手机号。</i>`,
        ].join('\n')
      : [
          `🛒 <b>TELEGRAM ACCOUNT ORDER</b>`,
          `━━━━━━━━━━━━━━━━━━━━`,
          `🌍 <b>Country:</b> ${countryDisplay}`,
          `📱 <b>Product:</b> Ready-to-Use Telegram Account`,
          `📦 <b>Stock Status:</b> ${stockText}`,
          `💰 <b>Price:</b> <code>${formatCurrency(customerCharge)}</code>`,
          `💳 <b>Your Wallet Balance:</b> <code>${formatCurrency(currentBal)}</code>`,
          `💵 <b>Balance After Purchase:</b> <code>${formatCurrency(Math.max(0, currentBal - customerCharge))}</code>`,
          `━━━━━━━━━━━━━━━━━━━━`,
          `⏱️ <b>Login Code Window:</b> 1 minute (60 seconds)`,
          '',
          currentBal < customerCharge
            ? `⚠️ <i>Your balance is too low. Please top up your wallet before confirming.</i>`
            : `✅ <i>Click confirm below to receive your Telegram Account phone number instantly.</i>`,
        ].join('\n'));

  if (ctx.callbackQuery) {
    try {
      await ctx.editMessageText(previewText, {
        parse_mode: 'HTML',
        ...getPurchaseConfirmKeyboard(countryCode, lang),
      });
      return;
    } catch {}
  }

  await ctx.reply(previewText, {
    parse_mode: 'HTML',
    ...getPurchaseConfirmKeyboard(countryCode, lang),
  });
}

/**
 * Handle Purchase Confirmation
 */
export async function confirmPurchase(ctx, countryCode) {
  const userId = String(ctx.from.id);
  if (activePurchasingUsers.has(userId)) {
    if (ctx.callbackQuery) await ctx.answerCbQuery('Order already processing, please wait...', { show_alert: true });
    return;
  }
  activePurchasingUsers.add(userId);
  const lockTimer = setTimeout(() => activePurchasingUsers.delete(userId), 15000);

  try {
    const pending = pendingPurchases.get(userId);

    if (!pending || pending.countryCode !== countryCode) {
      clearUserCartState(userId);
      if (ctx.callbackQuery) {
        await ctx.answerCbQuery('Order already processing or expired', { show_alert: true });
        return;
      }
      await ctx.reply('⚠️ Your order session expired. Please select a country again.', getMainInlineKeyboard());
      return;
    }

  // Atomically delete pending to prevent double-click duplicate purchases
  pendingPurchases.delete(userId);

  const wallet = await getWallet(ctx.from.id);
  const currentBal = Number(wallet?.balance || 0);

  if (currentBal < pending.customerCharge) {
    clearUserCartState(userId);
    const lowBalText = `❌ <b>Insufficient Wallet Balance!</b>\n\n` +
      `Required: <code>${formatCurrency(pending.customerCharge)}</code>\n` +
      `Current Balance: <code>${formatCurrency(currentBal)}</code>\n\n` +
      `Please top up your wallet to continue.`;
    if (ctx.callbackQuery) {
      await ctx.answerCbQuery('Insufficient wallet balance', { show_alert: true });
      try {
        await ctx.editMessageText(lowBalText, {
          parse_mode: 'HTML',
          ...getMainInlineKeyboard(),
        });
        return;
      } catch {}
    }
    await ctx.reply(lowBalText, {
      parse_mode: 'HTML',
      ...getMainInlineKeyboard(),
    });
    return;
  }

  if (ctx.callbackQuery) {
    await ctx.answerCbQuery('Creating Telegram Account...');
  }

  // Call TG-Lion API to order number for Telegram
  const result = await buyPhoneNumber(countryCode);

  if (result.status !== 'ok' || !result.Number) {
    clearUserCartState(userId);
    const failText = `❌ <b>បច្ចុប្បន្នស្តុកប្រទេសនេះកំពុងអាប់ដេត / Stock Updating</b>\n\n` +
      `សូមព្យាយាមជ្រើសរើសប្រទេសផ្សេង ឬរង់ចាំបន្តិចទើបសាកល្បងម្តងទៀត។\n` +
      `<i>(Please choose another country or retry in a few moments.)</i>`;
    if (ctx.callbackQuery) {
      try {
        await ctx.editMessageText(failText, {
          parse_mode: 'HTML',
          ...getMainInlineKeyboard(),
        });
        return;
      } catch {}
    }
    await ctx.reply(failText, {
      parse_mode: 'HTML',
      ...getMainInlineKeyboard(),
    });
    return;
  }

  // Deduct balance
  const chargeAmount = pending.customerCharge;
  const updatedWallet = await adjustWallet(ctx.from.id, -chargeAmount);

  // Store active number for user
  const phoneNumber = String(result.Number);
  activeNumbers.set(userId, phoneNumber);

  const shortCode = getCountryShortCode(countryCode, result.name || pending.countryName);
  const flag = getCountryFlag(shortCode);
  const baseCost = Number(result.price || pending.basePrice || 0);
  const profitAmount = Math.max(0, chargeAmount - baseCost);

  // Record order in SQLite
  await recordOrder({
    userId: ctx.from.id,
    username: ctx.from.username || '',
    firstName: ctx.from.first_name || '',
    lastName: ctx.from.last_name || '',
    countryCode,
    countryName: shortCode,
    phoneNumber,
    price: chargeAmount.toFixed(2),
    supplierCost: baseCost.toFixed(2),
    profit: profitAmount.toFixed(2),
    newBalance: result.new_balance || '',
    status: 'active',
  });

  clearUserCartState(userId);

  // Notify Order Channel of purchase
  const adminNotice = [
    `🛒 <b>New Telegram Account Sold</b>`,
    `👤 User: @${ctx.from.username || 'unknown'} (ID: <code>${ctx.from.id}</code>)`,
    `🌍 Country: ${flag} <b>${shortCode}</b>`,
    `📱 Account Phone: <code>${phoneNumber}</code>`,
    `💰 Price Charged: <b>${formatCurrency(chargeAmount)}</b>`,
    `📉 Supplier Cost: ${formatCurrency(baseCost)}`,
    `💵 <b>Net Profit: +${formatCurrency(profitAmount)}</b> (Margin: ${config.pricing.profitMarginPercent}%)`,
  ].join('\n');

  await sendOrderNotification(ctx.telegram, adminNotice);
  checkSupplierBalancesAndAlert(ctx.telegram).catch(() => {});

  const lang = await getUserLanguage(userId);
  const balWord = lang === 'km' ? 'សមតុល្យនៅសល់' : (lang === 'zh' ? '剩余余额' : 'Remaining Balance');
  const priceWord = lang === 'km' ? 'តម្លៃ' : (lang === 'zh' ? '价格' : 'Price');
  const countryWord = lang === 'km' ? 'ប្រទេស' : (lang === 'zh' ? '国家' : 'Country');

  const successMessage = lang === 'km'
    ? [
        `🎉 <b>គណនី TELEGRAM រួចរាល់!</b>`,
        `━━━━━━━━━━━━━━━━━━━━`,
        `📱 <b>លេខទូរស័ព្ទគណនី៖</b>`,
        `👉 <code>${phoneNumber}</code> <i>(ចុចដើម្បីចម្លង)</i>`,
        '',
        `🌍 <b>${countryWord}:</b> ${flag} <b>${shortCode}</b>`,
        `💰 <b>${priceWord}:</b> <code>${formatCurrency(chargeAmount)}</code>`,
        `💳 <b>${balWord}:</b> <code>${formatCurrency(updatedWallet.balance)}</code>`,
        `━━━━━━━━━━━━━━━━━━━━`,
        `⚠️ <b>សំខាន់ — កូដ OTP ផុតកំណត់ក្នុង ១ នាទី (៦០ វិនាទី)៖</b>`,
        `1. បើកកម្មវិធី <b>Telegram App</b> ភ្លាមៗ។`,
        `2. បញ្ចូលលេខទូរស័ព្ទ៖ <code>${phoneNumber}</code>។`,
        `3. Telegram នឹងផ្ញើកូដ OTP។`,
        `4. ចុចប៊ូតុង <b>"🔑 យកកូដ Login"</b> ខាងក្រោមក្នុងរង្វង់ <b>១ នាទី</b>!`,
      ].join('\n')
    : (lang === 'zh'
      ? [
          `🎉 <b>TELEGRAM 账号已准备就绪！</b>`,
          `━━━━━━━━━━━━━━━━━━━━`,
          `📱 <b>账号手机号：</b>`,
          `👉 <code>${phoneNumber}</code> <i>(点击复制)</i>`,
          '',
          `🌍 <b>${countryWord}:</b> ${flag} <b>${shortCode}</b>`,
          `💰 <b>${priceWord}:</b> <code>${formatCurrency(chargeAmount)}</code>`,
          `💳 <b>${balWord}:</b> <code>${formatCurrency(updatedWallet.balance)}</code>`,
          `━━━━━━━━━━━━━━━━━━━━`,
          `⚠️ <b>重要提示 — 验证码 1 分钟 (60秒) 内有效：</b>`,
          `1. 立即打开您的 <b>Telegram 客户端</b>。`,
          `2. 输入手机号：<code>${phoneNumber}</code>。`,
          `3. Telegram 将发送登录验证码。`,
          `4. 请在 <b>1 分钟内</b> 点击下方 <b>"🔑 获取登录验证码"</b> 提取验证码！`,
        ].join('\n')
      : [
          `🎉 <b>TELEGRAM ACCOUNT READY!</b>`,
          `━━━━━━━━━━━━━━━━━━━━`,
          `📱 <b>Account Phone Number:</b>`,
          `👉 <code>${phoneNumber}</code> <i>(tap to copy)</i>`,
          '',
          `🌍 <b>${countryWord}:</b> ${flag} <b>${shortCode}</b>`,
          `💰 <b>${priceWord}:</b> <code>${formatCurrency(chargeAmount)}</code>`,
          `💳 <b>${balWord}:</b> <code>${formatCurrency(updatedWallet.balance)}</code>`,
          `━━━━━━━━━━━━━━━━━━━━`,
          `⚠️ <b>IMPORTANT — CODE EXPIRES IN 1 MINUTE (60s):</b>`,
          `1. Open your <b>Telegram app</b> (Mobile or Desktop) immediately.`,
          `2. Enter the phone number: <code>${phoneNumber}</code>.`,
          `3. Telegram will send the login OTP code.`,
          `4. Tap <b>"🔑 Get Login Code"</b> below within <b>1 minute</b> to retrieve your code!`,
        ].join('\n'));

  if (ctx.callbackQuery) {
    try {
      await ctx.editMessageText(successMessage, {
        parse_mode: 'HTML',
        ...getActiveNumberKeyboard(lang),
      });
      return;
    } catch {}
  }

  await ctx.reply(successMessage, {
    parse_mode: 'HTML',
    ...getActiveNumberKeyboard(lang),
  });
  } finally {
    clearTimeout(lockTimer);
    activePurchasingUsers.delete(userId);
  }
}

/**
 * Handle Purchase Cancellation
 */
export async function cancelPurchase(ctx) {
  const userId = String(ctx.from.id);
  clearAllUserInteractiveStates(userId);
  if (ctx.callbackQuery) {
    await ctx.answerCbQuery('Order cancelled').catch(() => {});
    return showCountries(ctx, 1);
  }
  await ctx.reply('❌ Purchase cancelled. You can browse other countries anytime.', getMainInlineKeyboard());
}

/**
 * Main Store Category Selector
 * - 📱 Telegram Accounts
 * - 🤖 AI Tools & Software (Aitoolify)
 */
export async function showStoreCategories(ctx) {
  const userId = ctx.from?.id;
  if (userId) clearAllUserInteractiveStates(userId);
  const lang = userId ? await getUserLanguage(userId) : 'en';

  const text = [
    `<b>${t(lang, 'store_title')}</b>`,
    `━━━━━━━━━━━━━━━━━━━━`,
    `${t(lang, 'store_desc_tg')}`,
    `${t(lang, 'store_desc_ai')}`,
    `━━━━━━━━━━━━━━━━━━━━`,
    `${t(lang, 'store_choose_dept')}`,
  ].join('\n');

  const keyboard = Markup.inlineKeyboard([
    [
      Markup.button.callback(t(lang, 'btn_buy_tg'), 'countries'),
      Markup.button.callback(t(lang, 'btn_buy_ai'), 'digital_categories'),
    ],
    [
      Markup.button.callback(t(lang, 'btn_account'), 'wallet'),
      Markup.button.callback(t(lang, 'btn_topup'), 'topup'),
    ],
    [
      Markup.button.callback(t(lang, 'btn_menu'), 'menu'),
    ],
  ]);

  if (ctx.callbackQuery) {
    try {
      await ctx.editMessageText(text, { parse_mode: 'HTML', ...keyboard });
      return;
    } catch {}
  }

  await ctx.reply(text, { parse_mode: 'HTML', ...keyboard });
}

/**
 * Show Digital Services & AI Accounts Main Department Menu (Localized EN / KM / ZH)
 */
export async function showDigitalCategories(ctx) {
  if (ctx.callbackQuery) {
    await ctx.answerCbQuery().catch(() => {});
  }
  const userId = ctx.from?.id;
  if (userId) clearAllUserInteractiveStates(userId);
  const lang = userId ? await getUserLanguage(userId) : 'en';
  const wallet = userId ? await getWallet(userId) : null;
  const currentBal = Number(wallet?.balance || 0);

  const text = lang === 'km'
    ? [
        `<b>${t(lang, 'digital_title')}</b>\n`,
        `👛 <b>សមតុល្យកាបូបរបស់អ្នក៖</b> <code>${formatCurrency(currentBal)}</code>\n`,
        `<blockquote>ℹ️ សូមជ្រើសរើសផ្នែកសេវាកម្មខាងក្រោម ដើម្បីទិញភ្លាមៗ ២៤/៧៖`,
        `• 🧠 <b>គណនី AI:</b> ChatGPT Plus, Claude, Gemini, Cursor, Canva, CapCut, VPN`,
        `• 🗳️ <b>Social Media:</b> Followers, Views, Likes & Members សម្រាប់ TG, TikTok, FB, IG...</blockquote>\n`,
        `<b>${t(lang, 'choose_category_below')}</b>`,
      ].join('\n')
    : (lang === 'zh'
      ? [
          `<b>${t(lang, 'digital_title')}</b>\n`,
          `👛 <b>您的钱包余额：</b> <code>${formatCurrency(currentBal)}</code>\n`,
          `<blockquote>ℹ️ 请选择下方的商城分区，支持 24/7 全自动秒发货：`,
          `• 🧠 <b>AI 账号:</b> ChatGPT Plus, Claude, Gemini, Cursor, Canva, CapCut, VPN`,
          `• 🗳️ <b>社交媒体推广:</b> Telegram, TikTok, IG, YouTube 等粉丝、浏览与点赞服务</blockquote>\n`,
          `<b>${t(lang, 'choose_category_below')}</b>`,
        ].join('\n')
      : [
          `<b>${t(lang, 'digital_title')}</b>\n`,
          `👛 <b>Your Wallet Balance:</b> <code>${formatCurrency(currentBal)}</code>\n`,
          `<blockquote>ℹ️ Choose your department below for instant 24/7 automated delivery:`,
          `• 🧠 <b>AI Accounts:</b> ChatGPT Plus, Claude, Gemini, Cursor, Canva, CapCut, VPNs`,
          `• 🗳️ <b>Social Media:</b> Followers, Views, Likes & Members for Telegram, TikTok, IG...</blockquote>\n`,
          `<b>${t(lang, 'choose_category_below')}</b>`,
        ].join('\n'));

  // ONLY 2 Main Departments: AI Accounts & Social Media Services
  const rows = [
    [
      Markup.button.callback(t(lang, 'digital_ai_btn', { count: 21 }), 'digital_folder:574:1'),
    ],
    [
      Markup.button.callback(t(lang, 'digital_smm_btn', { count: 14 }), 'digital_folder:46:1'),
    ],
    [
      Markup.button.callback(t(lang, 'btn_find_service'), 'find_service_number'),
    ],
    [
      Markup.button.callback(t(lang, 'btn_buy_tg'), 'countries'),
      Markup.button.callback(t(lang, 'btn_menu'), 'menu'),
    ],
  ];

  const keyboard = Markup.inlineKeyboard(rows);

  if (ctx.callbackQuery) {
    try {
      await ctx.editMessageText(text, { parse_mode: 'HTML', ...keyboard });
      return;
    } catch {}
  }

  await ctx.reply(text, { parse_mode: 'HTML', ...keyboard });
}

/**
 * Show a VersenAuto folder (Subfolders or Products) matching owner's layout
 */
export async function showDigitalFolder(ctx, folderId, page = 1) {
  if (ctx.callbackQuery) {
    await ctx.answerCbQuery().catch(() => {});
  }
  const userId = ctx.from?.id;
  if (userId) clearAllUserInteractiveStates(userId);
  const lang = userId ? await getUserLanguage(userId) : 'en';
  const wallet = userId ? await getWallet(userId) : null;
  const currentBal = Number(wallet?.balance || 0);

  const folderData = await getAitoolifyFolder(folderId);
  const fId = Number(folderId);

  // If folderId is 0 or root, go to showDigitalCategories
  if (!fId || fId === 0) {
    return showDigitalCategories(ctx);
  }

  const pathLast = folderData.path?.[folderData.path.length - 1];
  const { emoji, cleanName } = getFolderEmojiAndName({ name: pathLast?.name || '' });

  const balLabel = lang === 'km' ? 'សមតុល្យកាបូបរបស់អ្នក' : (lang === 'zh' ? '您的余额' : 'Your balance');

  // Custom localized headers
  let text = '';
  if (fId === 46) {
    text = [
      `<b>${t(lang, 'smm_header_title')}</b>\n`,
      `👛 <b>${balLabel}:</b> <code>${formatCurrency(currentBal)}</code>\n`,
      `<blockquote>${t(lang, 'smm_header_quote')}</blockquote>\n`,
      `<b>${t(lang, 'choose_category_below')}</b>`,
    ].join('\n');
  } else if (fId === 574) {
    text = [
      `<b>${t(lang, 'ai_header_title')}</b>\n`,
      `👛 <b>${balLabel}:</b> <code>${formatCurrency(currentBal)}</code>\n`,
      `<blockquote>${t(lang, 'ai_header_quote')}</blockquote>\n`,
      `<b>${t(lang, 'choose_category_below')}</b>`,
    ].join('\n');
  } else {
    const isAiFolder = (folderData.path || []).some((p) => p.id === 574 || /ai\s*account/i.test(p.name));
    const parentPath = folderData.path?.map((p) => p.name).join(' › ') || cleanName;

    if (isAiFolder) {
      text = [
        `${emoji} <b>${parentPath}</b>\n`,
        `👛 <b>${balLabel}:</b> <code>${formatCurrency(currentBal)}</code>\n`,
        `<blockquote>${t(lang, 'ai_header_quote')}</blockquote>\n`,
        `<b>${t(lang, 'tap_product_buy')}</b>`,
      ].join('\n');
    } else {
      text = [
        `${emoji} <b>${parentPath}</b>\n`,
        `👛 <b>${balLabel}:</b> <code>${formatCurrency(currentBal)}</code>\n`,
        `<blockquote>${t(lang, 'smm_header_quote')}</blockquote>\n`,
        `<b>${t(lang, 'choose_option_below')}</b>`,
      ].join('\n');
    }
  }

  const rows = [];

  // Case 1: Folder has subfolders (AI Accounts 574, SMM Platforms 46, Telegram 49, TikTok 64, etc.)
  if (folderData.folders && folderData.folders.length > 0) {
    const availableFolders = folderData.folders.filter((f) => Number(f.count) > 0);
    const subs = availableFolders.length > 0 ? availableFolders : folderData.folders;

    // Detect if subfolder labels are long (e.g. SMM sub-categories like "Fake Member Services (45 Days Non Drop)")
    // If long OR nested inside an SMM platform (fId !== 46 && fId !== 574), use 1 FULL-WIDTH button per row so text is NEVER clipped!
    const isLongList = fId !== 46 && fId !== 574 && subs.some((f) => (f.cleanName || f.name || '').length > 16);
    const PAGE_SIZE = isLongList ? 12 : 16;
    const totalPages = Math.max(1, Math.ceil(subs.length / PAGE_SIZE));
    const safePage = Math.min(Math.max(Number(page) || 1, 1), totalPages);
    const start = (safePage - 1) * PAGE_SIZE;
    const pageItems = subs.slice(start, start + PAGE_SIZE);

    if (isLongList) {
      for (const f of pageItems) {
        const countSuffix = Number(f.count) > 0 ? ` • ${f.count}` : '';
        const fullLabel = `${f.emoji} ${f.cleanName}${countSuffix}`;
        const safeLabel = fullLabel.length > 54 ? fullLabel.slice(0, 52) + '…' : fullLabel;
        rows.push([
          Markup.button.callback(safeLabel, `digital_folder:${f.id}:1`),
        ]);
      }
    } else {
      for (let i = 0; i < pageItems.length; i += 2) {
        const chunk = pageItems.slice(i, i + 2);
        rows.push(
          chunk.map((f) => {
            const countSuffix = Number(f.count) > 0 ? ` • ${f.count}` : '';
            return Markup.button.callback(`${f.emoji} ${f.cleanName}${countSuffix}`, `digital_folder:${f.id}:1`);
          })
        );
      }
    }

    if (totalPages > 1) {
      const navRow = [];
      if (safePage > 1) navRow.push(Markup.button.callback(t(lang, 'btn_prev'), `digital_folder:${fId}:${safePage - 1}`));
      navRow.push(Markup.button.callback(`📄 ${safePage} / ${totalPages}`, 'noop'));
      if (safePage < totalPages) navRow.push(Markup.button.callback(t(lang, 'btn_next'), `digital_folder:${fId}:${safePage + 1}`));
      rows.push(navRow);
    }

    // Determine parent folder for Back button
    const pathLen = folderData.path?.length || 0;
    const parentId = pathLen > 1 ? folderData.path[pathLen - 2].id : 0;
    const backCallback = parentId ? `digital_folder:${parentId}:1` : 'digital_categories';

    rows.push([
      Markup.button.callback(t(lang, 'btn_find_service'), 'find_service_number'),
    ]);
    rows.push([
      Markup.button.callback(t(lang, 'btn_back'), backCallback),
      Markup.button.callback(t(lang, 'btn_menu'), 'menu'),
    ]);
  }
  // Case 2: Folder has products (AI items or SMM services)
  else if (folderData.products && folderData.products.length > 0) {
    const prods = folderData.products.filter((p) => {
      if (!p.inStock) return false;
      if (p.kind === 'SMM') return isSmmCustomerAllowed(p);
      return isAiCustomerAllowed(p.price);
    });

    if (prods.length === 0) {
      const parentPath = folderData.path?.map((p) => p.name).join(' › ') || cleanName;
      const emptyText = [
        `${emoji} <b>${parentPath}</b>\n`,
        `👛 <b>${balLabel}:</b> <code>${formatCurrency(currentBal)}</code>\n`,
        `${t(lang, 'no_products_stock')}\n`,
        `${t(lang, 'no_products_hint')}`,
      ].join('\n');

      const pathLen = folderData.path?.length || 0;
      const parentId = pathLen > 1 ? folderData.path[pathLen - 2].id : (fId === 574 || fId === 46 ? 0 : 574);
      const backCallback = parentId ? `digital_folder:${parentId}:1` : 'digital_categories';

      rows.push([
        Markup.button.callback(t(lang, 'btn_find_service'), 'find_service_number'),
      ]);
      rows.push([
        Markup.button.callback(t(lang, 'btn_back'), backCallback),
        Markup.button.callback(t(lang, 'btn_menu'), 'menu'),
      ]);

      const emptyKeyboard = Markup.inlineKeyboard(rows);
      if (ctx.callbackQuery) {
        try {
          await ctx.editMessageText(emptyText, { parse_mode: 'HTML', ...emptyKeyboard });
          return;
        } catch {}
      }
      return ctx.reply(emptyText, { parse_mode: 'HTML', ...emptyKeyboard });
    }

    const PAGE_SIZE = 15;
    const totalPages = Math.max(1, Math.ceil(prods.length / PAGE_SIZE));
    const safePage = Math.min(Math.max(Number(page) || 1, 1), totalPages);
    const start = (safePage - 1) * PAGE_SIZE;
    const pageItems = prods.slice(start, start + PAGE_SIZE);

    for (const p of pageItems) {
      const itemEmoji = emoji || (p.kind === 'SMM' ? '🗳️' : '✨');
      const cleanTitle = p.name.replace(/\s+/g, ' ').trim();

      let btnLabel = '';
      if (p.kind === 'SMM') {
        const custPer1k = calculateSmmPricePer1000(p);
        const rateLabel = formatSmmRate(custPer1k);
        const prefix = `${itemEmoji} ${rateLabel}/1K • `;
        const maxLen = Math.max(24, 52 - prefix.length);
        const shortName = cleanTitle.length > maxLen ? cleanTitle.slice(0, maxLen - 1) + '…' : cleanTitle;
        btnLabel = `${prefix}${shortName}`;
      } else {
        const custPrice = calculateAiCustomerPrice(p.price);
        const priceFormatted = formatCurrency(custPrice);
        const stockBadge = (p.in_stock != null && p.in_stock > 0) ? ` • [${p.in_stock}]` : (p.stock && p.stock !== 99 && p.stock > 0 ? ` • [${p.stock}]` : '');
        const prefix = `${itemEmoji} ${priceFormatted} • `;
        const maxLen = Math.max(20, 50 - prefix.length - stockBadge.length);
        const shortName = cleanTitle.length > maxLen ? cleanTitle.slice(0, maxLen - 1) + '…' : cleanTitle;
        btnLabel = `${prefix}${shortName}${stockBadge}`;
      }

      rows.push([
        Markup.button.callback(btnLabel, `digital_product:${p.id}`),
      ]);
    }

    if (totalPages > 1) {
      const navRow = [];
      if (safePage > 1) navRow.push(Markup.button.callback(t(lang, 'btn_prev'), `digital_folder:${fId}:${safePage - 1}`));
      navRow.push(Markup.button.callback(`📄 ${safePage} / ${totalPages}`, 'noop'));
      if (safePage < totalPages) navRow.push(Markup.button.callback(t(lang, 'btn_next'), `digital_folder:${fId}:${safePage + 1}`));
      rows.push(navRow);
    }

    const pathLen = folderData.path?.length || 0;
    const parentId = pathLen > 1 ? folderData.path[pathLen - 2].id : (fId === 574 || fId === 46 ? 0 : 574);
    const backCallback = parentId ? `digital_folder:${parentId}:1` : 'digital_categories';

    rows.push([
      Markup.button.callback(t(lang, 'btn_back'), backCallback),
      Markup.button.callback(t(lang, 'btn_menu'), 'menu'),
    ]);
  } else {
    // Empty folder fallback
    const parentPath = folderData.path?.map((p) => p.name).join(' › ') || cleanName;
    const emptyText = [
      `${emoji} <b>${parentPath}</b>\n`,
      `👛 <b>${balLabel}:</b> <code>${formatCurrency(currentBal)}</code>\n`,
      `${t(lang, 'no_products_stock')}\n`,
      `${t(lang, 'no_products_hint')}`,
    ].join('\n');

    const pathLen = folderData.path?.length || 0;
    const parentId = pathLen > 1 ? folderData.path[pathLen - 2].id : (fId === 574 || fId === 46 ? 0 : 574);
    const backCallback = parentId ? `digital_folder:${parentId}:1` : 'digital_categories';

    rows.push([
      Markup.button.callback(t(lang, 'btn_find_service'), 'find_service_number'),
    ]);
    rows.push([
      Markup.button.callback(t(lang, 'btn_back'), backCallback),
      Markup.button.callback(t(lang, 'btn_menu'), 'menu'),
    ]);
    text = emptyText;
  }

  const keyboard = Markup.inlineKeyboard(rows);

  if (ctx.callbackQuery) {
    try {
      await ctx.editMessageText(text, { parse_mode: 'HTML', ...keyboard });
      return;
    } catch {}
  }

  await ctx.reply(text, { parse_mode: 'HTML', ...keyboard });
}

/**
 * Prompt customer to enter Service ID, Product ID, or keyword
 */
export async function promptFindServiceNumber(ctx) {
  if (ctx.callbackQuery) {
    await ctx.answerCbQuery().catch(() => {});
  }
  const userId = String(ctx.from?.id);
  clearAllUserInteractiveStates(userId);
  const lang = ctx.from?.id ? await getUserLanguage(ctx.from.id) : 'en';
  pendingServiceSearchByUser.set(userId, true);

  const text = [
    t(lang, 'find_service_title'),
    `━━━━━━━━━━━━━━━━━━━━`,
    t(lang, 'find_service_prompt'),
    `━━━━━━━━━━━━━━━━━━━━`,
    t(lang, 'find_service_hint'),
  ].join('\n');

  const keyboard = Markup.inlineKeyboard([
    [Markup.button.callback(t(lang, 'btn_cancel'), 'digital_categories')],
  ]);

  if (ctx.callbackQuery) {
    try {
      await ctx.editMessageText(text, { parse_mode: 'HTML', ...keyboard });
      return;
    } catch {}
  }

  await ctx.reply(text, { parse_mode: 'HTML', ...keyboard });
}

/**
 * Display Paginated Products in a Category
 */
export async function showDigitalProducts(ctx, category = 'all', page = 1) {
  const userId = ctx.from?.id;
  if (userId) clearAllUserInteractiveStates(userId);
  const lang = userId ? await getUserLanguage(userId) : 'en';

  if (ctx.callbackQuery) {
    await ctx.answerCbQuery().catch(() => {});
  }

  const allProducts = await getAitoolifyProducts();
  const inStock = allProducts.filter((p) => p.inStock && isAiCustomerAllowed(p.price));

  let filtered = inStock;
  if (category && category !== 'all') {
    filtered = inStock.filter((p) => p.category === category);
  }

  const PAGE_SIZE = 6;
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(Math.max(Number(page) || 1, 1), totalPages);
  const start = (safePage - 1) * PAGE_SIZE;
  const pageItems = filtered.slice(start, start + PAGE_SIZE);

  const catMeta = DIGITAL_CATEGORIES.find((c) => c.id === category) || DIGITAL_CATEGORIES[0];
  const catTitle = lang === 'km' ? catMeta.nameKm : (lang === 'zh' ? catMeta.nameZh : catMeta.name);

  const text = [
    `🤖 <b>${catMeta.icon} ${catTitle.toUpperCase()}</b>`,
    `━━━━━━━━━━━━━━━━━━━━`,
    `⚡ <b>Available In Stock:</b> <code>${filtered.length} products</code>`,
    `📄 <b>Page:</b> <code>${safePage} / ${totalPages}</code>`,
    `⚡ <b>Delivery:</b> 🟢 <b>Instant Automated Delivery</b>`,
    `━━━━━━━━━━━━━━━━━━━━`,
    `👇 <i>Tap any product below to view warranty & purchase:</i>`,
  ].join('\n');

  const rows = [];
  for (const product of pageItems) {
    const custPrice = calculateAiCustomerPrice(product.price);
    const shortName = product.name.length > 26 ? product.name.slice(0, 24) + '..' : product.name;
    rows.push([
      Markup.button.callback(`💎 ${shortName} • ${formatCurrency(custPrice)}`, `digital_product:${product.id}`)
    ]);
  }

  // Pagination navigation
  const navRow = [];
  if (safePage > 1) {
    navRow.push(Markup.button.callback('◀ Prev', `digital_category:${category}:${safePage - 1}`));
  }
  navRow.push(Markup.button.callback(`📄 ${safePage} / ${totalPages}`, `noop`));
  if (safePage < totalPages) {
    navRow.push(Markup.button.callback('Next ▶', `digital_category:${category}:${safePage + 1}`));
  }
  if (navRow.length > 1 || totalPages > 1) {
    rows.push(navRow);
  }

  rows.push([
    Markup.button.callback('📂 Categories', 'digital_categories'),
    Markup.button.callback('🔄 Refresh', `digital_category:${category}:${safePage}`),
    Markup.button.callback('🏠 Main Menu', 'menu'),
  ]);

  const keyboard = Markup.inlineKeyboard(rows);

  if (ctx.callbackQuery) {
    try {
      await ctx.editMessageText(text, { parse_mode: 'HTML', ...keyboard });
      return;
    } catch {}
  }

  await ctx.reply(text, { parse_mode: 'HTML', ...keyboard });
}

/**
 * Show Detailed Product Preview Screen (Supports AI Accounts & Social Media Services)
 */
export async function showDigitalProductDetails(ctx, productId) {
  const userId = ctx.from?.id;
  if (userId) clearAllUserInteractiveStates(userId);
  const lang = userId ? await getUserLanguage(userId) : 'en';

  if (ctx.callbackQuery) {
    await ctx.answerCbQuery().catch(() => {});
  }

  const product = await getAitoolifyProductById(productId);
  if (!product || !product.inStock) {
    const outMsg = lang === 'km'
      ? `⚠️ <b>ទំនិញនេះត្រូវបានលក់អស់ពីស្តុកហើយ (Out of Stock)!</b>\n\nសូមជ្រើសរើសទំនិញផ្សេងទៀត ឬពិនិត្យម្តងទៀតនៅពេលក្រោយ។`
      : (lang === 'zh'
        ? `⚠️ <b>该商品暂时缺货！</b>\n\n请选择其他商品或浏览其他分类。`
        : `⚠️ <b>This product is currently out of stock!</b>\n\nPlease select another product or explore other categories.`);
    await ctx.reply(outMsg, {
      parse_mode: 'HTML',
      ...Markup.inlineKeyboard([
        [Markup.button.callback(t(lang, 'btn_back'), 'digital_categories')],
        [Markup.button.callback(t(lang, 'btn_menu'), 'menu')],
      ]),
    });
    return;
  }

  const wallet = await getWallet(userId);
  const currentBal = Number(wallet?.balance || 0);
  const backTarget = product.folderId
    ? `digital_folder:${product.folderId}:1`
    : (product.category ? `digital_category:${product.category}:1` : 'digital_categories');

  // --- BRANCH 1: Social Media Service (SMM) ---
  if (product.kind === 'SMM') {
    const custPer1k = calculateSmmPricePer1000(product);
    const rateLabel = formatSmmRate(custPer1k);
    const minQty = Number(product.minQty || 10);
    const maxQty = Number(product.maxQty || 100000);
    const minOrderCost = calculateSmmOrderTotal(product, minQty);
    const hasEnough = currentBal >= minOrderCost;

    const platformName = product.smm?.platform
      ? product.smm.platform.charAt(0).toUpperCase() + product.smm.platform.slice(1)
      : 'Social Media';
    const avgTime = product.smm?.avg || 'Instant';
    const refillTxt = product.smm?.refill
      ? (lang === 'km' ? '🟢 មានការធានា Refill' : (lang === 'zh' ? '🟢 支持补粉 (Refill)' : '🟢 Refill Supported'))
      : (lang === 'km' ? '⚪ តាមការពិពណ៌នា' : (lang === 'zh' ? '⚪ 按服务说明' : '⚪ As Described'));
    const exampleInput = product.smm?.example || 'https://t.me/yourchannel';
    const serviceNum = product.smm?.service || product.id;

    const text = lang === 'km'
      ? [
          `🗳️ <b>${product.name}</b>`,
          `━━━━━━━━━━━━━━━━━━━━`,
          `🔢 <b>លេខកូដសេវា៖</b> <code>#${product.id}</code> (Service: ${serviceNum})`,
          `📱 <b>បណ្តាញ៖</b> <b>${platformName}</b>`,
          `🪙 <b>តម្លៃក្នុង 1,000៖</b> <code>${rateLabel} / 1,000</code>`,
          `📊 <b>ចំនួនទិញអប្បបរមា / អតិបរមា៖</b> <code>${minQty.toLocaleString()} – ${maxQty.toLocaleString()}</code>`,
          `💵 <b>តម្លៃចាប់ផ្តើម (${minQty} qty)៖</b> <code>${formatCurrency(minOrderCost)}</code>`,
          `⏱️ <b>ល្បឿនដំណើរការមធ្យម៖</b> <code>${avgTime}</code>`,
          `🛡️ <b>ការធានា៖</b> ${refillTxt}`,
          `👛 <b>សមតុល្យកាបូប៖</b> <code>${formatCurrency(currentBal)}</code>`,
          `━━━━━━━━━━━━━━━━━━━━`,
          `🔗 <b>តម្រូវការ Link/Username៖</b> <code>${exampleInput}</code>`,
          `⚠️ <i>សំខាន់៖ សូមបើក Channel / Group / Profile ជា Public ជាមុនសិន និងកុំប្តូរ Username ខណៈប្រព័ន្ធកំពុងដំណើរការ!</i>`,
        ].join('\n')
      : (lang === 'zh'
        ? [
            `🗳️ <b>${product.name}</b>`,
            `━━━━━━━━━━━━━━━━━━━━`,
            `🔢 <b>产品编号：</b> <code>#${product.id}</code> (服务ID: ${serviceNum})`,
            `📱 <b>所属平台：</b> <b>${platformName}</b>`,
            `🪙 <b>每 1,000 价格：</b> <code>${rateLabel} / 1,000</code>`,
            `📊 <b>下单数量范围：</b> <code>${minQty.toLocaleString()} – ${maxQty.toLocaleString()}</code>`,
            `💵 <b>最低下单费用 (${minQty})：</b> <code>${formatCurrency(minOrderCost)}</code>`,
            `⏱️ <b>平均完成速度：</b> <code>${avgTime}</code>`,
            `🛡️ <b>质保/补粉：</b> ${refillTxt}`,
            `👛 <b>钱包余额：</b> <code>${formatCurrency(currentBal)}</code>`,
            `━━━━━━━━━━━━━━━━━━━━`,
            `🔗 <b>输入格式示例：</b> <code>${exampleInput}</code>`,
            `⚠️ <i>重要提示：下单前请务必将频道/群组/主页设为公开 (Public)，订单运行期间请勿修改用户名！</i>`,
          ].join('\n')
        : [
            `🗳️ <b>${product.name}</b>`,
            `━━━━━━━━━━━━━━━━━━━━`,
            `🔢 <b>Product ID:</b> <code>#${product.id}</code> (Service: ${serviceNum})`,
            `📱 <b>Platform:</b> <b>${platformName}</b>`,
            `🪙 <b>Price per 1,000:</b> <code>${rateLabel} / 1,000</code>`,
            `📊 <b>Min / Max Order:</b> <code>${minQty.toLocaleString()} – ${maxQty.toLocaleString()}</code>`,
            `💵 <b>Minimum Cost (${minQty} qty):</b> <code>${formatCurrency(minOrderCost)}</code>`,
            `⏱️ <b>Average Delivery Time:</b> <code>${avgTime}</code>`,
            `🛡️ <b>Warranty / Refill:</b> ${refillTxt}`,
            `👛 <b>Your Wallet Balance:</b> <code>${formatCurrency(currentBal)}</code>`,
            `━━━━━━━━━━━━━━━━━━━━`,
            `🔗 <b>Required Input:</b> <code>${exampleInput}</code>`,
            `⚠️ <i>Important: Ensure your Channel / Group / Profile is Public before ordering, and do NOT change your username while in progress.</i>`,
          ].join('\n'));

    const smmOrderBtn = lang === 'km'
      ? `🛒 កម្ម៉ង់សេវាកម្មនេះ (${rateLabel}/1K)`
      : (lang === 'zh'
        ? `🛒 立即下单此服务 (${rateLabel}/1K)`
        : `🛒 Order This Service (${rateLabel}/1K)`);

    const buttons = [];
    if (hasEnough) {
      buttons.push([Markup.button.callback(smmOrderBtn, `smm_order_start:${product.id}`)]);
    } else {
      const needMore = Math.max(0.1, minOrderCost - currentBal);
      buttons.push([
        Markup.button.callback(
          lang === 'km'
            ? `💸 បញ្ចូលលុយ (+${formatCurrency(needMore)} ទៀត)`
            : (lang === 'zh' ? `💸 充值余额 (还需 ${formatCurrency(needMore)})` : `💸 Top Up Balance (+${formatCurrency(needMore)} needed)`),
          'topup'
        ),
      ]);
    }

    buttons.push([
      Markup.button.callback(t(lang, 'btn_back'), backTarget),
      Markup.button.callback(t(lang, 'btn_menu'), 'menu'),
    ]);

    const keyboard = Markup.inlineKeyboard(buttons);
    if (ctx.callbackQuery) {
      try {
        await ctx.editMessageText(text, { parse_mode: 'HTML', ...keyboard });
        return;
      } catch {}
    }
    await ctx.reply(text, { parse_mode: 'HTML', ...keyboard });
    return;
  }

  // --- BRANCH 2: AI Account / Digital Product ---
  const custPrice = calculateAiCustomerPrice(product.price);
  const hasEnough = currentBal >= custPrice;

  // Clean description
  let cleanDesc = (product.description || '').trim();
  if (cleanDesc.length > 600) {
    cleanDesc = cleanDesc.slice(0, 580) + '...';
  }

  const text = lang === 'km'
    ? [
        `💎 <b>${product.name}</b>`,
        `━━━━━━━━━━━━━━━━━━━━`,
        `🔢 <b>លេខកូដផលិតផល៖</b> <code>#${product.id}</code>`,
        `📦 <b>ស្តុកដែលមាន៖</b> <code>${product.stock}</code>`,
        `💰 <b>តម្លៃលក់៖</b> <code>${formatCurrency(custPrice)}</code>`,
        `💳 <b>សមតុល្យកាបូប៖</b> <code>${formatCurrency(currentBal)}</code>`,
        `💵 <b>សមតុល្យនៅសល់៖</b> <code>${formatCurrency(Math.max(0, currentBal - custPrice))}</code>`,
        `━━━━━━━━━━━━━━━━━━━━`,
        `📋 <b>ព័ត៌មានលម្អិត & ការធានា៖</b>`,
        `${cleanDesc || 'ទទួលបានគណនី ឬ Redeem Link ស្វ័យប្រវត្តិភ្លាមៗបន្ទាប់ពីបង់ប្រាក់។'}`,
        `━━━━━━━━━━━━━━━━━━━━`,
        `📌 <i>សំខាន់៖ បើទិញជា Offer Link (ដូចជា Gemini Plus 12M) សូមអានការណែនាំខាងលើឱ្យច្បាស់លាស់ជាមុនសិន មុននឹងចុច Claim លើ Gmail របស់អ្នក!</i>`,
        hasEnough
          ? `✅ <i>ចុច «បញ្ជាក់ការទិញ» ខាងក្រោមដើម្បីទទួលទំនិញភ្លាមៗ!</i>`
          : `⚠️ <i>សមតុល្យកាបូបមិនគ្រប់គ្រាន់ទេ។ សូមបញ្ចូលលុយជាមុនសិន។</i>`,
      ].join('\n')
    : (lang === 'zh'
      ? [
          `💎 <b>${product.name}</b>`,
          `━━━━━━━━━━━━━━━━━━━━`,
          `🔢 <b>商品编号：</b> <code>#${product.id}</code>`,
          `📦 <b>可用库存：</b> <code>${product.stock}</code>`,
          `💰 <b>售价：</b> <code>${formatCurrency(custPrice)}</code>`,
          `💳 <b>钱包余额：</b> <code>${formatCurrency(currentBal)}</code>`,
          `💵 <b>购买后余额：</b> <code>${formatCurrency(Math.max(0, currentBal - custPrice))}</code>`,
          `━━━━━━━━━━━━━━━━━━━━`,
          `📋 <b>商品介绍与质保说明：</b>`,
          `${cleanDesc || '付款后系统立即自动发送账号密码或兑换链接。'}`,
          `━━━━━━━━━━━━━━━━━━━━`,
          `📌 <i>重要提示：如购买的是 Offer 激活链接，请在点击或绑定 Gmail 账号前务必仔细阅读上方激活说明！</i>`,
          hasEnough
            ? `✅ <i>点击下方「确认购买」即可秒级收货！</i>`
            : `⚠️ <i>钱包余额不足，请先充值后再购买。</i>`,
        ].join('\n')
      : [
          `💎 <b>${product.name}</b>`,
          `━━━━━━━━━━━━━━━━━━━━`,
          `🔢 <b>Product ID:</b> <code>#${product.id}</code>`,
          `📦 <b>Stock Available:</b> <code>${product.stock} units</code>`,
          `💰 <b>Price:</b> <code>${formatCurrency(custPrice)}</code>`,
          `💳 <b>Your Wallet Balance:</b> <code>${formatCurrency(currentBal)}</code>`,
          `💵 <b>Balance After Purchase:</b> <code>${formatCurrency(Math.max(0, currentBal - custPrice))}</code>`,
          `━━━━━━━━━━━━━━━━━━━━`,
          `📋 <b>Product Features & Warranty:</b>`,
          `${cleanDesc || 'Instant Automated License / Redeem Link delivery.'}`,
          `━━━━━━━━━━━━━━━━━━━━`,
          `📌 <i>Important: If buying an Offer Link (e.g. Gemini Plus 12M), read all instructions carefully BEFORE opening or claiming on your Gmail account!</i>`,
          hasEnough
            ? `✅ <i>Click "Confirm & Buy" below to receive your product instantly!</i>`
            : `⚠️ <i>Your wallet balance is insufficient. Please top up to purchase.</i>`,
        ].join('\n'));

  const buttons = [];
  if (hasEnough) {
    const buyLabel = lang === 'km'
      ? `🛒 បញ្ជាក់ការទិញ (${formatCurrency(custPrice)})`
      : (lang === 'zh' ? `🛒 确认购买 (${formatCurrency(custPrice)})` : `🛒 Confirm & Buy (${formatCurrency(custPrice)})`);
    buttons.push([
      Markup.button.callback(buyLabel, `buy_digital:${product.id}`),
    ]);
  } else {
    buttons.push([
      Markup.button.callback(
        lang === 'km'
          ? `💸 បញ្ចូលលុយ (+${formatCurrency(custPrice - currentBal)} ទៀត)`
          : (lang === 'zh' ? `💸 充值余额 (还需 ${formatCurrency(custPrice - currentBal)})` : `💸 Top Up Balance (+${formatCurrency(custPrice - currentBal)} needed)`),
        'topup'
      ),
    ]);
  }

  buttons.push([
    Markup.button.callback(t(lang, 'btn_back'), backTarget),
    Markup.button.callback(t(lang, 'btn_menu'), 'menu'),
  ]);

  const keyboard = Markup.inlineKeyboard(buttons);

  if (ctx.callbackQuery) {
    try {
      await ctx.editMessageText(text, { parse_mode: 'HTML', ...keyboard });
      return;
    } catch {}
  }

  await ctx.reply(text, { parse_mode: 'HTML', ...keyboard });
}

/**
 * Step 1 (SMM): Prompt customer for target Link / Username
 */
export async function startSmmOrder(ctx, productId) {
  const userId = String(ctx.from?.id);
  clearAllUserInteractiveStates(userId);
  const lang = ctx.from?.id ? await getUserLanguage(ctx.from.id) : 'en';
  if (ctx.callbackQuery) await ctx.answerCbQuery().catch(() => {});

  const product = await getAitoolifyProductById(productId);
  if (!product || product.kind !== 'SMM' || !product.inStock) {
    await ctx.reply(t(lang, 'no_products_stock'), {
      parse_mode: 'HTML',
      ...getMainInlineKeyboard(false, lang),
    });
    return;
  }

  pendingSmmOrderByUser.set(userId, {
    productId: product.id,
    step: 'awaiting_link',
    link: '',
    qty: 0,
  });

  const exampleInput = product.smm?.example || 'https://t.me/YourChannel';
  const inputType = product.smm?.input || 'url';

  const text = lang === 'km'
    ? [
        `🔗 <b>ជំហានទី ១/២៖ បញ្ចូល Link ឬ Username</b>`,
        `━━━━━━━━━━━━━━━━━━━━`,
        `📦 <b>សេវាកម្ម៖</b> ${product.name}`,
        `📝 <b>តម្រូវការ៖</b> <code>${inputType}</code>`,
        `💡 <b>ឧទាហរណ៍៖</b> <code>${exampleInput}</code>`,
        `━━━━━━━━━━━━━━━━━━━━`,
        `⚠️ <i>សំខាន់៖ សូមប្រាកដថាគណនី/Channel ជា Public មុនពេលផ្ញើ Link និងកុំប្តូរ Username ខណៈកំពុងដំណើរការ!</i>`,
        `👇 <i>សូមផ្ញើ Link ឬ @username របស់អ្នកក្នុងឆាតខាងក្រោម៖</i>`,
      ].join('\n')
    : (lang === 'zh'
      ? [
          `🔗 <b>第 1/2 步：发送目标链接或用户名</b>`,
          `━━━━━━━━━━━━━━━━━━━━`,
          `📦 <b>服务名称：</b> ${product.name}`,
          `📝 <b>输入类型：</b> <code>${inputType}</code>`,
          `💡 <b>格式示例：</b> <code>${exampleInput}</code>`,
          `━━━━━━━━━━━━━━━━━━━━`,
          `⚠️ <i>重要提示：请确认目标频道或主页已设为公开 (Public)，运行期间请勿更改用户名！</i>`,
          `👇 <i>请直接在下方聊天框发送链接或 @用户名：</i>`,
        ].join('\n')
      : [
          `🔗 <b>STEP 1/2: SEND TARGET LINK OR USERNAME</b>`,
          `━━━━━━━━━━━━━━━━━━━━`,
          `📦 <b>Service:</b> ${product.name}`,
          `📝 <b>Input Type:</b> <code>${inputType}</code>`,
          `💡 <b>Example:</b> <code>${exampleInput}</code>`,
          `━━━━━━━━━━━━━━━━━━━━`,
          `⚠️ <i>Important: Ensure your channel/account/post is Public and do NOT change its username while running.</i>`,
          `👇 <i>Type or paste your link directly in the chat below:</i>`,
        ].join('\n'));

  const keyboard = Markup.inlineKeyboard([
    [Markup.button.callback(t(lang, 'btn_cancel'), `digital_product:${product.id}`)],
  ]);

  if (ctx.callbackQuery) {
    try {
      await ctx.editMessageText(text, { parse_mode: 'HTML', ...keyboard });
      return;
    } catch {}
  }

  await ctx.reply(text, { parse_mode: 'HTML', ...keyboard });
}

/**
 * Step 2 (SMM): Prompt customer for Order Quantity (with quick preset buttons)
 */
export async function promptSmmQuantity(ctx, linkInput) {
  const userId = String(ctx.from?.id);
  const lang = ctx.from?.id ? await getUserLanguage(ctx.from.id) : 'en';
  const session = pendingSmmOrderByUser.get(userId);
  if (!session) return false;

  const cleanLink = String(linkInput || '').trim();
  if (!cleanLink || cleanLink.length > 500) {
    await ctx.reply(
      lang === 'km'
        ? '⚠️ សូមបញ្ចូល Link ឬ Username ឱ្យបានត្រឹមត្រូវ (១ – ៥០០ តួអក្សរ)។'
        : (lang === 'zh' ? '⚠️ 请输入有效的链接或用户名（1-500字符）。' : '⚠️ Please provide a valid link or username (1–500 characters).')
    );
    return true;
  }

  const product = await getAitoolifyProductById(session.productId);
  if (!product) {
    clearUserSmmState(userId);
    return false;
  }

  session.link = cleanLink;
  session.step = 'awaiting_qty';
  pendingSmmOrderByUser.set(userId, session);

  const minQty = Number(product.minQty || 10);
  const maxQty = Number(product.maxQty || 100000);
  const custPer1k = calculateSmmPricePer1000(product);
  const rateLabel = formatSmmRate(custPer1k);

  // Build valid quick preset quantity buttons
  const candidates = [minQty, 100, 250, 500, 1000, 2500, 5000, 10000];
  const uniquePresets = [...new Set(candidates)]
    .filter((q) => q >= minQty && q <= maxQty)
    .slice(0, 6);

  const presetRows = [];
  for (let i = 0; i < uniquePresets.length; i += 2) {
    const chunk = uniquePresets.slice(i, i + 2);
    presetRows.push(
      chunk.map((qty) => {
        const total = calculateSmmOrderTotal(product, qty);
        return Markup.button.callback(
          `${qty.toLocaleString()} (${formatCurrency(total)})`,
          `smm_qty:${product.id}:${qty}`
        );
      })
    );
  }
  presetRows.push([Markup.button.callback(t(lang, 'btn_cancel'), `digital_product:${product.id}`)]);

  const safeCleanLink = escapeHtml(cleanLink);
  const text = lang === 'km'
    ? [
        `🔢 <b>ជំហានទី ២/២៖ ជ្រើសរើស ឬវាយចំនួន (Quantity)</b>`,
        `━━━━━━━━━━━━━━━━━━━━`,
        `🔗 <b>គោលដៅ៖</b> <code>${safeCleanLink}</code>`,
        `🪙 <b>តម្លៃ៖</b> <code>${rateLabel} / 1,000</code>`,
        `📊 <b>អប្បបរមា៖</b> <code>${minQty.toLocaleString()}</code> | <b>អតិបរមា៖</b> <code>${maxQty.toLocaleString()}</code>`,
        `━━━━━━━━━━━━━━━━━━━━`,
        `👇 <i>ចុចប៊ូតុងចំនួនរហ័សខាងក្រោម ឬវាយចំនួនជាលេខផ្ទាល់ក្នុងឆាត៖</i>`,
      ].join('\n')
    : (lang === 'zh'
      ? [
          `🔢 <b>第 2/2 步：选择或输入下单数量</b>`,
          `━━━━━━━━━━━━━━━━━━━━`,
          `🔗 <b>目标链接：</b> <code>${safeCleanLink}</code>`,
          `🪙 <b>单价：</b> <code>${rateLabel} / 1,000</code>`,
          `📊 <b>最小数量：</b> <code>${minQty.toLocaleString()}</code> | <b>最大数量：</b> <code>${maxQty.toLocaleString()}</code>`,
          `━━━━━━━━━━━━━━━━━━━━`,
          `👇 <i>请点击下方快捷数量按钮，或在聊天框直接发送数量数字：</i>`,
        ].join('\n')
      : [
          `🔢 <b>STEP 2/2: CHOOSE OR TYPE QUANTITY</b>`,
          `━━━━━━━━━━━━━━━━━━━━`,
          `🔗 <b>Target:</b> <code>${safeCleanLink}</code>`,
          `🪙 <b>Rate:</b> <code>${rateLabel} / 1,000</code>`,
          `📊 <b>Min:</b> <code>${minQty.toLocaleString()}</code> | <b>Max:</b> <code>${maxQty.toLocaleString()}</code>`,
          `━━━━━━━━━━━━━━━━━━━━`,
          `👇 <i>Tap a quick preset button below or type any exact number:</i>`,
        ].join('\n'));

  await ctx.reply(text, {
    parse_mode: 'HTML',
    ...Markup.inlineKeyboard(presetRows),
  });
  return true;
}

/**
 * Step 3 (SMM): Show SMM Order Cost & Confirmation Screen
 */
export async function showSmmOrderPreview(ctx, productId, qtyInput) {
  const userId = String(ctx.from?.id);
  const lang = ctx.from?.id ? await getUserLanguage(ctx.from.id) : 'en';
  if (ctx.callbackQuery) await ctx.answerCbQuery().catch(() => {});

  const session = pendingSmmOrderByUser.get(userId);
  if (!session || Number(session.productId) !== Number(productId) || !session.link) {
    await ctx.reply(
      lang === 'km'
        ? '⚠️ សម័យកម្ម៉ង់បានផុតកំណត់។ សូមជ្រើសរើសសេវាកម្មម្តងទៀត។'
        : (lang === 'zh' ? '⚠️ 下单会话已过期，请重新选择服务。' : '⚠️ Order session expired. Please select the service again.'),
      getMainInlineKeyboard(false, lang)
    );
    return;
  }

  const product = await getAitoolifyProductById(productId);
  if (!product || !product.inStock) {
    clearUserSmmState(userId);
    await ctx.reply(t(lang, 'no_products_stock'), getMainInlineKeyboard(false, lang));
    return;
  }

  const minQty = Number(product.minQty || 10);
  const maxQty = Number(product.maxQty || 100000);
  const qty = Math.floor(Number(qtyInput));

  if (!Number.isFinite(qty) || qty < minQty || qty > maxQty) {
    await ctx.reply(
      lang === 'km'
        ? `⚠️ សូមបញ្ចូលចំនួនចន្លោះពី <code>${minQty.toLocaleString()}</code> ដល់ <code>${maxQty.toLocaleString()}</code>។`
        : (lang === 'zh'
          ? `⚠️ 请输入介于 <code>${minQty.toLocaleString()}</code> 到 <code>${maxQty.toLocaleString()}</code> 之间的整数数量。`
          : `⚠️ Please enter a quantity between <code>${minQty.toLocaleString()}</code> and <code>${maxQty.toLocaleString()}</code>.`),
      {
        parse_mode: 'HTML',
        ...Markup.inlineKeyboard([[Markup.button.callback(t(lang, 'btn_cancel'), `digital_product:${product.id}`)]]),
      }
    );
    return;
  }

  session.qty = qty;
  session.step = 'awaiting_confirm';
  pendingSmmOrderByUser.set(userId, session);

  const totalCost = calculateSmmOrderTotal(product, qty);
  const wallet = await getWallet(userId);
  const currentBal = Number(wallet?.balance || 0);
  const hasEnough = currentBal >= totalCost;
  const safeSessionLink = escapeHtml(session.link);

  const text = lang === 'km'
    ? [
        `🗳️ <b>បញ្ជាក់ការកម្ម៉ង់ SOCIAL MEDIA</b>`,
        `━━━━━━━━━━━━━━━━━━━━`,
        `📦 <b>សេវាកម្ម៖</b> ${escapeHtml(product.name)}`,
        `🔗 <b>គោលដៅ៖</b> <code>${safeSessionLink}</code>`,
        `🔢 <b>ចំនួន៖</b> <code>${qty.toLocaleString()}</code>`,
        `💰 <b>តម្លៃសរុប៖</b> <code>${formatCurrency(totalCost)}</code>`,
        `💳 <b>សមតុល្យកាបូប៖</b> <code>${formatCurrency(currentBal)}</code>`,
        `💵 <b>សមតុល្យនៅសល់៖</b> <code>${formatCurrency(Math.max(0, currentBal - totalCost))}</code>`,
        `━━━━━━━━━━━━━━━━━━━━`,
        hasEnough
          ? `✅ <i>ចុច «បញ្ជាក់ និងបង់ប្រាក់» ខាងក្រោមដើម្បីចាប់ផ្តើមដំណើរការ!</i>`
          : `⚠️ <i>សមតុល្យមិនគ្រប់គ្រាន់ទេ។ សូមបញ្ចូលលុយជាមុនសិន។</i>`,
      ].join('\n')
    : (lang === 'zh'
      ? [
          `🗳️ <b>确认社交媒体下单</b>`,
          `━━━━━━━━━━━━━━━━━━━━`,
          `📦 <b>服务名称：</b> ${escapeHtml(product.name)}`,
          `🔗 <b>目标链接：</b> <code>${safeSessionLink}</code>`,
          `🔢 <b>购买数量：</b> <code>${qty.toLocaleString()}</code>`,
          `💰 <b>应付总额：</b> <code>${formatCurrency(totalCost)}</code>`,
          `💳 <b>当前余额：</b> <code>${formatCurrency(currentBal)}</code>`,
          `💵 <b>下单后余额：</b> <code>${formatCurrency(Math.max(0, currentBal - totalCost))}</code>`,
          `━━━━━━━━━━━━━━━━━━━━`,
          hasEnough
            ? `✅ <i>点击下方「确认下单」立即开始执行推广！</i>`
            : `⚠️ <i>钱包余额不足，请先充值后再继续。</i>`,
        ].join('\n')
      : [
          `🗳️ <b>CONFIRM SOCIAL MEDIA ORDER</b>`,
          `━━━━━━━━━━━━━━━━━━━━`,
          `📦 <b>Service:</b> ${escapeHtml(product.name)}`,
          `🔗 <b>Target:</b> <code>${safeSessionLink}</code>`,
          `🔢 <b>Quantity:</b> <code>${qty.toLocaleString()}</code>`,
          `💰 <b>Total Price:</b> <code>${formatCurrency(totalCost)}</code>`,
          `💳 <b>Your Wallet Balance:</b> <code>${formatCurrency(currentBal)}</code>`,
          `💵 <b>Balance After Order:</b> <code>${formatCurrency(Math.max(0, currentBal - totalCost))}</code>`,
          `━━━━━━━━━━━━━━━━━━━━`,
          hasEnough
            ? `✅ <i>Tap Confirm below to submit your order immediately!</i>`
            : `⚠️ <i>Insufficient balance. Please top up your wallet first.</i>`,
        ].join('\n'));

  const buttons = [];
  if (hasEnough) {
    const confirmLabel = lang === 'km'
      ? `✅ បញ្ជាក់ និងបង់ប្រាក់ (${formatCurrency(totalCost)})`
      : (lang === 'zh' ? `✅ 确认支付下单 (${formatCurrency(totalCost)})` : `✅ Confirm & Place Order (${formatCurrency(totalCost)})`);
    buttons.push([Markup.button.callback(confirmLabel, `smm_confirm:${product.id}:${qty}`)]);
  } else {
    buttons.push([Markup.button.callback(t(lang, 'btn_topup'), 'topup')]);
  }
  buttons.push([Markup.button.callback(t(lang, 'btn_cancel'), `digital_product:${product.id}`)]);

  const keyboard = Markup.inlineKeyboard(buttons);
  if (ctx.callbackQuery) {
    try {
      await ctx.editMessageText(text, { parse_mode: 'HTML', ...keyboard });
      return;
    } catch {}
  }
  await ctx.reply(text, { parse_mode: 'HTML', ...keyboard });
}

/**
 * Step 4 (SMM): Execute SMM Order on VersenAuto API
 */
export async function confirmSmmOrder(ctx, productId, qtyInput) {
  const userId = String(ctx.from?.id);
  const lang = ctx.from?.id ? await getUserLanguage(ctx.from.id) : 'en';

  if (activePurchasingUsers.has(userId)) {
    if (ctx.callbackQuery) await ctx.answerCbQuery('Order already processing...', { show_alert: true });
    return;
  }
  activePurchasingUsers.add(userId);
  const lockTimer = setTimeout(() => activePurchasingUsers.delete(userId), 15000);

  try {
    if (ctx.callbackQuery) {
      await ctx.answerCbQuery(lang === 'km' ? 'កំពុងដំណើរការបញ្ជាទិញ...' : (lang === 'zh' ? '正在提交订单...' : 'Submitting order...')).catch(() => {});
    }

    const session = pendingSmmOrderByUser.get(userId);
    if (!session || Number(session.productId) !== Number(productId) || !session.link) {
      await ctx.reply('⚠️ Order session expired. Please try again.', getMainInlineKeyboard(false, lang));
      return;
    }

    const link = session.link;
    clearUserSmmState(userId);

    const product = await getAitoolifyProductById(productId);
    if (!product || !product.inStock) {
      await ctx.reply(t(lang, 'no_products_stock'), getMainInlineKeyboard(false, lang));
      return;
    }

    const qty = Math.max(Number(product.minQty || 1), Math.floor(Number(qtyInput)));
    const custPrice = calculateSmmOrderTotal(product, qty);
    const wallet = await getWallet(userId);
    const currentBal = Number(wallet?.balance || 0);

    if (currentBal < custPrice) {
      await ctx.reply(
        `${t(lang, 'insufficient_balance_title')}\n\n${t(lang, 'insufficient_balance_hint')}`,
        {
          parse_mode: 'HTML',
          ...Markup.inlineKeyboard([
            [Markup.button.callback(t(lang, 'btn_topup'), 'topup')],
            [Markup.button.callback(t(lang, 'btn_menu'), 'menu')],
          ]),
        }
      );
      return;
    }

    // 1. Deduct balance
    const updatedWallet = await adjustWallet(userId, -custPrice);

    // 2. Submit SMM order to VersenAuto API
    const orderRes = await placeAitoolifyOrder({
      productId: product.id,
      quantity: qty,
      smm: { link },
      resalePrice: custPrice,
    });

    if (!orderRes.success) {
      // Immediate refund on supplier failure
      await adjustWallet(userId, custPrice);
      const errText = lang === 'km'
        ? `❌ <b>ការកម្ម៉ង់មិនជោគជ័យ</b>\n\nមូលហេតុ៖ <i>${orderRes.error}</i>\n<i>សមតុល្យរបស់អ្នកមិនត្រូវបានកាត់ទេ (${formatCurrency(currentBal)})។</i>`
        : (lang === 'zh'
          ? `❌ <b>下单失败</b>\n\n原因：<i>${orderRes.error}</i>\n<i>您的钱包余额未扣除 (${formatCurrency(currentBal)})。</i>`
          : `❌ <b>Order Failed</b>\n\nReason: <i>${orderRes.error}</i>\n<i>Your wallet was NOT charged. Balance: ${formatCurrency(currentBal)}</i>`);
      await ctx.reply(errText, { parse_mode: 'HTML', ...getMainInlineKeyboard(false, lang) });
      return;
    }

    // 3. Calculate supplier cost & profit
    const baseCost = Number(orderRes.amountCharged || (Number(product.price || 0) * qty));
    const profitAmount = Math.max(0, custPrice - baseCost);

    // 4. Record order in SQLite
    await recordOrder({
      userId,
      username: ctx.from.username || '',
      firstName: ctx.from.first_name || '',
      lastName: ctx.from.last_name || '',
      countryCode: 'SMM',
      countryName: product.smm?.platform || 'SMM',
      phoneNumber: orderRes.orderRef || '',
      price: custPrice.toFixed(2),
      supplierCost: baseCost.toFixed(4),
      profit: profitAmount.toFixed(2),
      newBalance: String(updatedWallet.balance),
      status: 'completed',
      productId: product.id,
      productName: `${product.name} (x${qty})`,
      deliveryType: 'smm_order',
      deliveredData: `${link} | Qty: ${qty}`,
    });

    const safeLink = escapeHtml(link);
    const safeProdName = escapeHtml(product.name);
    // 5. Notify Order Channel
    const smmNotice = [
      `🗳️ <b>New Social Media Order!</b>`,
      `━━━━━━━━━━━━━━━━━━━━`,
      `👤 User: @${escapeHtml(ctx.from.username || 'unknown')} (<code>${userId}</code>)`,
      `📦 Service: <b>${safeProdName}</b>`,
      `🔗 Target: <code>${safeLink}</code>`,
      `🔢 Quantity: <b>${qty.toLocaleString()}</b>`,
      `🔖 Order Ref: <code>${escapeHtml(orderRes.orderRef)}</code>`,
      `💰 Price Charged: <b>${formatCurrency(custPrice)}</b>`,
      `📉 Supplier Cost: $${baseCost.toFixed(4)}`,
      `💵 <b>Net Profit: +${formatCurrency(profitAmount)}</b> (Margin: ${config.pricing.smmProfitMarginPercent}%)`,
    ].join('\n');

    await sendOrderNotification(ctx.telegram, smmNotice);
    checkSupplierBalancesAndAlert(ctx.telegram).catch(() => {});

    // 6. Send receipt to customer
    const statusBtnLabel = lang === 'km'
      ? '🔍 ពិនិត្យស្ថានភាពកម្ម៉ង់'
      : (lang === 'zh' ? '🔍 查询订单进度' : '🔍 Check Order Status');

    const receiptText = lang === 'km'
      ? [
          `🎉 <b>ការកម្ម៉ង់ SOCIAL MEDIA ជោគជ័យ!</b>`,
          `━━━━━━━━━━━━━━━━━━━━`,
          `📦 <b>សេវាកម្ម៖</b> ${safeProdName}`,
          `🔗 <b>គោលដៅ៖</b> <code>${safeLink}</code>`,
          `🔢 <b>ចំនួន៖</b> <code>${qty.toLocaleString()}</code>`,
          `🔖 <b>លេខយោង៖</b> <code>${escapeHtml(orderRes.orderRef)}</code>`,
          `💰 <b>តម្លៃបានបង់៖</b> <code>${formatCurrency(custPrice)}</code>`,
          `💵 <b>សមតុល្យនៅសល់៖</b> <code>${formatCurrency(updatedWallet.balance)}</code>`,
          `━━━━━━━━━━━━━━━━━━━━`,
          `⚡ <i>ប្រព័ន្ធកំពុងដំណើរការបញ្ចូលជូនដោយស្វ័យប្រវត្តិ!</i>`,
        ].join('\n')
      : (lang === 'zh'
        ? [
            `🎉 <b>社交媒体订单提交成功！</b>`,
            `━━━━━━━━━━━━━━━━━━━━`,
            `📦 <b>服务名称：</b> ${safeProdName}`,
            `🔗 <b>目标链接：</b> <code>${safeLink}</code>`,
            `🔢 <b>下单数量：</b> <code>${qty.toLocaleString()}</code>`,
            `🔖 <b>订单编号：</b> <code>${escapeHtml(orderRes.orderRef)}</code>`,
            `💰 <b>实付金额：</b> <code>${formatCurrency(custPrice)}</code>`,
            `💵 <b>剩余余额：</b> <code>${formatCurrency(updatedWallet.balance)}</code>`,
            `━━━━━━━━━━━━━━━━━━━━`,
            `⚡ <i>系统已开始自动为您处理订单！</i>`,
          ].join('\n')
        : [
            `🎉 <b>SOCIAL MEDIA ORDER SUBMITTED!</b>`,
            `━━━━━━━━━━━━━━━━━━━━`,
            `📦 <b>Service:</b> ${safeProdName}`,
            `🔗 <b>Target:</b> <code>${safeLink}</code>`,
            `🔢 <b>Quantity:</b> <code>${qty.toLocaleString()}</code>`,
            `🔖 <b>Order Ref:</b> <code>${escapeHtml(orderRes.orderRef)}</code>`,
            `💰 <b>Amount Paid:</b> <code>${formatCurrency(custPrice)}</code>`,
            `💵 <b>Remaining Balance:</b> <code>${formatCurrency(updatedWallet.balance)}</code>`,
            `━━━━━━━━━━━━━━━━━━━━`,
            `⚡ <i>Your order is now queued and processing automatically!</i>`,
          ].join('\n'));

    await ctx.reply(receiptText, {
      parse_mode: 'HTML',
      ...Markup.inlineKeyboard([
        [Markup.button.callback(statusBtnLabel, `smm_status:${orderRes.orderRef}`)],
        [Markup.button.callback(t(lang, 'btn_view_history'), 'my_orders')],
        [Markup.button.callback(t(lang, 'btn_continue_shopping'), 'digital_categories')],
        [Markup.button.callback(t(lang, 'btn_menu'), 'menu')],
      ]),
    });
  } finally {
    clearTimeout(lockTimer);
    activePurchasingUsers.delete(userId);
  }
}

/**
 * Check Live SMM / Digital Order Status
 */
export async function checkSmmOrderStatus(ctx, orderRef) {
  const lang = ctx.from?.id ? await getUserLanguage(ctx.from.id) : 'en';
  const res = await getAitoolifyOrder(orderRef);
  if (!res.success || !res.order) {
    if (ctx.callbackQuery) {
      await ctx.answerCbQuery('Status currently unavailable, please check later.', { show_alert: true });
    }
    return;
  }

  const st = res.order.status || 'PROCESSING';
  const remains = res.order.smm?.remains != null ? ` | Remains: ${res.order.smm.remains}` : '';
  const msg = lang === 'km'
    ? `🔖 កម្ម៉ង់ ${orderRef}: ស្ថានភាព ${st}${remains}`
    : (lang === 'zh' ? `🔖 订单 ${orderRef}: 状态 ${st}${remains}` : `🔖 Order ${orderRef}: Status ${st}${remains}`);

  if (ctx.callbackQuery) {
    await ctx.answerCbQuery(msg, { show_alert: true });
  } else {
    await ctx.reply(msg);
  }
}

/**
 * Handle Digital Product Purchase (AI Accounts & Instant Digital Tools)
 */
export async function buyDigitalProduct(ctx, productId) {
  const userId = String(ctx.from?.id);
  const lang = ctx.from?.id ? await getUserLanguage(ctx.from.id) : 'en';

  const productCheck = await getAitoolifyProductById(productId);
  if (productCheck && productCheck.kind === 'SMM') {
    return startSmmOrder(ctx, productId);
  }

  if (activePurchasingUsers.has(userId)) {
    if (ctx.callbackQuery) await ctx.answerCbQuery('Order already processing, please wait...', { show_alert: true });
    return;
  }
  activePurchasingUsers.add(userId);
  const lockTimer = setTimeout(() => activePurchasingUsers.delete(userId), 15000);

  try {
    if (ctx.callbackQuery) {
      await ctx.answerCbQuery('Processing order...').catch(() => {});
    }

    const product = productCheck;
    if (!product || !product.inStock) {
      await ctx.reply(t(lang, 'no_products_stock'), getMainInlineKeyboard(false, lang));
      return;
    }

    if (!isAiCustomerAllowed(product.price)) {
      await ctx.reply(t(lang, 'no_products_stock'), getMainInlineKeyboard(false, lang));
      return;
    }

    const custPrice = calculateAiCustomerPrice(product.price);
    const wallet = await getWallet(userId);
    const currentBal = Number(wallet?.balance || 0);

    if (currentBal < custPrice) {
      await ctx.reply(
        `${t(lang, 'insufficient_balance_title')}\n\n` +
        `📦 <b>${product.name}</b>\n` +
        `💰 <code>${formatCurrency(custPrice)}</code> | 💳 <code>${formatCurrency(currentBal)}</code>\n\n` +
        `${t(lang, 'insufficient_balance_hint')}`,
        {
          parse_mode: 'HTML',
          ...Markup.inlineKeyboard([
            [Markup.button.callback(t(lang, 'btn_topup'), 'topup')],
            [Markup.button.callback(t(lang, 'btn_menu'), 'menu')],
          ]),
        }
      );
      return;
    }

    // 1. Deduct balance from customer wallet
    const updatedWallet = await adjustWallet(userId, -custPrice);

    // 2. Place order with VersenAuto API
    const orderRes = await placeAitoolifyOrder({
      productId: product.id,
      quantity: 1,
      resalePrice: custPrice,
    });

    if (!orderRes.success) {
      await adjustWallet(userId, custPrice);

      console.error('VersenAuto order failed:', orderRes.error);
      const friendlyError = lang === 'km'
        ? `❌ <b>ការបញ្ជាទិញមិនទាន់ជោគជ័យ</b>\n\nផលិតផលនេះទើបតែអស់ពីស្តុក ឬកំពុងអាប់ដេត។\n<i>កាបូបលុយរបស់អ្នកមិនត្រូវបានកាត់នោះទេ។ សមតុល្យរបស់អ្នកនៅដដែល: <b>${formatCurrency(currentBal)}</b>។</i>`
        : (lang === 'zh'
          ? `❌ <b>购买未成功</b>\n\n该商品刚刚售罄或库存正在更新。\n<i>您的钱包未被扣费。当前余额仍为: <b>${formatCurrency(currentBal)}</b>。</i>`
          : `❌ <b>Order Could Not Be Completed</b>\n\nThis item is temporarily out of stock or updating.\n<i>Your wallet was NOT charged. Your balance remains: <b>${formatCurrency(currentBal)}</b>.</i>`);

      await ctx.reply(
        `${friendlyError}\n\n👇 <i>Support: ${config.brand.supportContact || config.brand.support}</i>`,
        {
          parse_mode: 'HTML',
          ...getMainInlineKeyboard(false, lang),
        }
      );
      return;
    }

    // 3. Format delivered credentials / links
    const deliveredList = orderRes.delivered || [];
    const deliveredString = deliveredList.join('\n');
    const baseCost = Number(product.price || 0);
    const profitAmount = Math.max(0, custPrice - baseCost);

    // 4. Record order into SQLite database
    await recordOrder({
      userId,
      username: ctx.from.username || '',
      firstName: ctx.from.first_name || '',
      lastName: ctx.from.last_name || '',
      countryCode: 'AI',
      countryName: product.name,
      phoneNumber: orderRes.orderRef || '',
      price: custPrice.toFixed(2),
      supplierCost: baseCost.toFixed(2),
      profit: profitAmount.toFixed(2),
      newBalance: String(updatedWallet.balance),
      status: 'completed',
      productId: product.id,
      productName: product.name,
      deliveryType: 'digital_product',
      deliveredData: deliveredString,
    });

    // 5. Notify Order Channel
    const digitalOrderNotice = [
      `🤖 <b>New Digital Product Sold!</b>`,
      `━━━━━━━━━━━━━━━━━━━━`,
      `👤 User: @${ctx.from.username || 'unknown'} (<code>${userId}</code>)`,
      `📦 Product: <b>${product.name}</b>`,
      `🔖 Order Ref: <code>${orderRes.orderRef}</code>`,
      `💰 Price Charged: <b>${formatCurrency(custPrice)}</b>`,
      `📉 Supplier Cost: ${formatCurrency(baseCost)}`,
      `💵 <b>Net Profit: +${formatCurrency(profitAmount)}</b> (Margin: ${config.pricing.aiProfitMarginPercent}%)`,
      `━━━━━━━━━━━━━━━━━━━━`,
      `✅ Delivered automatically!`,
    ].join('\n');

    await sendOrderNotification(ctx.telegram, digitalOrderNotice);
    checkSupplierBalancesAndAlert(ctx.telegram).catch(() => {});

    // 6. Deliver product credentials to customer
    const deliveryBlocks = deliveredList.map((item, idx) => {
      return `🔑 <b>#${idx + 1}:</b>\n<code>${item}</code>`;
    }).join('\n\n');

    const successText = lang === 'km'
      ? [
          `🎉 <b>ការទិញជោគជ័យ & ទទួលបានទំនិញភ្លាមៗ!</b>`,
          `━━━━━━━━━━━━━━━━━━━━`,
          `📦 <b>ផលិតផល៖</b> <b>${product.name}</b>`,
          `🔖 <b>លេខយោង៖</b> <code>${orderRes.orderRef}</code>`,
          `💰 <b>តម្លៃបានបង់៖</b> <code>${formatCurrency(custPrice)}</code>`,
          `💵 <b>សមតុល្យនៅសល់៖</b> <code>${formatCurrency(updatedWallet.balance)}</code>`,
          `━━━━━━━━━━━━━━━━━━━━`,
          `🎁 <b>ព័ត៌មានគណនីរបស់អ្នក (ចុចដើម្បីចម្លង)៖</b>`,
          deliveryBlocks || `<code>${deliveredString}</code>`,
          `━━━━━━━━━━━━━━━━━━━━`,
          `💬 <i>ជំនួយ៖ ${config.brand.supportContact}</i>`,
        ].join('\n')
      : (lang === 'zh'
        ? [
            `🎉 <b>购买成功并已自动发货！</b>`,
            `━━━━━━━━━━━━━━━━━━━━`,
            `📦 <b>商品名称：</b> <b>${product.name}</b>`,
            `🔖 <b>订单编号：</b> <code>${orderRes.orderRef}</code>`,
            `💰 <b>实付金额：</b> <code>${formatCurrency(custPrice)}</code>`,
            `💵 <b>剩余余额：</b> <code>${formatCurrency(updatedWallet.balance)}</code>`,
            `━━━━━━━━━━━━━━━━━━━━`,
            `🎁 <b>您的发货内容（点击复制）：</b>`,
            deliveryBlocks || `<code>${deliveredString}</code>`,
            `━━━━━━━━━━━━━━━━━━━━`,
            `💬 <i>客服支持：${config.brand.supportContact}</i>`,
          ].join('\n')
        : [
            `🎉 <b>PURCHASE SUCCESSFUL & DELIVERED!</b>`,
            `━━━━━━━━━━━━━━━━━━━━`,
            `📦 <b>Product:</b> <b>${product.name}</b>`,
            `🔖 <b>Order Ref:</b> <code>${orderRes.orderRef}</code>`,
            `💰 <b>Amount Paid:</b> <code>${formatCurrency(custPrice)}</code>`,
            `💵 <b>Remaining Balance:</b> <code>${formatCurrency(updatedWallet.balance)}</code>`,
            `━━━━━━━━━━━━━━━━━━━━`,
            `🎁 <b>YOUR DELIVERED CONTENT (tap to copy):</b>`,
            deliveryBlocks || `<code>${deliveredString}</code>`,
            `━━━━━━━━━━━━━━━━━━━━`,
            `📌 <b>Need help?</b> Contact ${config.brand.supportContact}`,
          ].join('\n'));

    await ctx.reply(successText, {
      parse_mode: 'HTML',
      ...Markup.inlineKeyboard([
        [Markup.button.callback(t(lang, 'btn_view_history'), 'my_orders')],
        [Markup.button.callback(t(lang, 'btn_continue_shopping'), 'digital_categories')],
        [Markup.button.callback(t(lang, 'btn_menu'), 'menu')],
      ]),
    });
  } finally {
    clearTimeout(lockTimer);
    activePurchasingUsers.delete(userId);
  }
}
