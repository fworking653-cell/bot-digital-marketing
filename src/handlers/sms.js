/**
 * ------------------------------------------------------------------
 * 🔑 TELEGRAM LOGIN OTP CODE HANDLER (src/handlers/sms.js)
 * ------------------------------------------------------------------
 * Purpose:
 *  - Fetches Telegram login verification codes from supplier API.
 *  - Enforces the 1-minute (60 seconds) login expiration notice.
 *  - Delivers 1-tap copyable monospaced login codes.
 *
 * 👉 Edit this file to customize:
 *  - Login code message formatting and instructions.
 * ------------------------------------------------------------------
 */

import { Markup } from 'telegraf';
import { config } from '../config/config.js';
import { getRecentOrderForUser, getUserLanguage, saveTelegramOtpToOrder } from '../db/index.js';
import { fetchSmsVerificationCode } from '../services/tglion.js';
import { activeNumbers } from '../utils/state.js';
import { t } from '../utils/i18n.js';
import { getCountryFlag, getCountryShortCode, escapeHtml } from '../utils/formatters.js';
import { sendOrderNotification } from '../utils/notifications.js';
import { getMainInlineKeyboard } from '../keyboards/userKeyboards.js';

// Prevent parallel Refresh races and preserve already-delivered OTPs per phone number
const activeOtpChecks = new Set();
export const deliveredOtpCache = new Map();

/**
 * Builds the "🔁 Buy Again" button targeting the exact country of the user's recent Telegram order
 */
export function buildBuyAgainButton(recentOrder, lang = 'en') {
  const hasCountry = recentOrder && recentOrder.country_code && !['AI', 'SMM'].includes(recentOrder.country_code);
  const callbackData = hasCountry ? `country:${recentOrder.country_code}` : 'countries';
  let suffix = '';
  if (hasCountry) {
    const shortCode = getCountryShortCode(recentOrder.country_code, recentOrder.country_name);
    const flag = getCountryFlag(shortCode);
    suffix = ` (${flag} ${shortCode})`;
  }
  const label = lang === 'km'
    ? `🔁 ទិញម្តងទៀត${suffix}`
    : (lang === 'zh' ? `🔁 再次购买${suffix}` : `🔁 Buy Again${suffix}`);
  return Markup.button.callback(label, callbackData);
}

/**
 * Handle Telegram Login Code Retrieval
 */
