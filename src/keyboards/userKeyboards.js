/**
 * ------------------------------------------------------------------
 * ⌨️ CUSTOMER KEYBOARDS (src/keyboards/userKeyboards.js)
 * ------------------------------------------------------------------
 * Purpose:
 *  - Persistent bottom reply buttons (Buy, Wallet, Login Code, etc.).
 *  - Country catalog pagination buttons with ISO codes & stock counts.
 *  - Purchase confirmation and top-up preset keyboards.
 *
 * 👉 Edit this file to customize:
 *  - Button labels, icons, layout, and customer navigation menus.
 * ------------------------------------------------------------------
 */

import { Markup } from 'telegraf';
import { config } from '../config/config.js';
import { getCountryFlag, getCountryShortCode, formatCurrency, calculateCustomerPrice } from '../utils/formatters.js';
import {
  t,
  getLanguageKeyboard,
  getFirstTimeLanguageKeyboard,
  getLocalizedPersistentReplyKeyboard,
  getLocalizedMainInlineKeyboard,
  getLocalizedTopUpAmountKeyboard,
  getLocalizedTopUpPaymentKeyboard,
  getLocalizedAwaitingTaxIdKeyboard,
} from '../utils/i18n.js';

export {
  getLanguageKeyboard,
  getFirstTimeLanguageKeyboard,
  getLocalizedPersistentReplyKeyboard,
  getLocalizedMainInlineKeyboard,
  getLocalizedTopUpAmountKeyboard,
  getLocalizedTopUpPaymentKeyboard,
  getLocalizedAwaitingTaxIdKeyboard,
};

/**
 * Persistent bottom reply keyboard for easy navigation
 */
export function getPersistentReplyKeyboard(lang = 'en', isAdmin = false) {
  return getLocalizedPersistentReplyKeyboard(lang, isAdmin);
}

/**
 * Inline Main Store Menu
 */
export function getMainInlineKeyboard(isAdmin = false, lang = 'en') {
  return getLocalizedMainInlineKeyboard(lang, isAdmin);
}

/**
 * Country Pagination Keyboard
 */
export function getCountriesPaginationKeyboard(countriesList, currentPage = 1, pageSize = 20) {
  const totalPages = Math.max(1, Math.ceil(countriesList.length / pageSize));
  const safePage = Math.min(Math.max(Number(currentPage) || 1, 1), totalPages);
  const start = (safePage - 1) * pageSize;
  const pageItems = countriesList.slice(start, start + pageSize);

  const rows = [];
  for (let i = 0; i < pageItems.length; i += 2) {
    const chunk = pageItems.slice(i, i + 2);
    rows.push(
      chunk.map(([code, country]) => {
        const shortCode = getCountryShortCode(code, country.name);
        const flag = getCountryFlag(shortCode);
        const price = calculateCustomerPrice(country.price);
        const displayPrice = formatCurrency(price);
        const rawStock = country.qty ?? country.count ?? country.stock ?? country.quantity;
        const stockNum = Number.isFinite(Number(rawStock)) ? Number(rawStock) : null;
        const stockLabel = stockNum !== null ? ` (${stockNum})` : '';
        return Markup.button.callback(
          `${flag} ${shortCode} • ${displayPrice}${stockLabel}`,
          `country:${code}`
        );
      })
    );
  }

  // Navigation row
  const navRow = [];
  if (safePage > 1) {
    navRow.push(Markup.button.callback('◀ Prev', `countries_page:${safePage - 1}`));
  }
  navRow.push(Markup.button.callback(`📄 ${safePage} / ${totalPages}`, `noop`));
  if (safePage < totalPages) {
    navRow.push(Markup.button.callback('Next ▶', `countries_page:${safePage + 1}`));
  }
  rows.push(navRow);

  // Bottom controls
  rows.push([
    Markup.button.callback('🔄 Refresh', 'countries'),
    Markup.button.callback('🏠 Main Menu', 'menu'),
  ]);

  return Markup.inlineKeyboard(rows);
}

/**
 * Purchase Confirmation Keyboard
 */
export function getPurchaseConfirmKeyboard(countryCode) {
  return Markup.inlineKeyboard([
    [Markup.button.callback('✅ Confirm & Get Account', `confirm_purchase:${countryCode}`)],
    [
      Markup.button.callback('⬅️ Back to Countries', 'countries'),
      Markup.button.callback('❌ Cancel', 'cancel_purchase'),
    ],
  ]);
}

/**
 * Active Account Result Keyboard
 * Displays ONLY the single action button: "🔑 Get Login Code"
 * to keep customer focused on retrieving their OTP within the 60-second limit.
 */
export function getActiveNumberKeyboard(lang = 'en') {
  const label = t(lang, 'btn_get_code') || '🔑 Get Login Code';
  return Markup.inlineKeyboard([
    [Markup.button.callback(label, 'get_code')],
  ]);
}

/**
 * Modern Top-Up Amount Selection Keyboard
 */
export function getTopUpAmountKeyboard(lang = 'en') {
  return getLocalizedTopUpAmountKeyboard(lang);
}

/**
 * Top-Up Payment Screen Keyboard (shows "I Have Paid" button)
 */
export function getTopUpPaymentKeyboard(method = 'ABA', amount = 0, lang = 'en') {
  return getLocalizedTopUpPaymentKeyboard(lang, method, amount);
}

/**
 * Top-Up Awaiting Tax ID Keyboard
 */
export function getAwaitingTaxIdKeyboard(lang = 'en') {
  return getLocalizedAwaitingTaxIdKeyboard(lang);
}

/**
 * Modern Unified Top-Up Keyboard (backward compatible)
 */
export function getTopUpKeyboard(activeMethod = 'ABA') {
  return getTopUpAmountKeyboard();
}

export function getDepositMethodKeyboard() {
  return getTopUpAmountKeyboard();
}

export function getDepositConfirmKeyboard(method, amount = 0) {
  return getTopUpPaymentKeyboard(method, amount);
}

/**
 * "How It Works" Tutorial Keyboard
 */
export function getHowItWorksKeyboard() {
  return Markup.inlineKeyboard([
    [
      Markup.button.callback('1️⃣ Top Up Wallet', 'guide_step:1'),
      Markup.button.callback('2️⃣ Pick Country', 'guide_step:2'),
    ],
    [
      Markup.button.callback('3️⃣ Login on Telegram', 'guide_step:3'),
      Markup.button.callback('4️⃣ Get Login Code', 'guide_step:4'),
    ],
    [
      Markup.button.callback('📱 Buy Telegram Account', 'countries'),
      Markup.button.callback('🏠 Main Menu', 'menu'),
    ],
  ]);
}

/**
 * Support & FAQ Keyboard
 */
export function getSupportKeyboard() {
  return Markup.inlineKeyboard([
    [
      Markup.button.callback('❓ How to log in to Telegram?', 'faq_duration'),
      Markup.button.callback('❓ What if code doesn\'t arrive?', 'faq_nosms'),
    ],
    [
      Markup.button.callback('❓ How to top up wallet?', 'faq_topup'),
      Markup.button.callback('📖 Full Guide', 'how_it_works'),
    ],
    [Markup.button.callback('🏠 Main Menu', 'menu')],
  ]);
}

/**
 * Generic Back to Main Menu Button
 */
export function getBackToMenuKeyboard() {
  return Markup.inlineKeyboard([
    [Markup.button.callback('🏠 Main Menu', 'menu')],
  ]);
}
