/**
 * ------------------------------------------------------------------
 * 💬 MESSAGE & MEDIA DISPATCHER (src/handlers/message.js)
 * ------------------------------------------------------------------
 * Purpose:
 *  - Dispatches persistent reply keyboard button clicks.
 *  - Handles photo receipts sent by users for instant wallet top-up.
 *  - Listens for owner setup prompt inputs (custom profit %, text edits).
 *
 * 👉 Edit this file to customize:
 *  - Reply keyboard text handlers or receipt photo intake flow.
 * ------------------------------------------------------------------
 */

import { config, setBrandSetting } from '../config/config.js';
import { setWalletBalance, getUserLanguage } from '../db/index.js';
import { isAdminUser } from '../middleware/auth.js';
import {
  formatCurrency,
  calculateAiCustomerPrice,
  calculateSmmPricePer1000,
  formatSmmRate,
  escapeHtml,
} from '../utils/formatters.js';
import { t } from '../utils/i18n.js';
import { Markup } from 'telegraf';
import {
  pendingDepositByUser,
  pendingAdminConfigByUser,
  pendingAdminUserAction,
  pendingServiceSearchByUser,
  pendingCountrySearchByUser,
  pendingSmmOrderByUser,
  clearAllUserInteractiveStates,
} from '../utils/state.js';
import {
  showCountries,
  handleCountrySearch,
  showStoreCategories,
  showDigitalCategories,
  promptSmmQuantity,
  showSmmOrderPreview,
} from './catalog.js';
import { showWallet, showTopUp, submitPendingDeposit, autoApproveFromGroupMessage, handleCustomerTaxIdCheck } from './wallet.js';
import { fetchSmsCode } from './sms.js';
import { showOrders } from './orders.js';
import { showHowItWorks, showSupport, showMainMenu, showLanguageSelection } from './start.js';
import { showAdminDashboard } from './admin.js';

/**
 * Handle incoming text messages
 */
