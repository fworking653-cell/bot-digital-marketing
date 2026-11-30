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
  getAitoolifyFolder,
  getFolderEmojiAndName,
  DIGITAL_CATEGORIES,
} from '../services/aitoolify.js';
import { activeNumbers, pendingPurchases, customerCart, clearUserCartState, pendingServiceSearchByUser } from '../utils/state.js';
import { sendOrderNotification } from '../utils/notifications.js';

// Concurrency mutex lock to prevent double-click / rapid spam purchases
const activePurchasingUsers = new Set();
import { t } from '../utils/i18n.js';
import {
  getCountryFlag,
  getCountryShortCode,
  getCountryFullName,
  formatCurrency,
  formatStock,
  calculateCustomerPrice,
  calculateAiCustomerPrice,
  isCustomerAllowed,
  isAiCustomerAllowed,
  normalizePrice,
  mono,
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
  const lang = userId ? await getUserLanguage(userId) : 'en';
  const result = await getAvailableCountries(forceRefresh);

  if (result.status !== 'ok' || !result.countries) {
    if (ctx.callbackQuery) await ctx.answerCbQuery();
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
    if (ctx.callbackQuery) await ctx.answerCbQuery();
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

  const text = [
    `⚡ <b>${config.brand.name.toUpperCase()}</b> ⚡`,
    `<i>${config.brand.tagline}</i>`,
    `━━━━━━━━━━━━━━━━━━━━`,
    `🌍 <b>AVAILABLE TELEGRAM ACCOUNTS (${allowed.length})</b>`,
    `📄 <b>Page:</b> <code>${safePage} / ${totalPages}</code>`,
    `⚡ <b>Stock Status:</b> 🟢 <b>Instant Automated Delivery</b>`,
    `━━━━━━━━━━━━━━━━━━━━`,
    `👇 <i>Tap any country below to select and view details:</i>`,
  ].join('\n');

  const keyboard = getCountriesPaginationKeyboard(allowed, safePage, PAGE_SIZE);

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
 * Handle Country Selection / Order Preview
 */
export async function buyCountry(ctx, countryCode) {
  if (ctx.callbackQuery) {
    await ctx.answerCbQuery().catch(() => {});
  }
  const userId = String(ctx.from.id);
  const countryInfo = await getCountryInfo(countryCode);
  const countryPrice = countryInfo?.price || countryInfo?.countries?.[countryCode]?.price;

  if (!isCustomerAllowed(countryPrice)) {
    await ctx.answerCbQuery('Country above price limit', { show_alert: true });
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
    if (ctx.callbackQuery) await ctx.answerCbQuery('Sold out / Out of stock', { show_alert: true });
    await ctx.reply('⚠️ Sorry, this country is currently sold out. Please choose another country!', getMainInlineKeyboard(false, lang));
    return;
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

  const previewText = [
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
  ].join('\n');

  if (ctx.callbackQuery) {
    try {
      await ctx.editMessageText(previewText, {
        parse_mode: 'HTML',
        ...getPurchaseConfirmKeyboard(countryCode),
      });
      return;
    } catch {}
  }

  await ctx.reply(previewText, {
    parse_mode: 'HTML',
    ...getPurchaseConfirmKeyboard(countryCode),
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

  const successMessage = [
    `🎉 <b>TELEGRAM ACCOUNT READY!</b>`,
    `━━━━━━━━━━━━━━━━━━━━`,
    `📱 <b>Account Phone Number:</b>`,
    `👉 <code>${phoneNumber}</code> <i>(tap to copy)</i>`,
    '',
    `🌍 <b>Country:</b> ${flag} <b>${shortCode}</b>`,
    `💰 <b>Price:</b> <code>${formatCurrency(chargeAmount)}</code>`,
    `💳 <b>Remaining Balance:</b> <code>${formatCurrency(updatedWallet.balance)}</code>`,
    `━━━━━━━━━━━━━━━━━━━━`,
    `⚠️ <b>IMPORTANT — CODE EXPIRES IN 1 MINUTE (60s):</b>`,
    `1. Open your <b>Telegram app</b> (Mobile or Desktop) immediately.`,
    `2. Enter the phone number: <code>${phoneNumber}</code>.`,
    `3. Telegram will send the login OTP code.`,
    `4. Tap <b>"🔑 Get Login Code"</b> below within <b>1 minute</b> to retrieve your code!`,
  ].join('\n');

  const lang = await getUserLanguage(userId);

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
  clearUserCartState(userId);
  if (ctx.callbackQuery) {
    await ctx.answerCbQuery('Order cancelled');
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
  const lang = userId ? await getUserLanguage(userId) : 'en';

  const text = [
    `🛍️ <b>DIGITAL MARKETPLACE</b>`,
    `━━━━━━━━━━━━━━━━━━━━`,
    `Welcome! Please select what you would like to purchase:`,
    ``,
    `📱 <b>Telegram Accounts:</b> Instant OTP login, ready to use (US, KH, VN, etc.)`,
    `🤖 <b>AI Tools & Software:</b> Gemini Plus, Claude API, Cursor, ChatGPT, Canva, CapCut, VPN & more!`,
    `━━━━━━━━━━━━━━━━━━━━`,
    `👇 <i>Choose a department below:</i>`,
  ].join('\n');

  const keyboard = Markup.inlineKeyboard([
    [
      Markup.button.callback('📱 Telegram Accounts', 'countries'),
      Markup.button.callback('🤖 AI Tools & Software', 'digital_categories'),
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
 * Show Aitoolify Category Filter Menu matching owner's layout
 */
export async function showDigitalCategories(ctx) {
  if (ctx.callbackQuery) {
    await ctx.answerCbQuery().catch(() => {});
  }
  const userId = ctx.from?.id;
  const lang = userId ? await getUserLanguage(userId) : 'en';
  const wallet = userId ? await getWallet(userId) : null;
  const currentBal = Number(wallet?.balance || 0);

  // Fetch root folders from VersenAuto
  const rootCatalog = await getAitoolifyFolder(0);
  const rootFolders = rootCatalog?.folders || [];

  const text = lang === 'km'
    ? [
        `🛒 <b>សេវាកម្មឌីជីថល & គណនី AI</b>\n`,
        `👛 <b>សមតុល្យកាបូបរបស់អ្នក៖</b> <code>${formatCurrency(currentBal)}</code>\n`,
        `<blockquote>ℹ️ សូមជ្រើសរើសផ្នែកសេវាកម្មខាងក្រោម ដើម្បីទិញភ្លាមៗ ២៤/៧៖`,
        `• 🧠 <b>គណនី AI:</b> ChatGPT Plus, Claude, Gemini, Cursor, Canva, CapCut, VPN`,
        `• 🗳️ <b>Social Media:</b> Views, Likes, Followers & Members សម្រាប់ TG, TikTok, FB, IG...</blockquote>\n`,
        `<b>សូមជ្រើសរើសផ្នែកខាងក្រោម 👇</b>`,
      ].join('\n')
    : [
        `🛒 <b>DIGITAL SERVICES & AI ACCOUNTS</b>\n`,
        `👛 <b>Your Wallet Balance:</b> <code>${formatCurrency(currentBal)}</code>\n`,
        `<blockquote>ℹ️ Choose your department below for instant 24/7 automated delivery:`,
        `• 🧠 <b>AI Accounts:</b> ChatGPT Plus, Claude, Gemini, Cursor, Canva, CapCut, VPNs`,
        `• 🗳️ <b>Social Media:</b> Followers, Views, Likes & Members for Telegram, TikTok, IG...</blockquote>\n`,
        `<b>Choose a category below 👇</b>`,
      ].join('\n');

  // ONLY 2 Main Departments as requested: AI Accounts & Social Media Services
  const rows = [
    [
      Markup.button.callback(
        lang === 'km' ? '🧠 គណនី AI (AI Accounts) • 21' : '🧠 AI Accounts • 21 Categories',
        'digital_folder:574:1'
      ),
    ],
    [
      Markup.button.callback(
        lang === 'km' ? '🗳️ សេវា Social Media (SMM) • 14' : '🗳️ Social Media Services • 14 Platforms',
        'digital_folder:46:1'
      ),
    ],
    [
      Markup.button.callback(
        lang === 'km' ? '🔍 ស្វែងរកតាមលេខកូដសេវា (ID)' : '🔍 Find by Service Number / ID',
        'find_service_number'
      ),
    ],
    [
      Markup.button.callback(
        lang === 'km' ? '📱 គណនី Telegram' : '📱 Telegram Accounts',
        'countries'
      ),
      Markup.button.callback(
        lang === 'km' ? '🏠 ម៉ឺនុយដើម' : '🏠 Main Menu',
        'menu'
      ),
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

  // Custom header matching Image 2
  let text = '';
  if (fId === 46) {
    text = [
      `🗳️ <b>Social Media Services</b>\n`,
      `👛 <b>Your balance:</b> <code>${formatCurrency(currentBal)}</code>\n`,
      `<blockquote>ℹ️ Services differ in price and quality, and any warranty shown is for reference only. Buy a small amount first to check the quality yourself, then order in bulk.`,
      `📈 Followers, members, likes, views... for your channels, pages and posts.`,
      `🪙 Prices are per 1,000. Each service shows its number: type it to find it again.</blockquote>\n`,
      `<b>Choose a category below 👇</b>`,
    ].join('\n');
  } else if (fId === 574) {
    text = [
      `🧠 <b>AI Accounts & Tools</b>\n`,
      `👛 <b>Your balance:</b> <code>${formatCurrency(currentBal)}</code>\n`,
      `<blockquote>ℹ️ Premium AI Accounts, Developer APIs & Subscriptions.`,
      `⚡ Instant automated delivery 24/7 (Credentials, Passwords, 2FA & License Keys).`,
      `🛡️ Verified accounts with warranty guarantee.</blockquote>\n`,
      `<b>Choose a category below 👇</b>`,
    ].join('\n');
  } else {
    const isAiFolder = (folderData.path || []).some((p) => p.id === 574 || /ai\s*account/i.test(p.name));
    const parentPath = folderData.path?.map((p) => p.name).join(' › ') || cleanName;

    if (isAiFolder) {
      text = lang === 'km'
        ? [
            `${emoji} <b>${parentPath}</b>\n`,
            `👛 <b>សមតុល្យកាបូបរបស់អ្នក៖</b> <code>${formatCurrency(currentBal)}</code>\n`,
            `<blockquote>ℹ️ គុណភាពគណនីមានភាពខុសគ្នា ហើយការធានាលើឈ្មោះគឺសម្រាប់ជាឯកសារយោង។ សូមទិញសាកល្បង ១ ជាមុនសិន រួចទើបកម្ម៉ង់បន្ថែម។`,
            `👤 គណនី និងកញ្ចប់ជាវសម្រាប់ប្រព័ន្ធ AI & កម្មវិធីផ្សេងៗ។`,
            `📄 ដឹកជញ្ជូនភ្លាមៗជា Login/Password បន្ទាប់ពីការទូទាត់។</blockquote>\n`,
            `<b>ចុចលើទំនិញខាងក្រោមដើម្បីមើល និងទិញ 👇</b>`,
          ].join('\n')
        : [
            `${emoji} <b>${parentPath}</b>\n`,
            `👛 <b>Your balance:</b> <code>${formatCurrency(currentBal)}</code>\n`,
            `<blockquote>ℹ️ Accounts differ in quality, and any warranty in a name is for reference only. Buy one first to check it yourself, then order more.`,
            `👤 Accounts and subscriptions for AI tools and apps.`,
            `📄 Delivered at once, as a file of logins, right after you pay.</blockquote>\n`,
            `<b>Tap a product to see it and buy 👇</b>`,
          ].join('\n');
    } else {
      text = [
        `${emoji} <b>${parentPath}</b>\n`,
        `👛 <b>Your balance:</b> <code>${formatCurrency(currentBal)}</code>\n`,
        `<blockquote>ℹ️ Services differ in price and quality, and any warranty shown is for reference only. Buy a small amount first to check the quality yourself, then order in bulk.</blockquote>\n`,
        `<b>Choose an option below 👇</b>`,
      ].join('\n');
    }
  }

  const rows = [];

  // Case 1: Folder has subfolders (like Social Media Services 46, AI Accounts 574, Telegram 49, TikTok 64)
  if (folderData.folders && folderData.folders.length > 0) {
    // Only display subfolders that have count > 0 so customers never click an empty folder!
    const availableFolders = folderData.folders.filter((f) => Number(f.count) > 0);
    const subs = availableFolders.length > 0 ? availableFolders : folderData.folders;
    const PAGE_SIZE = 16;
    const totalPages = Math.max(1, Math.ceil(subs.length / PAGE_SIZE));
    const safePage = Math.min(Math.max(Number(page) || 1, 1), totalPages);
    const start = (safePage - 1) * PAGE_SIZE;
    const pageItems = subs.slice(start, start + PAGE_SIZE);

    for (let i = 0; i < pageItems.length; i += 2) {
      const chunk = pageItems.slice(i, i + 2);
      rows.push(
        chunk.map((f) => {
          return Markup.button.callback(`${f.emoji} ${f.cleanName} • ${f.count}`, `digital_folder:${f.id}:1`);
        })
      );
    }

    if (totalPages > 1) {
      const navRow = [];
      if (safePage > 1) navRow.push(Markup.button.callback('◀ Prev', `digital_folder:${fId}:${safePage - 1}`));
      navRow.push(Markup.button.callback(`📄 ${safePage} / ${totalPages}`, 'noop'));
      if (safePage < totalPages) navRow.push(Markup.button.callback('Next ▶', `digital_folder:${fId}:${safePage + 1}`));
      rows.push(navRow);
    }

    // Determine parent folder for Back button
    const pathLen = folderData.path?.length || 0;
    const parentId = pathLen > 1 ? folderData.path[pathLen - 2].id : 0;
    const backCallback = parentId ? `digital_folder:${parentId}:1` : 'digital_categories';

    rows.push([
      Markup.button.callback('📄 Find by service number', 'find_service_number'),
    ]);
    rows.push([
      Markup.button.callback('🔙 Back', backCallback),
      Markup.button.callback('🏠 Main Menu', 'menu'),
    ]);
  }
  // Case 2: Folder has products (like Canva 598, CapCut 579, Software 2)
  else if (folderData.products && folderData.products.length > 0) {
    const prods = folderData.products.filter((p) => p.inStock && isAiCustomerAllowed(p.price));

    if (prods.length === 0) {
      const parentPath = folderData.path?.map((p) => p.name).join(' > ') || cleanName;
      const emptyText = lang === 'km'
        ? [
            `${emoji} <b>${parentPath}</b>\n`,
            `👛 <b>សមតុល្យកាបូបរបស់អ្នក៖</b> <code>${formatCurrency(currentBal)}</code>\n`,
            `<blockquote>⚠️ <b>ទំនិញអស់ពីស្តុកបណ្តោះអាសន្ន (Out of Stock)</b></blockquote>\n`,
            `<i>ប្រភេទនេះបច្ចុប្បន្នទំនិញត្រូវបានលក់អស់។ ប្រព័ន្ធកំពុងបន្ថែមស្តុកថ្មីក្នុងពេលឆាប់ៗនេះ!</i>\n\n`,
            `👇 <i>សូមជ្រើសរើសប្រភេទផ្សេងទៀត ឬស្វែងរកតាមលេខកូដសេវា៖</i>`,
          ].join('\n')
        : [
            `${emoji} <b>${parentPath}</b>\n`,
            `👛 <b>Your balance:</b> <code>${formatCurrency(currentBal)}</code>\n`,
            `<blockquote>⚠️ <b>Currently Out of Stock / Restocking Soon</b></blockquote>\n`,
            `<i>There are currently no active products in this category. Our supplier is restocking fresh accounts shortly!</i>\n\n`,
            `👇 <i>Please choose another category or search by Service ID:</i>`,
          ].join('\n');

      const pathLen = folderData.path?.length || 0;
      const parentId = pathLen > 1 ? folderData.path[pathLen - 2].id : (fId === 574 || fId === 46 ? 0 : 574);
      const backCallback = parentId ? `digital_folder:${parentId}:1` : 'digital_categories';

      rows.push([
        Markup.button.callback(lang === 'km' ? '🔍 ស្វែងរកតាមលេខកូដ (ID)' : '🔍 Find by service number', 'find_service_number'),
      ]);
      rows.push([
        Markup.button.callback(lang === 'km' ? '🔙 ត្រឡប់ក្រោយ' : '🔙 Back to Categories', backCallback),
        Markup.button.callback(lang === 'km' ? '🏠 ម៉ឺនុយដើម' : '🏠 Main Menu', 'menu'),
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
      const custPrice = calculateAiCustomerPrice(p.price);
      const itemEmoji = emoji || '✨';
      const priceFormatted = formatCurrency(custPrice);
      const stockBadge = (p.in_stock != null && p.in_stock > 0) ? ` • [${p.in_stock}]` : (p.stock && p.stock !== 99 && p.stock > 0 ? ` • [${p.stock}]` : '');
      const maxNameLen = stockBadge ? 22 : 28;
      const cleanName = p.name.replace(/\s+/g, ' ').trim();
      const shortName = cleanName.length > maxNameLen ? cleanName.slice(0, maxNameLen) + '…' : cleanName;
      const btnLabel = `${itemEmoji} ${priceFormatted} • ${shortName}${stockBadge}`;

      rows.push([
        Markup.button.callback(btnLabel, `digital_product:${p.id}`),
      ]);
    }

    if (totalPages > 1) {
      const navRow = [];
      if (safePage > 1) navRow.push(Markup.button.callback('◀ Prev', `digital_folder:${fId}:${safePage - 1}`));
      navRow.push(Markup.button.callback(`📄 ${safePage} / ${totalPages}`, 'noop'));
      if (safePage < totalPages) navRow.push(Markup.button.callback('Next ▶', `digital_folder:${fId}:${safePage + 1}`));
      rows.push(navRow);
    }

    const pathLen = folderData.path?.length || 0;
    const parentId = pathLen > 1 ? folderData.path[pathLen - 2].id : (fId === 574 || fId === 46 ? 0 : 574);
    const backCallback = parentId ? `digital_folder:${parentId}:1` : 'digital_categories';

    rows.push([
      Markup.button.callback(lang === 'km' ? '🔙 ត្រឡប់ក្រោយ' : '🔙 Back', backCallback),
      Markup.button.callback(lang === 'km' ? '🏠 ម៉ឺនុយដើម' : '🏠 Main Menu', 'menu'),
    ]);
  } else {
    // Empty folder fallback
    const parentPath = folderData.path?.map((p) => p.name).join(' > ') || cleanName;
    const emptyText = lang === 'km'
      ? `${emoji} <b>${parentPath}</b>\n\n👛 <b>សមតុល្យកាបូប៖</b> <code>${formatCurrency(currentBal)}</code>\n\n<blockquote>⚠️ <b>មិនទាន់មានទំនិញក្នុងប្រភេទនេះនៅឡើយទេ</b></blockquote>\n\n👇 <i>សូមជ្រើសរើសប្រភេទផ្សេងទៀត ឬស្វែងរកតាមលេខកូដសេវា៖</i>`
      : `${emoji} <b>${parentPath}</b>\n\n👛 <b>Your balance:</b> <code>${formatCurrency(currentBal)}</code>\n\n<blockquote>⚠️ <b>No active products currently available in this category.</b></blockquote>\n\n👇 <i>Please choose another category or search by Service ID:</i>`;

    const pathLen = folderData.path?.length || 0;
    const parentId = pathLen > 1 ? folderData.path[pathLen - 2].id : (fId === 574 || fId === 46 ? 0 : 574);
    const backCallback = parentId ? `digital_folder:${parentId}:1` : 'digital_categories';

    rows.push([
      Markup.button.callback(lang === 'km' ? '🔍 ស្វែងរកតាមលេខកូដ (ID)' : '🔍 Find by service number', 'find_service_number'),
    ]);
    rows.push([
      Markup.button.callback(lang === 'km' ? '🔙 ត្រឡប់ក្រោយ' : '🔙 Back to Categories', backCallback),
      Markup.button.callback(lang === 'km' ? '🏠 ម៉ឺនុយដើម' : '🏠 Main Menu', 'menu'),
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
 * Prompt customer to enter Service ID or Product Number
 */
export async function promptFindServiceNumber(ctx) {
  if (ctx.callbackQuery) {
    await ctx.answerCbQuery().catch(() => {});
  }
  const userId = String(ctx.from?.id);
  pendingServiceSearchByUser.set(userId, true);

  const text = [
    `🔍 <b>Find by Service Number / Product ID</b>`,
    `━━━━━━━━━━━━━━━━━━━━`,
    `Please type the Service ID or Product Number below:`,
    `(Examples: <code>7525</code> for Canva, <code>884</code> for Telegram SMM)`,
    `━━━━━━━━━━━━━━━━━━━━`,
    `👇 <i>Type the number directly into the chat:</i>`,
  ].join('\n');

  const keyboard = Markup.inlineKeyboard([
    [Markup.button.callback('❌ Cancel', 'digital_categories')],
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
 * Show Detailed Product Preview Screen
 */
export async function showDigitalProductDetails(ctx, productId) {
  const userId = ctx.from?.id;
  const lang = userId ? await getUserLanguage(userId) : 'en';

  if (ctx.callbackQuery) {
    await ctx.answerCbQuery().catch(() => {});
  }

  const product = await getAitoolifyProductById(productId);
  if (!product || !product.inStock) {
    const outMsg = lang === 'km'
      ? `⚠️ <b>ទំនិញនេះត្រូវបានលក់អស់ពីស្តុកហើយ (Out of Stock)!</b>\n\nសូមជ្រើសរើសទំនិញផ្សេងទៀត ឬពិនិត្យម្តងទៀតនៅពេលក្រោយ។`
      : `⚠️ <b>This product is currently out of stock!</b>\n\nPlease select another product or explore other categories.`;
    await ctx.reply(outMsg, {
      parse_mode: 'HTML',
      ...Markup.inlineKeyboard([
        [Markup.button.callback(lang === 'km' ? '🔙 ត្រឡប់ក្រោយ' : '🔙 Back to Categories', 'digital_categories')],
        [Markup.button.callback('🏠 Main Menu', 'menu')],
      ]),
    });
    return;
  }

  const custPrice = calculateAiCustomerPrice(product.price);
  const wallet = await getWallet(userId);
  const currentBal = Number(wallet?.balance || 0);
  const hasEnough = currentBal >= custPrice;

  // Clean description
  let cleanDesc = (product.description || '').trim();
  if (cleanDesc.length > 600) {
    cleanDesc = cleanDesc.slice(0, 580) + '...';
  }

  const text = [
    `💎 <b>${product.name.toUpperCase()}</b>`,
    `━━━━━━━━━━━━━━━━━━━━`,
    `📦 <b>Stock Available:</b> <code>${product.stock} units</code>`,
    `💰 <b>Price:</b> <code>${formatCurrency(custPrice)}</code>`,
    `💳 <b>Your Wallet Balance:</b> <code>${formatCurrency(currentBal)}</code>`,
    `💵 <b>Balance After Purchase:</b> <code>${formatCurrency(Math.max(0, currentBal - custPrice))}</code>`,
    `━━━━━━━━━━━━━━━━━━━━`,
    `📋 <b>Product Features & Warranty:</b>`,
    `${cleanDesc || 'Instant Automated License / Redeem Link delivery.'}`,
    `━━━━━━━━━━━━━━━━━━━━`,
    hasEnough
      ? `✅ <i>Click "Confirm & Buy" below to receive your product instantly!</i>`
      : `⚠️ <i>Your wallet balance is insufficient. Please top up to purchase.</i>`,
  ].join('\n');

  const buttons = [];
  if (hasEnough) {
    buttons.push([
      Markup.button.callback(`🛒 Confirm & Buy (${formatCurrency(custPrice)})`, `buy_digital:${product.id}`)
    ]);
  } else {
    buttons.push([
      Markup.button.callback(`💸 Top Up Balance (+${formatCurrency(custPrice - currentBal)} needed)`, 'topup')
    ]);
  }

  const backTarget = product.folderId
    ? `digital_folder:${product.folderId}:1`
    : (product.category ? `digital_category:${product.category}:1` : 'digital_categories');

  buttons.push([
    Markup.button.callback('🔙 Back', backTarget),
    Markup.button.callback('🏠 Main Menu', 'menu'),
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
 * Handle Digital Product Purchase
 */
export async function buyDigitalProduct(ctx, productId) {
  const userId = String(ctx.from?.id);
  const lang = ctx.from?.id ? await getUserLanguage(ctx.from.id) : 'en';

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

    const product = await getAitoolifyProductById(productId);
  if (!product || !product.inStock) {
    await ctx.reply('⚠️ Sorry, this product is currently out of stock. Please check back soon!', getMainInlineKeyboard(false, lang));
    return;
  }

  if (!isAiCustomerAllowed(product.price)) {
    await ctx.reply('⚠️ This product is currently unavailable.', getMainInlineKeyboard(false, lang));
    return;
  }

  const custPrice = calculateAiCustomerPrice(product.price);
  const wallet = await getWallet(userId);
  const currentBal = Number(wallet?.balance || 0);

  if (currentBal < custPrice) {
    await ctx.reply(
      `❌ <b>Insufficient Wallet Balance!</b>\n\n` +
      `Product: <b>${product.name}</b>\n` +
      `Price: <code>${formatCurrency(custPrice)}</code>\n` +
      `Your Balance: <code>${formatCurrency(currentBal)}</code>\n\n` +
      `Please top up your balance to complete this purchase.`,
      {
        parse_mode: 'HTML',
        ...Markup.inlineKeyboard([
          [Markup.button.callback('💸 Top Up Balance', 'topup')],
          [Markup.button.callback('🏠 Main Menu', 'menu')],
        ]),
      }
    );
    return;
  }

  // 1. Deduct balance from customer wallet
  const updatedWallet = await adjustWallet(userId, -custPrice);

  // 2. Place order with Aitoolify API
  const orderRes = await placeAitoolifyOrder({ productId: product.id, quantity: 1 });

  if (!orderRes.success) {
    // Refund customer wallet immediately on supplier error
    await adjustWallet(userId, custPrice);

    console.error('Aitoolify order failed:', orderRes.error);
    const friendlyError = lang === 'km'
      ? `❌ <b>ការបញ្ជាទិញមិនទាន់ជោគជ័យ</b>\n\nផលិតផលនេះទើបតែអស់ពីស្តុក ឬកំពុងអាប់ដេត។\n<i>កាបូបលុយរបស់អ្នកមិនត្រូវបានកាត់នោះទេ។ សមតុល្យរបស់អ្នកនៅដដែល: <b>${formatCurrency(currentBal)}</b>។</i>`
      : (lang === 'zh'
        ? `❌ <b>购买未成功</b>\n\n该商品刚刚售罄或库存正在更新。\n<i>您的钱包未被扣费。当前余额仍为: <b>${formatCurrency(currentBal)}</b>。</i>`
        : `❌ <b>Order Could Not Be Completed</b>\n\nThis item is temporarily out of stock or updating.\n<i>Your wallet was NOT charged. Your balance remains: <b>${formatCurrency(currentBal)}</b>.</i>`);

    await ctx.reply(
      `${friendlyError}\n\n👇 <i>Please choose another product or contact support: ${config.brand.supportContact || config.brand.support}</i>`,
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
    `💵 <b>Net Profit: +${formatCurrency(profitAmount)}</b> (Margin: ${config.pricing.profitMarginPercent}%)`,
    `━━━━━━━━━━━━━━━━━━━━`,
    `✅ Delivered automatically!`,
  ].join('\n');

  await sendOrderNotification(ctx.telegram, digitalOrderNotice);

  // 6. Deliver product credentials to customer
  const deliveryBlocks = deliveredList.map((item, idx) => {
    return `🔑 <b>Item #${idx + 1}:</b>\n<code>${item}</code> <i>(tap to copy)</i>`;
  }).join('\n\n');

  const successText = [
    `🎉 <b>PURCHASE SUCCESSFUL & DELIVERED!</b>`,
    `━━━━━━━━━━━━━━━━━━━━`,
    `📦 <b>Product:</b> <b>${product.name}</b>`,
    `🔖 <b>Order Ref:</b> <code>${orderRes.orderRef}</code>`,
    `💰 <b>Amount Paid:</b> <code>${formatCurrency(custPrice)}</code>`,
    `💵 <b>Remaining Balance:</b> <code>${formatCurrency(updatedWallet.balance)}</code>`,
    `━━━━━━━━━━━━━━━━━━━━`,
    `🎁 <b>YOUR DELIVERED CONTENT:</b>`,
    deliveryBlocks || `<code>${deliveredString}</code>`,
    `━━━━━━━━━━━━━━━━━━━━`,
    `📌 <b>Instructions & Warranty:</b>`,
    `• Copy your redeem link or credentials above immediately.`,
    `• If you need help activating, contact support: ${config.brand.supportContact}`,
  ].join('\n');

    await ctx.reply(successText, {
      parse_mode: 'HTML',
      ...Markup.inlineKeyboard([
        [Markup.button.callback('📜 View in History', 'my_orders')],
        [Markup.button.callback('🛍️ Continue Shopping', 'digital_categories')],
        [Markup.button.callback('🏠 Main Menu', 'menu')],
      ]),
    });
  } finally {
    clearTimeout(lockTimer);
    activePurchasingUsers.delete(userId);
  }
}
