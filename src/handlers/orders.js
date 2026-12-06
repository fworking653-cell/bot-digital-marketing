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
import { getCountryFlag, getCountryShortCode, formatCurrency, escapeHtml } from '../utils/formatters.js';
import { t } from '../utils/i18n.js';
import { clearAllUserInteractiveStates } from '../utils/state.js';

/**
 * Handle Order History Display (Sleek Card Layout — Last 5 Orders)
 */
export async function showOrders(ctx) {
  const userId = ctx.from.id;
  clearAllUserInteractiveStates(userId);
  const lang = await getUserLanguage(userId);
  const orders = await getOrdersForUser(userId, 5);

  if (!orders.length) {
    const emptyTitle = lang === 'km'
      ? '📜 <b>ប្រវត្តិបញ្ជាទិញ • មិនទាន់មានទិន្នន័យ</b>'
      : (lang === 'zh' ? '📜 <b>订单历史记录 • 暂无订单</b>' : '📜 <b>ORDER HISTORY • NO ORDERS YET</b>');
    const emptyDesc = lang === 'km'
      ? 'ℹ️ អ្នកមិនទាន់មានប្រវត្តិទិញគណនី Telegram, គណនី AI ឬសេវា Social Media នៅឡើយទេ។'
      : (lang === 'zh' ? 'ℹ️ 您还没有任何账号或社交媒体服务的购买记录。' : 'ℹ️ You have no Telegram, AI Account, or Social Media orders yet.');
    const emptyHint = lang === 'km'
      ? '👇 <i>ចុចប៊ូតុងខាងក្រោមដើម្បីចាប់ផ្តើមទិញឥឡូវនេះ៖</i>'
      : (lang === 'zh' ? '👇 <i>点击下方按钮立即浏览商城：</i>' : '👇 <i>Tap below to browse our store and place your first order:</i>');

    const emptyText = [
      emptyTitle,
      '',
      `<blockquote>${emptyDesc}</blockquote>`,
      '',
      emptyHint,
    ].join('\n');

    const emptyKeyboard = Markup.inlineKeyboard([
      [
        Markup.button.callback(t(lang, 'btn_buy_tg'), 'countries'),
        Markup.button.callback(t(lang, 'btn_buy_ai'), 'digital_categories'),
      ],
      [Markup.button.callback(t(lang, 'btn_menu'), 'menu')],
    ]);

    if (ctx.callbackQuery) {
      try {
        await ctx.editMessageText(emptyText, { parse_mode: 'HTML', ...emptyKeyboard });
        await ctx.answerCbQuery().catch(() => {});
        return;
      } catch {}
    }

    await ctx.reply(emptyText, { parse_mode: 'HTML', ...emptyKeyboard });
    return;
  }

  const numberEmojis = ['1️⃣', '2️⃣', '3️⃣', '4️⃣', '5️⃣'];

  const orderCards = orders.map((order, idx) => {
    const numIcon = numberEmojis[idx] || `${idx + 1}️⃣`;
    const price = order.price ? formatCurrency(order.price) : '$0.00';
    const isDone = order.status === 'paid_and_ready' || order.status === 'active' || order.status === 'completed';
    const statusLabel = lang === 'km'
      ? (isDone ? '🟢 រួចរាល់' : '⏳ កំពុងដំណើរការ')
      : (lang === 'zh'
        ? (isDone ? '🟢 已交付' : '⏳ 处理中')
        : (isDone ? '🟢 Delivered' : '⏳ Processing'));
    const formattedDate = order.created_at ? order.created_at.replace('T', ' ').slice(0, 16) : 'Recent';

    if (order.delivery_type === 'smm_order') {
      // Split stored "https://... | Qty: 556" cleanly so the link is tap-to-copy on its own line
      const rawDelivered = String(order.delivered_data || '');
      const cleanLink = escapeHtml(rawDelivered.split('| Qty:')[0].trim());
      const refCode = escapeHtml(order.phone_number || 'N/A');
      const prodTitle = escapeHtml(order.product_name || 'Social Media Service');

      return [
        `<blockquote>${numIcon} 🗳️ <b>${prodTitle}</b>`,
        `🔖 <code>${refCode}</code>  •  💰 <b>${price}</b>`,
        cleanLink ? `🔗 <code>${cleanLink}</code>` : '',
        `📅 <code>${formattedDate}</code>  •  ${statusLabel}</blockquote>`,
      ].filter(Boolean).join('\n');
    }

    if (order.delivery_type === 'digital_product' || order.product_name) {
      const prodTitle = escapeHtml(order.product_name || 'AI Digital Account');
      const delivered = order.delivered_data ? escapeHtml(order.delivered_data) : '';
      const refCode = order.phone_number ? `🔖 <code>${escapeHtml(order.phone_number)}</code>  •  ` : '';

      return [
        `<blockquote>${numIcon} 💎 <b>${prodTitle}</b>`,
        `${refCode}💰 <b>${price}</b>`,
        delivered ? `🔑 <code>${delivered}</code>` : '',
        `📅 <code>${formattedDate}</code>  •  ${statusLabel}</blockquote>`,
      ].filter(Boolean).join('\n');
    }

    const shortCode = getCountryShortCode(order.country_code, order.country_name);
    const flag = getCountryFlag(shortCode);
    const num = escapeHtml(order.phone_number || 'N/A');
    const deliveredOtp = order.delivered_data ? escapeHtml(order.delivered_data) : '';

    return [
      `<blockquote>${numIcon} ${flag} <b>${shortCode} Telegram Account</b>`,
      `📱 <code>${num}</code>  •  💰 <b>${price}</b>`,
      deliveredOtp ? `🔑 <code>${deliveredOtp}</code>` : '',
      `📅 <code>${formattedDate}</code>  •  ${statusLabel}</blockquote>`,
    ].filter(Boolean).join('\n');
  });

  const headerTitle = lang === 'km'
    ? `📜 <b>ប្រវត្តិបញ្ជាទិញ • ${orders.length} លើកចុងក្រោយ</b>`
    : (lang === 'zh'
      ? `📜 <b>订单记录 • 最近 ${orders.length} 笔</b>`
      : `📜 <b>ORDER HISTORY • LAST ${orders.length} ORDERS</b>`);

  const copyHint = lang === 'km'
    ? `💡 <i>ចុចលើលេខទូរស័ព្ទ, Link ឬកូដខាងលើដើម្បីចម្លងភ្លាមៗ។</i>`
    : (lang === 'zh'
      ? `💡 <i>点击上方链接、号码或密钥即可一键复制。</i>`
      : `💡 <i>Tap any link, phone, or code above to copy instantly.</i>`);

  const text = [
    headerTitle,
    '',
    orderCards.join('\n\n'),
    '',
    copyHint,
  ].join('\n');

  const btnRows = [];
  const latestSmm = orders.find((o) => o.delivery_type === 'smm_order' && o.phone_number && o.phone_number.startsWith('ORD-'));
  if (latestSmm) {
    const checkStatusLabel = lang === 'km'
      ? `🔍 ពិនិត្យស្ថានភាព (${latestSmm.phone_number})`
      : (lang === 'zh' ? `🔍 查询订单进度 (${latestSmm.phone_number})` : `🔍 Check SMM Status (${latestSmm.phone_number})`);
    btnRows.push([Markup.button.callback(checkStatusLabel, `smm_status:${latestSmm.phone_number}`)]);
  }

  btnRows.push([
    Markup.button.callback(t(lang, 'btn_refresh'), 'my_orders'),
    Markup.button.callback(t(lang, 'btn_continue_shopping'), 'store_categories'),
  ]);
  btnRows.push([
    Markup.button.callback(t(lang, 'btn_back'), 'wallet'),
    Markup.button.callback(t(lang, 'btn_menu'), 'menu'),
  ]);

  const keyboard = Markup.inlineKeyboard(btnRows);

  if (ctx.callbackQuery) {
    try {
      await ctx.editMessageText(text, {
        parse_mode: 'HTML',
        ...keyboard,
      });
      await ctx.answerCbQuery().catch(() => {});
      return;
    } catch {}
  }

  await ctx.reply(text, {
    parse_mode: 'HTML',
    ...keyboard,
  });
}
