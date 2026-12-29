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
export function getCountriesPaginationKeyboard(countriesList, currentPage = 1, pageSize = 20, lang = 'en') {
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
    navRow.push(Markup.button.callback(t(lang, 'btn_prev'), `countries_page:${safePage - 1}`));
  }
  navRow.push(Markup.button.callback(`📄 ${safePage} / ${totalPages}`, `noop`));
  if (safePage < totalPages) {
    navRow.push(Markup.button.callback(t(lang, 'btn_next'), `countries_page:${safePage + 1}`));
  }
  rows.push(navRow);

  // Search country button at the bottom (above Refresh / Main Menu)
  rows.push([
    Markup.button.callback(t(lang, 'btn_search_country'), 'search_country'),
  ]);

  // Bottom controls
  rows.push([
    Markup.button.callback(t(lang, 'btn_refresh'), 'countries'),
    Markup.button.callback(t(lang, 'btn_menu'), 'menu'),
  ]);

  return Markup.inlineKeyboard(rows);
}

/**
 * Purchase Confirmation Keyboard
 */
export function getPurchaseConfirmKeyboard(countryCode, lang = 'en') {
  return Markup.inlineKeyboard([
    [Markup.button.callback(t(lang, 'btn_confirm_account'), `confirm_purchase:${countryCode}`)],
    [
      Markup.button.callback(t(lang, 'btn_back_countries'), 'countries'),
      Markup.button.callback(t(lang, 'btn_cancel'), 'cancel_purchase'),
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
export function getHowItWorksKeyboard(lang = 'en') {
  const steps = lang === 'km'
    ? ['1️⃣ បញ្ចូលលុយ', '2️⃣ រើសប្រទេស', '3️⃣ Login Telegram', '4️⃣ យកកូដ OTP']
    : (lang === 'zh'
      ? ['1️⃣ 充值余额', '2️⃣ 选择国家', '3️⃣ 登录账号', '4️⃣ 获取验证码']
      : ['1️⃣ Top Up Wallet', '2️⃣ Pick Country', '3️⃣ Login Telegram', '4️⃣ Get Login Code']);

  return Markup.inlineKeyboard([
    [
      Markup.button.callback(steps[0], 'guide_step:1'),
      Markup.button.callback(steps[1], 'guide_step:2'),
    ],
    [
      Markup.button.callback(steps[2], 'guide_step:3'),
      Markup.button.callback(steps[3], 'guide_step:4'),
    ],
    [
      Markup.button.callback(t(lang, 'btn_buy_tg'), 'countries'),
      Markup.button.callback(t(lang, 'btn_menu'), 'menu'),
    ],
  ]);
}

/**
 * Support & FAQ Keyboard
 */
export function getSupportKeyboard(lang = 'en') {
  const q1 = lang === 'km' ? '❓ របៀប Login Telegram?' : (lang === 'zh' ? '❓ 如何登录账号?' : '❓ How to log in?');
  const q2 = lang === 'km' ? '❓ បើអត់ទទួលកូដ OTP?' : (lang === 'zh' ? '❓ 收不到验证码怎么办?' : '❓ No OTP code?');
  const q3 = lang === 'km' ? '❓ របៀបបញ្ចូលលុយ?' : (lang === 'zh' ? '❓ 如何充值余额?' : '❓ How to top up?');
  const guide = lang === 'km' ? '📖 ការណែនាំពេញ' : (lang === 'zh' ? '📖 完整教程' : '📖 Full Guide');

  return Markup.inlineKeyboard([
    [
      Markup.button.callback(q1, 'faq_duration'),
      Markup.button.callback(q2, 'faq_nosms'),
    ],
    [
      Markup.button.callback(q3, 'faq_topup'),
      Markup.button.callback(guide, 'how_it_works'),
    ],
    [Markup.button.callback(t(lang, 'btn_menu'), 'menu')],
  ]);
}

/**
 * Generic Back to Main Menu Button
 */
export function getBackToMenuKeyboard(lang = 'en') {
  return Markup.inlineKeyboard([
    [Markup.button.callback(t(lang, 'btn_menu'), 'menu')],
  ]);
}
