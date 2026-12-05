/**
 * ------------------------------------------------------------------
 * 📋 CUSTOMER ORDERS & ACCOUNT HISTORY (src/handlers/orders.js)
 * ------------------------------------------------------------------
 * Purpose:
 *  - Displays list of purchased Telegram Accounts for the user.
 *  - Shows purchase date, country flag, price, and phone numbers.
 *
 * 👉 Edit this file to customize:
 *  - Order history message format and layout.
 * ------------------------------------------------------------------
 */

import { Markup } from 'telegraf';
import { getOrdersForUser, getUserLanguage } from '../db/index.js';
import { getCountryFlag, getCountryShortCode, formatCurrency } from '../utils/formatters.js';
import { t } from '../utils/i18n.js';
import { getMainInlineKeyboard } from '../keyboards/userKeyboards.js';

/**
 * Handle Order History Display (Last 5 Numbers)
 */
export async function showOrders(ctx) {
  const userId = ctx.from.id;
  const lang = await getUserLanguage(userId);
  const orders = await getOrdersForUser(userId, 5);

  if (!orders.length) {
    const emptyTitle = lang === 'km' ? '📜 ប្រវត្តិបញ្ជាទិញ (៥ លើកចុងក្រោយ)' : (lang === 'zh' ? '📜 历史购买记录 (最近5条)' : '📜 PURCHASE HISTORY (LAST 5 NUMBERS)');
    const emptyDesc = lang === 'km' ? 'ℹ️ អ្នកមិនទាន់បានទិញគណនី Telegram ណាមួយនៅឡើយទេ។' : (lang === 'zh' ? 'ℹ️ 您尚未购买过任何 Telegram 账号。' : 'ℹ️ You haven\'t purchased any Telegram accounts yet.');
    const emptyHint = lang === 'km' ? '👇 ចុចខាងក្រោមដើម្បីជ្រើសរើសប្រទេស និងទិញគណនីដំបូងរបស់អ្នក៖' : (lang === 'zh' ? '👇 点击下方按钮浏览国家并购买您的首个账号：' : '👇 Tap below to browse our catalog and get your first account:');

    const emptyText = [
      `<b>${emptyTitle}</b>`,
      `━━━━━━━━━━━━━━━━━━━━`,
      `<i>${emptyDesc}</i>`,
      '',
      `<i>${emptyHint}</i>`,
    ].join('\n');

    const emptyKeyboard = Markup.inlineKeyboard([
      [Markup.button.callback(t(lang, 'btn_back'), 'menu')],
    ]);

    if (ctx.callbackQuery) {
      try {
        await ctx.editMessageText(emptyText, {
          parse_mode: 'HTML',
          ...emptyKeyboard,
        });
        await ctx.answerCbQuery();
        return;
      } catch {}
    }

    await ctx.reply(emptyText, {
      parse_mode: 'HTML',
      ...emptyKeyboard,
    });
    return;
  }

  const numberEmojis = ['1️⃣', '2️⃣', '3️⃣', '4️⃣', '5️⃣'];

  const orderLines = orders.map((order, idx) => {
    const numIcon = numberEmojis[idx] || `${idx + 1}️⃣`;
    const price = order.price ? formatCurrency(order.price) : '$0.00';
    const statusLabel = lang === 'km'
      ? (order.status === 'paid_and_ready' || order.status === 'active' || order.status === 'completed' ? '🟢 បានផ្ញើរួចរាល់' : '⏳ កំពុងដំណើរការ')
      : (lang === 'zh'
        ? (order.status === 'paid_and_ready' || order.status === 'active' || order.status === 'completed' ? '🟢 已完成交付' : '⏳ 处理中')
        : (order.status === 'paid_and_ready' || order.status === 'active' || order.status === 'completed' ? '🟢 Ready / Delivered' : '⏳ Processing'));
    const priceWord = lang === 'km' ? 'តម្លៃ' : (lang === 'zh' ? '价格' : 'Price');
    const statusWord = lang === 'km' ? 'ស្ថានភាព' : (lang === 'zh' ? '状态' : 'Status');
    const dateWord = lang === 'km' ? 'កាលបរិច្ឆេទ' : (lang === 'zh' ? '日期' : 'Date');
    const formattedDate = order.created_at ? order.created_at.replace('T', ' ').slice(0, 16) : 'Recent';

    if (order.delivery_type === 'smm_order') {
      return `${numIcon} 🗳️ <b>${order.product_name}</b>\n` +
             `   🔖 <b>Ref:</b> <code>${order.phone_number || 'N/A'}</code>\n` +
             (order.delivered_data ? `   🔗 <code>${order.delivered_data}</code>\n` : '') +
             `   💰 <b>${priceWord}:</b> <code>${price}</code> | <b>${statusWord}:</b> ${statusLabel}\n` +
             `   📅 <b>${dateWord}:</b> <code>${formattedDate}</code>`;
    }

    if (order.delivery_type === 'digital_product' || order.product_name) {
      return `${numIcon} 💎 <b>${order.product_name}</b>\n` +
             (order.delivered_data ? `   🔑 <code>${order.delivered_data}</code>\n` : '') +
             `   💰 <b>${priceWord}:</b> <code>${price}</code> | <b>${statusWord}:</b> ${statusLabel}\n` +
             `   📅 <b>${dateWord}:</b> <code>${formattedDate}</code>`;
    }

    const shortCode = getCountryShortCode(order.country_code, order.country_name);
    const flag = getCountryFlag(shortCode);
    const num = order.phone_number || 'N/A';

    return `${numIcon} ${flag} <b>${shortCode} Telegram Account</b>\n` +
           `   📱 <code>${num}</code>\n` +
           (order.delivered_data ? `   🔑 <code>${order.delivered_data}</code>\n` : '') +
           `   💰 <b>${priceWord}:</b> <code>${price}</code> | <b>${statusWord}:</b> ${statusLabel}\n` +
           `   📅 <b>${dateWord}:</b> <code>${formattedDate}</code>`;
  });

  const headerTitle = lang === 'km'
    ? `📜 <b>ប្រវត្តិបញ្ជាទិញ (គណនី ${orders.length} ចុងក្រោយ)</b>`
    : (lang === 'zh' ? `📜 <b>购买历史记录 (最近 ${orders.length} 条)</b>` : `📜 <b>PURCHASE HISTORY (LAST ${orders.length} NUMBERS)</b>`);

  const text = [
    headerTitle,
    `━━━━━━━━━━━━━━━━━━━━`,
    orderLines.join('\n\n'),
    `━━━━━━━━━━━━━━━━━━━━`,
  ].join('\n');

  const keyboard = Markup.inlineKeyboard([
    [Markup.button.callback(t(lang, 'btn_back'), 'menu')],
  ]);

  if (ctx.callbackQuery) {
    try {
      await ctx.editMessageText(text, {
        parse_mode: 'HTML',
        ...keyboard,
      });
      await ctx.answerCbQuery();
      return;
    } catch {}
  }

  await ctx.reply(text, {
    parse_mode: 'HTML',
    ...keyboard,
  });
}