export async function handleTextMessage(ctx) {
  if (!ctx.message || !ctx.message.text) return;
  const text = ctx.message.text.trim();

  // 1. Check if message is a persistent keyboard button (Multilingual: EN, KM, ZH)
  switch (text) {
    case '🛍️ Buy Account':
    case '🛍️ ទិញគណនី':
    case '🛍️ 购买账号':
    case '🛍️ Products & Buy':
    case '🛍️ Products':
      return showStoreCategories(ctx);
    case '📱 Telegram Accounts':
    case '📱 គណនី Telegram':
    case '📱 Telegram 账号':
    case '📱 Buy Telegram Account':
    case '🛍️ Buy Telegram Account':
    case '🛍️ Buy Number':
      return showCountries(ctx, 1);
    case '🤖 AI Tools & Software':
    case '🤖 ប្រព័ន្ធ AI & Software':
    case '🤖 AI工具与数码商品':
    case 'AI Tools':
    case 'ai tools':
      return showDigitalCategories(ctx);
    case '👤 My Account':
    case '👤 គណនីរបស់ខ្ញុំ':
    case '👤 我的账户':
    case 'My Account':
    case '💳 My Wallet':
    case 'My Wallet':
      return showWallet(ctx);
    case '💸 Top Up Balance':
    case '💸 បញ្ចូលសមតុល្យ':
    case '💸 充值余额':
    case 'Top Up Balance':
      return showTopUp(ctx);
    case '📜 History (Last 5)':
    case '📜 ប្រវត្តិ (៥ លើក)':
    case '📜 历史记录 (最近5条)':
    case '📜 History':
    case '📋 My Accounts':
    case '📋 My Orders':
    case 'History':
      return showOrders(ctx);
    case '🔑 Get Login Code':
    case '🔑 យកកូដ Login':
    case '🔑 获取登录验证码':
    case '🔑 Get SMS Code':
      return fetchSmsCode(ctx);
    case '📖 How It Works':
    case '📖 របៀបប្រើប្រាស់':
    case '📖 使用教程':
      return showHowItWorks(ctx);
    case '💬 Support':
    case '💬 Support & FAQ':
    case '💬 ជំនួយ & Support':
    case '💬 客服与帮助':
      return showSupport(ctx);
    case '🌐 Language':
    case '🌐 Language / ភាសា / 语言':
    case '🌐 ផ្លាស់ប្តូរភាសា (Language)':
    case '🌐 切换语言 (Language)':
    case 'language':
    case 'lang':
      return showLanguageSelection(ctx);
    case '📊 Admin Console':
    case '📊 ផ្ទាំងគ្រប់គ្រង Admin':
    case '📊 管理控制台':
    case 'admin':
    case 'Admin':
      if (isAdminUser(ctx)) {
        clearAllUserInteractiveStates(ctx.from.id);
        return showAdminDashboard(ctx);
      }
      break;
    case 'hi':
    case 'Hi':
    case 'hello':
    case 'Hello':
    case 'menu':
    case 'Menu':
    case '/menu':
    case 'help':
    case 'Help':
    case '/help':
      return showMainMenu(ctx);
  }

  // Never let slash commands fall into interactive input traps (SMM link, search, etc.)
  if (text.startsWith('/')) {
    clearAllUserInteractiveStates(ctx.from.id);
    return;
  }

  // 2. Check if message is from a payment group
  const handledPayment = await autoApproveFromGroupMessage(ctx);
  if (handledPayment) return;

  // 3. Check for admin pending user action (set balance)
  const pendingUserAction = pendingAdminUserAction.get(String(ctx.from.id));
  if (pendingUserAction && isAdminUser(ctx)) {
    pendingAdminUserAction.delete(String(ctx.from.id));
    if (pendingUserAction.type === 'set_balance') {
      const amount = Number(text);
      if (!Number.isFinite(amount) || amount < 0) {
        await ctx.reply('⚠️ Please provide a valid positive number for balance.');
        return;
      }
      await setWalletBalance(pendingUserAction.targetUserId, amount);
      await ctx.reply(`✅ Updated User <code>${pendingUserAction.targetUserId}</code> wallet balance to <b>${formatCurrency(amount)}</b>.`, {
        parse_mode: 'HTML',
      });
      return;
    }
  }

  // 4. Check for admin pending config / action
  const pendingAdminConfig = pendingAdminConfigByUser.get(String(ctx.from.id));
  if (pendingAdminConfig && isAdminUser(ctx)) {
    pendingAdminConfigByUser.delete(String(ctx.from.id));

    if (pendingAdminConfig.type === 'custom_profit') {
      const { setProfitMargin } = await import('../config/config.js');
      const { showOwnerSetupCenter } = await import('./admin.js');
      const val = Number(text);
      if (!Number.isFinite(val) || val < 0) {
        await ctx.reply('⚠️ Please provide a valid positive percentage number (e.g. 35).');
        return;
      }
      const updated = await setProfitMargin(val);
      await ctx.reply(`✅ <b>Profit margin updated to ${updated}%</b>`, { parse_mode: 'HTML' });
      return showOwnerSetupCenter(ctx);
    }

    if (pendingAdminConfig.type === 'custom_ai_profit') {
      const { setAiProfitMargin } = await import('../config/config.js');
      const { showAiAdminControl } = await import('./admin.js');
      const val = Number(text);
      if (!Number.isFinite(val) || val < 0) {
        await ctx.reply('⚠️ Please provide a valid positive percentage number (e.g. 50).');
        return;
      }
      const updated = await setAiProfitMargin(val);
      await ctx.reply(`✅ <b>AI Tools profit margin updated to ${updated}%</b>`, { parse_mode: 'HTML' });
      return showAiAdminControl(ctx);
    }

    if (pendingAdminConfig.type === 'custom_ai_limit') {
      const { setAiCustomerPriceLimit } = await import('../config/config.js');
      const { showAiAdminControl } = await import('./admin.js');
      const val = Number(text);
      if (!Number.isFinite(val) || val < 0) {
        await ctx.reply('⚠️ Please provide a valid price number (e.g. 15 or 0 for no limit).');
        return;
      }
      const updated = await setAiCustomerPriceLimit(val);
      const label = updated > 0 ? formatCurrency(updated) : 'No limit';
      await ctx.reply(`✅ <b>AI Tools customer price limit updated to: ${label}</b>`, { parse_mode: 'HTML' });
      return showAiAdminControl(ctx);
    }

    if (pendingAdminConfig.type === 'custom_smm_profit') {
      const { setSmmProfitMargin } = await import('../config/config.js');
      const { showSmmAdminControl } = await import('./admin.js');
      const val = Number(text);
      if (!Number.isFinite(val) || val < 0) {
        await ctx.reply('⚠️ Please provide a valid positive percentage number (e.g. 100).');
        return;
      }
      const updated = await setSmmProfitMargin(val);
      await ctx.reply(`✅ <b>Social Media profit margin updated to ${updated}%</b>`, { parse_mode: 'HTML' });
      return showSmmAdminControl(ctx);
    }

    if (pendingAdminConfig.type === 'custom_smm_limit') {
      const { setSmmCustomerPriceLimit } = await import('../config/config.js');
      const { showSmmAdminControl } = await import('./admin.js');
      const val = Number(text);
      if (!Number.isFinite(val) || val < 0) {
        await ctx.reply('⚠️ Please provide a valid price number (e.g. 5 or 0 for no limit).');
        return;
      }
      const updated = await setSmmCustomerPriceLimit(val);
      const label = updated > 0 ? `${formatCurrency(updated)}/1K` : 'No limit';
      await ctx.reply(`✅ <b>Social Media max rate limit updated to: ${label}</b>`, { parse_mode: 'HTML' });
      return showSmmAdminControl(ctx);
    }

    if (pendingAdminConfig.type === 'custom_limit') {
      const { setCustomerPriceLimit } = await import('../config/config.js');
      const { showOwnerSetupCenter } = await import('./admin.js');
      const val = Number(text);
      if (!Number.isFinite(val) || val < 0) {
        await ctx.reply('⚠️ Please provide a valid price number (e.g. 1.75 or 0).');
        return;
      }
      const updated = await setCustomerPriceLimit(val);
      const label = updated > 0 ? formatCurrency(updated) : 'No limit';
      await ctx.reply(`✅ <b>Customer price limit updated to: ${label}</b>`, { parse_mode: 'HTML' });
      return showOwnerSetupCenter(ctx);
    }

    if (pendingAdminConfig.type === 'custom_reward_threshold') {
      const { setRewardThreshold } = await import('../config/config.js');
      const { showRewardsLevelsControl } = await import('./admin.js');
      const val = Number(text.replace(/[^0-9.]/g, ''));
      if (!Number.isFinite(val) || val <= 0) {
        await ctx.reply('⚠️ Please provide a valid positive USD amount (e.g. 25, 50, or 100).');
        return;
      }
      const updated = await setRewardThreshold(val);
      await ctx.reply(`✅ <b>Top-up reward threshold updated to ${formatCurrency(updated)}</b>`, { parse_mode: 'HTML' });
      return showRewardsLevelsControl(ctx);
    }

    if (pendingAdminConfig.type === 'custom_reward_amount') {
      const { setRewardAmount } = await import('../config/config.js');
      const { showRewardsLevelsControl } = await import('./admin.js');
      const val = Number(text.replace(/[^0-9.]/g, ''));
      if (!Number.isFinite(val) || val < 0) {
        await ctx.reply('⚠️ Please provide a valid USD bonus amount (e.g. 0.5, 1, or 2).');
        return;
      }
      const updated = await setRewardAmount(val);
      await ctx.reply(`✅ <b>Top-up reward bonus updated to ${formatCurrency(updated)}</b>`, { parse_mode: 'HTML' });
      return showRewardsLevelsControl(ctx);
    }

    if (
      pendingAdminConfig.type === 'custom_level_silver' ||
      pendingAdminConfig.type === 'custom_level_gold' ||
      pendingAdminConfig.type === 'custom_level_diamond'
    ) {
      const { setLevelThreshold } = await import('../config/config.js');
      const { showRewardsLevelsControl } = await import('./admin.js');
      const tier = pendingAdminConfig.type.replace('custom_level_', '');
      const val = Number(text.replace(/[^0-9.]/g, ''));
      if (!Number.isFinite(val) || val <= 0) {
        await ctx.reply('⚠️ Please provide a valid positive USD spending limit (e.g. 20, 50, or 100).');
        return;
      }
      const updated = await setLevelThreshold(tier, val);
      await ctx.reply(`✅ <b>${tier.toUpperCase()} level minimum spend updated to ${formatCurrency(updated)}</b>`, { parse_mode: 'HTML' });
      return showRewardsLevelsControl(ctx);
    }

    if (pendingAdminConfig.type === 'search_user') {
      const { findUserByQuery } = await import('../db/index.js');
      const { showUserDetails, showUserList } = await import('./admin.js');
      const found = await findUserByQuery(text);
      if (found) {
        return showUserDetails(ctx, found.telegram_id);
      }
      await ctx.reply(`⚠️ No user found for: <code>${text}</code>`, { parse_mode: 'HTML' });
      return showUserList(ctx);
    }

    if (pendingAdminConfig.type === 'broadcast') {
      const { executeBroadcast } = await import('./admin.js');
      return executeBroadcast(ctx, text);
    }

    await setBrandSetting(pendingAdminConfig.type, text);
    await ctx.reply(`✅ Updated <b>${pendingAdminConfig.label}</b> successfully!`, {
      parse_mode: 'HTML',
    });
    const { showOwnerSetupCenter } = await import('./admin.js');
    return showOwnerSetupCenter(ctx);
  }

  // 5. Check for customer pending deposit session (typing custom amount)
  const pendingDeposit = pendingDepositByUser.get(String(ctx.from.id));
  if (pendingDeposit && (pendingDeposit.step === 'choose_amount' || pendingDeposit.step === 'awaiting_custom_amount')) {
    const cleanAmount = text.replace(/[$usdUSD\s]/g, '').trim();
    const val = Number(cleanAmount);
    if (Number.isFinite(val) && val >= 0.1 && val <= 5000) {
      const { showPaymentInstructions } = await import('./wallet.js');
      return showPaymentInstructions(ctx, pendingDeposit.method || 'ABA', val);
    } else if (pendingDeposit.step === 'awaiting_custom_amount') {
      const lang = await getUserLanguage(ctx.from.id);
      const invalidMsg = lang === 'km'
        ? '⚠️ សូមវាយបញ្ចូលចំនួនទឹកប្រាក់ត្រឹមត្រូវជាលេខ (ឧទាហរណ៍៖ <code>0.83</code>, <code>2.5</code> ឬ <code>15</code>)។'
        : lang === 'zh'
        ? '⚠️ 请输入有效的金额数字（例如：<code>0.83</code>、<code>2.5</code> 或 <code>15</code>）。'
        : '⚠️ Please enter a valid amount as a number (e.g. <code>0.83</code>, <code>2.5</code>, or <code>15</code>).';
      await ctx.reply(invalidMsg, {
        parse_mode: 'HTML',
        ...Markup.inlineKeyboard([[Markup.button.callback(t(lang, 'btn_back') || '⬅️ Back', 'topup')]]),
      });
      return;
    }
  }

  // 5.2 Check if user is in an active Social Media (SMM) order flow
  const pendingSmm = pendingSmmOrderByUser.get(String(ctx.from.id));
  if (pendingSmm) {
    if (pendingSmm.step === 'awaiting_link') {
      await promptSmmQuantity(ctx, text);
      return;
    }
    if (pendingSmm.step === 'awaiting_qty') {
      await showSmmOrderPreview(ctx, pendingSmm.productId, text.replace(/[^0-9]/g, ''));
      return;
    }
  }

  // 5.4 Check if user is searching for a Telegram account country (+855 / Cambodia / 🇰🇭)
  if (pendingCountrySearchByUser.get(String(ctx.from.id))) {
    pendingCountrySearchByUser.delete(String(ctx.from.id));
    return handleCountrySearch(ctx, text);
  }

  // 5.5 Check if user is searching for a service number / product ID / keyword
  if (pendingServiceSearchByUser.get(String(ctx.from.id))) {
    pendingServiceSearchByUser.delete(String(ctx.from.id));
    const lang = await getUserLanguage(ctx.from.id);
    const { searchAitoolifyProducts } = await import('../services/aitoolify.js');
    const { showDigitalProductDetails } = await import('./catalog.js');

    const matches = await searchAitoolifyProducts(text);
    if (matches.length === 1) {
      return showDigitalProductDetails(ctx, matches[0].id);
    }

    if (matches.length > 1) {
      const rows = matches.slice(0, 10).map((p) => {
        const prefix = p.kind === 'SMM'
          ? `🗳️ ${formatSmmRate(calculateSmmPricePer1000(p))}/1K • `
          : `✨ ${formatCurrency(calculateAiCustomerPrice(p.price))} • `;
        const maxLen = Math.max(20, 50 - prefix.length);
        const cleanTitle = p.name.replace(/\s+/g, ' ').trim();
        const shortName = cleanTitle.length > maxLen ? cleanTitle.slice(0, maxLen - 1) + '…' : cleanTitle;
        return [Markup.button.callback(`${prefix}${shortName}`, `digital_product:${p.id}`)];
      });
      rows.push([Markup.button.callback(t(lang, 'btn_find_service'), 'find_service_number')]);
      rows.push([Markup.button.callback(t(lang, 'btn_back'), 'digital_categories'), Markup.button.callback(t(lang, 'btn_menu'), 'menu')]);

      const safeQuery = escapeHtml(text);
      const foundHeader = lang === 'km'
        ? `🔍 <b>រកឃើញសេវាកម្មចំនួន ${matches.length} សម្រាប់៖</b> <code>${safeQuery}</code>`
        : (lang === 'zh'
          ? `🔍 <b>找到 ${matches.length} 个相关服务：</b> <code>${safeQuery}</code>`
          : `🔍 <b>Found ${matches.length} matching services for:</b> <code>${safeQuery}</code>`);
      await ctx.reply(foundHeader, { parse_mode: 'HTML', ...Markup.inlineKeyboard(rows) });
      return;
    }

    const safeQuery = escapeHtml(text);
    const notFoundText = lang === 'km'
      ? `⚠️ <b>រកមិនឃើញសេវាកម្ម ឬផលិតផលសម្រាប់៖</b> <code>${safeQuery}</code>\n\nសូមពិនិត្យលេខកូដសេវា ឬពាក្យស្វែងរកម្តងទៀត។`
      : (lang === 'zh'
        ? `⚠️ <b>未找到相关服务或商品：</b> <code>${safeQuery}</code>\n\n请核对服务编号或关键词后重试。`
        : `⚠️ <b>No service or product found for:</b> <code>${safeQuery}</code>\n\nPlease verify the service number, product ID, or keyword and try again.`);

    await ctx.reply(notFoundText, {
      parse_mode: 'HTML',
      ...Markup.inlineKeyboard([
        [Markup.button.callback(t(lang, 'btn_find_service'), 'find_service_number')],
        [Markup.button.callback(t(lang, 'btn_back'), 'digital_categories'), Markup.button.callback(t(lang, 'btn_menu'), 'menu')],
      ]),
    });
    return;
  }

  // 6. Check if customer sent an ABA Transaction ID / Tax ID in private chat
  const handledTaxId = await handleCustomerTaxIdCheck(ctx, text);
  if (handledTaxId) return;
}

