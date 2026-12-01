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
import { getRecentOrderForUser, getUserLanguage } from '../db/index.js';
import { fetchSmsVerificationCode } from '../services/tglion.js';
import { activeNumbers } from '../utils/state.js';
import { t } from '../utils/i18n.js';
import { getCountryFlag, getCountryShortCode } from '../utils/formatters.js';
import { sendOrderNotification } from '../utils/notifications.js';
import { getMainInlineKeyboard } from '../keyboards/userKeyboards.js';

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
export async function fetchSmsCode(ctx) {
  const userId = String(ctx.from.id);
  const lang = await getUserLanguage(ctx.from.id);
  let phoneNumber = activeNumbers.get(userId);
  const recent = await getRecentOrderForUser(ctx.from.id);

  // If not in active memory, check recent order from database
  if (!phoneNumber && recent && recent.phone_number) {
    phoneNumber = recent.phone_number;
  }

  if (!phoneNumber) {
    if (ctx.callbackQuery) await ctx.answerCbQuery();
    const noAccountMsg = lang === 'km'
      ? 'ℹ️ <b>មិនមានគណនី Telegram សកម្មឡើយ។</b>\n\nសូមជ្រើសរើសទិញគណនី Telegram ពីតារាងផលិតផលជាមុនសិន។'
      : (lang === 'zh' ? 'ℹ️ <b>未查找到当前处于活动状态的 Telegram 账号。</b>\n\n请先在商城中选购 Telegram 账号。' : 'ℹ️ <b>No active Telegram Account found.</b>\n\nPlease purchase a Telegram Account from the catalog first.');

    await ctx.reply(noAccountMsg, {
      parse_mode: 'HTML',
      ...getMainInlineKeyboard(false, lang),
    });
    return;
  }

  if (ctx.callbackQuery) {
    await ctx.answerCbQuery(lang === 'km' ? 'កំពុងឆែកកូដ Telegram...' : (lang === 'zh' ? '正在查询验证码...' : 'Checking for Telegram code...'));
  }

  const result = await fetchSmsVerificationCode(phoneNumber);

  if (result.status !== 'ok' || !result.code) {
    const rawMsg = result.message || result.raw || (lang === 'km' ? 'កំពុងរង់ចាំកូដពីប្រព័ន្ធ...' : (lang === 'zh' ? '正在等待系统接收验证码...' : 'Waiting for Telegram code from provider...'));

    // While waiting for OTP code, show ONLY Refresh so user cannot accidentally tap Buy Account or Main Menu and lose their screen!
    const waitingKeyboard = Markup.inlineKeyboard([
      [Markup.button.callback(t(lang, 'btn_refresh'), 'get_code')],
    ]);

    const waitingText = [
      `<b>${t(lang, 'waiting_otp_title')}</b>`,
      '',
      `📱 <b>${t(lang, 'account_phone')}:</b> <code>${phoneNumber}</code>`,
      `ℹ️ <b>Status:</b> ${rawMsg}`,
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
        await ctx.answerCbQuery(t(lang, 'waiting_otp_title'));
        return;
      } catch (err) {
        // Message content unchanged, notify user via toast without spamming chat
        await ctx.answerCbQuery('⏳ Still waiting for Telegram code...', { show_alert: false });
        return;
      }
    }

    await ctx.reply(waitingText, {
      parse_mode: 'HTML',
      ...waitingKeyboard,
    });
    return;
  }

  // Code received successfully!
  const code = String(result.code);
  const pass = result.pass ? String(result.pass) : null;

  const quickEnterMsg = lang === 'km'
    ? '⚡ <b>រហ័សឡើង!</b> សូមយកកូដនេះទៅបញ្ចូលក្នុង Telegram របស់អ្នកឥឡូវនេះក្នុងរង្វង់ <b>១ នាទី</b> ដើម្បីចូលប្រើប្រាស់។\n<i>បន្ទាប់ពី Login រួច គណនី Telegram នឹងដំណើរការលើទូរស័ព្ទរបស់អ្នកជាអចិន្ត្រៃយ៍!</i>'
    : (lang === 'zh'
      ? '⚡ <b>请尽快操作！</b> 请在 <b>1 分钟内</b> 将此验证码输入至 Telegram 客户端以完成登录。\n<i>登录成功后，该账号将永久保存在您的设备上！</i>'
      : '⚡ <b>Quick!</b> Enter this code into your Telegram app now within <b>1 minute</b> to complete login.\n<i>Once logged in, the Telegram Account is permanently active on your device!</i>');

  const successText = [
    `<b>${t(lang, 'otp_received_title')}</b>`,
    '',
    `📱 <b>${t(lang, 'account_phone')}:</b> <code>${phoneNumber}</code>`,
    `🔢 <b>${t(lang, 'otp_code')}:</b>`,
    `👉 <code>${code}</code> <i>(tap to copy)</i>`,
    pass ? `🔐 <b>2FA Password:</b> <code>${pass}</code>` : '',
    '',
    quickEnterMsg,
  ].filter(Boolean).join('\n');

  const actionKeyboard = Markup.inlineKeyboard([
    [Markup.button.callback(t(lang, 'btn_refresh'), 'get_code')],
    [
      buildBuyAgainButton(recent, lang),
      Markup.button.callback(t(lang, 'btn_menu'), 'menu'),
    ],
  ]);

  // Notify Order Channel of code delivery
  const codeNotice = [
    `🔐 <b>Telegram Login Code Delivered</b>`,
    `User: @${ctx.from.username || 'unknown'} (<code>${ctx.from.id}</code>)`,
    `Phone: <code>${phoneNumber}</code>`,
    `Code: <code>${code}</code>`,
  ].join('\n');

  await sendOrderNotification(ctx.telegram, codeNotice);

  if (ctx.callbackQuery) {
    try {
      await ctx.editMessageText(successText, {
        parse_mode: 'HTML',
        ...actionKeyboard,
      });
      await ctx.answerCbQuery('✅ Login code received!');
      return;
    } catch {}
  }

  await ctx.reply(successText, {
    parse_mode: 'HTML',
    ...actionKeyboard,
  });
}