export async function fetchSmsCode(ctx, options = null) {
  const userId = String(ctx.from.id);
  const lang = await getUserLanguage(ctx.from.id);

  if (activeOtpChecks.has(userId)) {
    if (ctx.callbackQuery) {
      await ctx.answerCbQuery('⏳ Checking for code...').catch(() => {});
    }
    return;
  }

  activeOtpChecks.add(userId);
  const lockTimer = setTimeout(() => activeOtpChecks.delete(userId), 10000);

  try {
    let phoneNumber = activeNumbers.get(userId);
    const recent = await getRecentOrderForUser(ctx.from.id);

    // If not in active memory, check recent order from database
    if (!phoneNumber && recent && recent.phone_number) {
      phoneNumber = recent.phone_number;
    }

    if (!phoneNumber) {
      if (ctx.callbackQuery) await ctx.answerCbQuery().catch(() => {});
      const noAccountMsg = lang === 'km'
        ? 'ℹ️ <b>មិនមានគណនី Telegram សកម្មឡើយ។</b>\n\nសូមជ្រើសរើសទិញគណនី Telegram ពីតារាងផលិតផលជាមុនសិន។'
        : (lang === 'zh' ? 'ℹ️ <b>未查找到当前处于活动状态的 Telegram 账号。</b>\n\n请先在商城中选购 Telegram 账号。' : 'ℹ️ <b>No active Telegram Account found.</b>\n\nPlease purchase a Telegram Account from the catalog first.');

      await ctx.reply(noAccountMsg, {
        parse_mode: 'HTML',
        ...getMainInlineKeyboard(false, lang),
      });
      return;
    }

    // Answer callback query cleanly ONCE at the start (ignore timeout errors)
    if (ctx.callbackQuery) {
      await ctx.answerCbQuery(
        lang === 'km' ? 'កំពុងឆែកកូដ Telegram...' : (lang === 'zh' ? '正在查询验证码...' : 'Checking for Telegram code...')
      ).catch(() => {});
    }

    const customFetcher = options && typeof options === 'object' && typeof options.fetcher === 'function'
      ? options.fetcher
      : null;
    const fetcher = customFetcher || fetchSmsVerificationCode;
    let result = await fetcher(phoneNumber);
    if (!result || typeof result !== 'object') {
      result = { status: 'error', message: 'Empty response from SMS provider' };
    }

    // If provider returned no code, check if we already delivered an OTP for this exact phone number
    // so rapid double-taps on Refresh NEVER overwrite a delivered code back to "No code"!
    if ((result.status !== 'ok' || !result.code) && deliveredOtpCache.has(String(phoneNumber))) {
      const cachedOtp = deliveredOtpCache.get(String(phoneNumber));
      result = {
        status: 'ok',
        code: cachedOtp.code,
        pass: cachedOtp.pass,
        fromCache: true,
      };
    } else if ((result.status !== 'ok' || !result.code) && recent && String(recent.phone_number) === String(phoneNumber) && recent.delivered_data && recent.delivered_data.includes('OTP:')) {
      const otpMatch = recent.delivered_data.match(/OTP:\s*([^\s|]+)/);
      const passMatch = recent.delivered_data.match(/2FA:\s*(.+)$/);
      if (otpMatch) {
        result = {
          status: 'ok',
          code: otpMatch[1].trim(),
          pass: passMatch ? passMatch[1].trim() : null,
          fromCache: true,
        };
      }
    }

    if (result.status !== 'ok' || !result.code) {
      const rawMsg = escapeHtml(result.message || result.raw || (lang === 'km' ? 'កំពុងរង់ចាំកូដពីប្រព័ន្ធ...' : (lang === 'zh' ? '正在等待系统接收验证码...' : 'Waiting for Telegram code from provider...')));
      const checkedTime = new Date().toLocaleTimeString('en-GB', { hour12: false });
      const checkedLabel = lang === 'km' ? 'បានឆែកនៅម៉ោង' : (lang === 'zh' ? '检查时间' : 'Checked');

      // While waiting for OTP code, show ONLY Refresh so user cannot accidentally tap Buy Account or Main Menu and lose their screen!
      const waitingKeyboard = Markup.inlineKeyboard([
        [Markup.button.callback(t(lang, 'btn_refresh'), 'get_code')],
      ]);

      const waitingText = [
        `<b>${t(lang, 'waiting_otp_title')}</b>`,
        '',
        `📱 <b>${t(lang, 'account_phone')}:</b> <code>${escapeHtml(phoneNumber)}</code>`,
        `ℹ️ <b>Status:</b> ${rawMsg}`,
        `🕒 <b>${checkedLabel}:</b> <code>${checkedTime}</code>`,
        '',
        `<b>${t(lang, 'otp_time_limit')}</b>`,
        `${t(lang, 'otp_limit_desc')}`,
      ].join('\n');

      if (ctx.callbackQuery) {
        try {
          await ctx.editMessageText(waitingText, {
            parse_mode: 'HTML',
            ...waitingKeyboard,
          });
          return;
        } catch (editErr) {
          const errDesc = editErr?.message || editErr?.response?.description || '';
          if (errDesc.includes('message is not modified')) {
            return;
          }
          console.warn(`editMessageText failed for OTP waiting status to user ${userId}, falling back to reply:`, errDesc);
        }
      }

      await ctx.reply(waitingText, {
        parse_mode: 'HTML',
        ...waitingKeyboard,
      });
      return;
    }

    // Code received successfully!
    const code = String(result.code).trim();
    const rawPass = result.pass ?? result.password ?? result.twofa ?? null;
    const pass = rawPass ? String(rawPass).trim() : null;
    const rawPhone = String(phoneNumber).trim();
    const displayPhone = /^\d+$/.test(rawPhone) ? `+${rawPhone}` : rawPhone;

    // Cache immediately & persist to DB so it can never be lost or overwritten by "No code"
    deliveredOtpCache.set(String(phoneNumber), { code, pass, receivedAt: Date.now() });
    await saveTelegramOtpToOrder(ctx.from.id, phoneNumber, code, pass);

    const safePhone = escapeHtml(displayPhone);
    const safeCode = escapeHtml(code);
    const safePass = pass ? escapeHtml(pass) : null;

    const isMatchingOrder = recent && String(recent.phone_number) === String(phoneNumber);
    const orderCountryFlag = isMatchingOrder && recent.country_code && !['AI', 'SMM'].includes(recent.country_code)
      ? `${getCountryFlag(getCountryShortCode(recent.country_code, recent.country_name))} ${escapeHtml(getCountryShortCode(recent.country_code, recent.country_name))}`
      : '';
    const orderPrice = isMatchingOrder && recent.price && Number.isFinite(Number(recent.price))
      ? `${Number(recent.price).toFixed(2)} USD`
      : '';
    const orderIdLine = isMatchingOrder && recent.id ? `<u><b>OrderID:</b></u> <code>${recent.id}</code> ✅` : '';

    const quickEnterMsg = lang === 'km'
      ? '⚡ <b>រហ័សឡើង!</b> សូមយកកូដនេះទៅបញ្ចូលក្នុង Telegram ក្នុងរង្វង់ <b>១ នាទី</b>!'
      : (lang === 'zh'
        ? '⚡ <b>请尽快操作！</b> 请在 <b>1 分钟内</b> 输入验证码完成登录！'
        : '⚡ <b>Quick!</b> Enter this code in Telegram within <b>1 minute</b>!');

    const successText = [
      orderIdLine,
      orderCountryFlag ? `<b>Country:</b> ${orderCountryFlag}` : '',
      `<b>Number:</b> <code>${safePhone}</code>`,
      orderPrice ? `<b>Price:</b> ${orderPrice}` : '',
      `<b>Code:</b> <code>${safeCode}</code> 💚`,
      safePass ? `<b>Pass:</b> <code>${safePass}</code>` : '',
      '',
      quickEnterMsg,
    ].filter(Boolean).join('\n');

    // Clean TG-Lion style tap-to-copy summary bubble (matches reference screenshot)
    const copyCardText = [
      `✅ <u><b>NUMBER :</b></u> <code>${safePhone}</code>`,
      `💬 <u><b>CODE :</b></u> <code>${safeCode}</code>`,
      safePass ? `💬 <u><b>PASS :</b></u> <code>${safePass}</code>` : '',
    ].filter(Boolean).join('\n');

    const actionKeyboard = Markup.inlineKeyboard([
      [
        Markup.button.callback(t(lang, 'btn_refresh'), 'get_code'),
        buildBuyAgainButton(recent, lang),
      ],
      [Markup.button.callback(t(lang, 'btn_menu'), 'menu')],
    ]);

    // 1. ALWAYS deliver to the customer FIRST (with guaranteed fallback if editMessageText or HTML fails)
    let deliveredToCustomer = false;
    if (ctx.callbackQuery) {
      try {
        await ctx.editMessageText(successText, {
          parse_mode: 'HTML',
          ...actionKeyboard,
        });
        deliveredToCustomer = true;
      } catch (editErr) {
        const errDesc = editErr?.message || editErr?.response?.description || '';
        if (errDesc.includes('message is not modified')) {
          deliveredToCustomer = true;
        } else {
          console.warn(`editMessageText failed for OTP to user ${userId}, falling back to reply:`, errDesc);
        }
      }
    }

    if (!deliveredToCustomer) {
      try {
        await ctx.reply(successText, {
          parse_mode: 'HTML',
          ...actionKeyboard,
        });
        deliveredToCustomer = true;
      } catch (replyErr) {
        console.error(`HTML reply failed for OTP to user ${userId}, sending plain text fallback:`, replyErr?.message);
        const plainText = `NUMBER : ${displayPhone}\nCODE : ${code}${pass ? `\nPASS : ${pass}` : ''}`;
        await ctx.reply(plainText, { ...actionKeyboard });
        deliveredToCustomer = true;
      }
    }

    // Send the clean tap-to-copy bubble right after on fresh live code delivery (no duplicate spam on Refresh)
    if (!result.fromCache) {
      await ctx.reply(copyCardText, { parse_mode: 'HTML' }).catch(() => {});
    }

    // 2. Only notify Order Channel if this is a fresh live fetch (avoid duplicate channel spam when user re-taps Refresh)
    if (!result.fromCache) {
      const codeNotice = [
        `🔐 <b>Telegram Login Code Delivered</b>`,
        `User: @${escapeHtml(ctx.from.username || 'unknown')} (<code>${ctx.from.id}</code>)`,
        `Phone: <code>${safePhone}</code>`,
        `Code: <code>${safeCode}</code>`,
        safePass ? `2FA: <code>${safePass}</code>` : '',
      ].filter(Boolean).join('\n');

      await sendOrderNotification(ctx.telegram, codeNotice);
    }
  } catch (err) {
    console.error(`❌ Error fetching SMS code for user ${userId}:`, err?.message || err);
    const retryText = lang === 'km'
      ? '⚠️ <b>ការតភ្ជាប់ទៅប្រព័ន្ធ OTP មានការយឺតយ៉ាវ។</b>\n\nសូមចុចប៊ូតុង <b>«🔄 ពិនិត្យឡើងវិញ»</b> ខាងក្រោមម្តងទៀត!'
      : (lang === 'zh'
        ? '⚠️ <b>查询验证码连接暂时超时。</b>\n\n请点击下方 <b>「🔄 刷新重试」</b> 按钮再试一次！'
        : '⚠️ <b>Temporary connection delay checking OTP code.</b>\n\nPlease tap <b>"🔄 Refresh"</b> below to retry immediately!');
    await ctx.reply(retryText, {
      parse_mode: 'HTML',
      ...Markup.inlineKeyboard([[Markup.button.callback(t(lang, 'btn_refresh'), 'get_code')]]),
    }).catch(() => {});
  } finally {
    clearTimeout(lockTimer);
    activeOtpChecks.delete(userId);
  }
}