/**
 * Handle incoming photo or document receipts
 * ONLY accepts receipt photos if user has initiated a deposit and reached the receipt upload step
 * (i.e. clicked "I Have Paid" -> step === 'awaiting_tax_id').
 * If user hasn't clicked "I Have Paid" or sent a random photo, DO NOT create a payment request.
 */
export async function handleMediaMessage(ctx) {
  const userId = String(ctx.from.id);
  const fileId = ctx.message.photo
    ? ctx.message.photo[ctx.message.photo.length - 1].file_id
    : ctx.message.document?.file_id;

  if (!fileId) return;

  const captionText = ctx.message.caption || '';
  if (captionText) {
    const handledTaxId = await handleCustomerTaxIdCheck(ctx, captionText);
    if (handledTaxId) return;
  }

  const pending = pendingDepositByUser.get(userId);

  // Case 1: User tapped "✅ I Have Paid" (step === 'awaiting_tax_id') and has a valid amount (> 0)
  if (pending && pending.step === 'awaiting_tax_id' && Number(pending.amount) > 0) {
    const amountMatch = captionText.match(/\$?\s*([0-9]+(?:\.[0-9]{1,2})?)/);
    const finalAmount = amountMatch ? Number(amountMatch[1]) : Number(pending.amount);

    await submitPendingDeposit(
      ctx,
      finalAmount,
      pending.method || 'ABA',
      '',
      fileId
    );
    return;
  }

  // Case 2: User is on payment screen (step === 'awaiting_payment', selected amount > 0) but didn't tap "I Have Paid" yet
  if (pending && pending.step === 'awaiting_payment' && Number(pending.amount) > 0) {
    const lang = await getUserLanguage(ctx.from.id);
    const amountStr = formatCurrency(pending.amount);
    const payText = lang === 'km'
      ? `⚠️ <b>សូមចុចប៊ូតុង «✅ ខ្ញុំបានផ្ទេររួចរាល់» ជាមុនសិន!</b>\n\nដើម្បីបញ្ជាក់ការផ្ទេរប្រាក់ចំនួន <b>${amountStr}</b> (${pending.method || 'ABA'}) សូមចុចប៊ូតុងខាងក្រោម រួចផ្ញើរូបភាពវិក្កយបត្រនេះម្តងទៀត។`
      : lang === 'zh'
      ? `⚠️ <b>请先点击「✅ 我已完成支付」！</b>\n\n若您已完成 <b>${amountStr}</b> (${pending.method || 'ABA'}) 的转账，请先点击下方按钮确认，然后再发送付款凭证截图。`
      : `⚠️ <b>Please tap "✅ I Have Paid" first!</b>\n\nTo confirm your transfer of <b>${amountStr}</b> (${pending.method || 'ABA'}), please tap the button below first, then send your receipt photo again.`;

    const paidBtnText = lang === 'km'
      ? `✅ ខ្ញុំបានផ្ទេររួចរាល់ (${amountStr})`
      : lang === 'zh'
      ? `✅ 我已付款 (${amountStr})`
      : `✅ I Have Paid (${amountStr})`;

    await ctx.reply(payText, {
      parse_mode: 'HTML',
      ...Markup.inlineKeyboard([
        [Markup.button.callback(paidBtnText, `topup_paid:${pending.method || 'ABA'}:${pending.amount}`)],
        [Markup.button.callback(t(lang, 'btn_cancel') || '❌ Cancel', 'topup')],
      ]),
    });
    return;
  }

  // Case 3: User sent a photo/image without an active top-up (e.g. random photo, meme, or browsing)
  // DO NOT CREATE A PAYMENT REQUEST!
  const lang = await getUserLanguage(ctx.from.id);
  const helpText = lang === 'km'
    ? `ℹ️ <b>ដើម្បីបញ្ចូលសមតុល្យកាបូប៖</b>\n\n` +
      `1️⃣ ចុចប៊ូតុង <b>«💸 បញ្ចូលសមតុល្យ»</b> ខាងក្រោម\n` +
      `2️⃣ ជ្រើសរើសចំនួនទឹកប្រាក់ដែលចង់បញ្ចូល\n` +
      `3️⃣ ស្កេន KHQR និងចុច <b>«✅ ខ្ញុំបានបង់រួចរាល់»</b>\n` +
      `4️⃣ បន្ទាប់មកទើបផ្ញើរូបភាពវិក្កយបត្រមកទីនេះ។`
    : lang === 'zh'
    ? `ℹ️ <b>如需充值钱包余额：</b>\n\n` +
      `1️⃣ 点击下方 <b>「💸 充值余额」</b> 按钮\n` +
      `2️⃣ 选择您要充值的金额\n` +
      `3️⃣ 扫码转账并点击 <b>「✅ 我已付款」</b>\n` +
      `4️⃣ 然后在此发送付款凭证截图。`
    : `ℹ️ <b>To top up your wallet balance:</b>\n\n` +
      `1️⃣ Tap <b>"💸 Top Up Balance"</b> below\n` +
      `2️⃣ Choose your deposit amount\n` +
      `3️⃣ Scan KHQR & tap <b>"✅ I Have Paid"</b>\n` +
      `4️⃣ Then send your payment receipt photo here.`;

  await ctx.reply(helpText, {
    parse_mode: 'HTML',
    ...Markup.inlineKeyboard([
      [Markup.button.callback(t(lang, 'btn_topup') || '💸 Top Up Balance', 'topup')],
      [Markup.button.callback(t(lang, 'btn_menu') || '🏠 Main Menu', 'menu')],
    ]),
  });
}
