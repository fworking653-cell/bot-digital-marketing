/**
 * ------------------------------------------------------------------
 * 💳 WALLET & TOP-UP HANDLER (src/handlers/wallet.js)
 * ------------------------------------------------------------------
 * Purpose:
 *  - Displays customer wallet balance.
 *  - Sends official ABA Bank KHQR photo (data/aba_qr.png).
 *  - Handles payment receipt screenshots/photos from customers.
 *  - Forwards deposits to admin with [Approve] / [Reject] buttons.
 *
 * 👉 Edit this file to customize:
 *  - Deposit instructions and top-up preset amounts.
 * ------------------------------------------------------------------
 */

import fs from 'fs';
import path from 'path';
import { Markup } from 'telegraf';
import { config } from '../config/config.js';
import {
  getWallet,
  adjustWallet,
  getUserSpendingSummary,
  createPaymentRequest,
  updatePaymentRequestStatus,
  findPaymentRequestByTxId,
  logGroupMessage,
  recordBankTransaction,
  findBankTransaction,
  claimBankTransaction,
  claimDepositMilestoneRewards,
  TOPUP_REWARD_THRESHOLD,
  TOPUP_REWARD_AMOUNT,
  getUserLanguage,
} from '../db/index.js';
import { pendingDepositByUser, clearUserDepositState, clearAllUserInteractiveStates } from '../utils/state.js';
import { isAdminUser } from '../middleware/auth.js';
import { formatCurrency, escapeHtml } from '../utils/formatters.js';
import { t } from '../utils/i18n.js';
import { sendOrderNotification } from '../utils/notifications.js';
import {
  getTopUpKeyboard,
  getTopUpAmountKeyboard,
  getTopUpPaymentKeyboard,
  getAwaitingTaxIdKeyboard,
  getDepositMethodKeyboard,
  getDepositConfirmKeyboard,
  getMainInlineKeyboard,
} from '../keyboards/userKeyboards.js';
import { getTopupApprovalKeyboard } from '../keyboards/adminKeyboards.js';

/**
 * Resolves a sleek customer loyalty badge based on total spending
 */
function resolveLoyaltyTier(totalSpent = 0, lang = 'en') {
  const spent = Number(totalSpent || 0);
  const silverMin = Number(config.levels?.silver || 20);
  const goldMin = Number(config.levels?.gold || 50);
  const diamondMin = Number(config.levels?.diamond || 100);
  if (spent >= diamondMin) return lang === 'km' ? '💎 សមាជិក Diamond VIP' : (lang === 'zh' ? '💎 钻石 VIP 会员' : '💎 Diamond VIP');
  if (spent >= goldMin) return lang === 'km' ? '🥇 សមាជិក Gold VIP' : (lang === 'zh' ? '🥇 黄金 VIP 会员' : '🥇 Gold VIP');
  if (spent >= silverMin) return lang === 'km' ? '🥈 សមាជិក Silver' : (lang === 'zh' ? '🥈 白银会员' : '🥈 Silver Member');
  if (spent > 0) return lang === 'km' ? '🥉 សមាជិក Bronze' : (lang === 'zh' ? '🥉 青铜会员' : '🥉 Bronze Member');
  return lang === 'km' ? '✨ សមាជិកថ្មី' : (lang === 'zh' ? '✨ 新会员' : '✨ New Member');
}

/**
 * Builds the localized VIP Top-Up Milestone Reward Tracker card
 */
export function buildDepositRewardProgressCard(totalDeposited = 0, totalRewarded = 0, totalRewards = 0, lang = 'en') {
  if (config.rewards?.enabled === false) return '';
  const step = Number(config.rewards?.threshold || TOPUP_REWARD_THRESHOLD);
  const rewardBonus = Number(config.rewards?.amount ?? TOPUP_REWARD_AMOUNT);
  if (step <= 0 || rewardBonus <= 0) return '';
  const total = Number(totalDeposited || 0);
  const cycle = Number((total % step).toFixed(2));
  const remaining = Number((step - cycle).toFixed(2));
  const pct = Math.min(100, Math.round((cycle / step) * 100));
  const filledBlocks = Math.min(8, Math.max(0, Math.round((cycle / step) * 8)));
  const progressBar = `${'🟩'.repeat(filledBlocks)}${'⬜'.repeat(8 - filledBlocks)}`;
  const earnedStr = formatCurrency(totalRewarded || 0);
  const countStr = Number(totalRewards || 0);

  if (lang === 'km') {
    return [
      `<blockquote>🎁 <b>រង្វាន់បញ្ចូលលុយគ្រប់ $${step} (+${formatCurrency(rewardBonus)} ហ្វ្រី)</b>`,
      `• 📊 <b>វឌ្ឍនភាព៖</b> ${progressBar} <code>${formatCurrency(cycle)} / ${formatCurrency(step)}</code> (${pct}%)`,
      `• 🎯 <b>ខ្វះត្រឹម៖</b> <code>${formatCurrency(remaining)}</code> ទៀត ➜ <b>+${formatCurrency(rewardBonus)} ស្វ័យប្រវត្តិ</b>`,
      `• 🏆 <b>រង្វាន់ទទួលបាន៖</b> <code>${earnedStr}</code> (${countStr}x)</blockquote>`,
    ].join('\n');
  }

  if (lang === 'zh') {
    return [
      `<blockquote>🎁 <b>累计充值满 $${step} 奖励 (+${formatCurrency(rewardBonus)} 赠送)</b>`,
      `• 📊 <b>当前进度：</b> ${progressBar} <code>${formatCurrency(cycle)} / ${formatCurrency(step)}</code> (${pct}%)`,
      `• 🎯 <b>距离下次：</b> 还差 <code>${formatCurrency(remaining)}</code> ➜ <b>自动赠 +${formatCurrency(rewardBonus)}</b>`,
      `• 🏆 <b>已获奖励：</b> <code>${earnedStr}</code> (${countStr}次)</blockquote>`,
    ].join('\n');
  }

  return [
    `<blockquote>🎁 <b>$${step} TOP-UP REWARD (+${formatCurrency(rewardBonus)} FREE)</b>`,
    `• 📊 <b>Progress:</b> ${progressBar} <code>${formatCurrency(cycle)} / ${formatCurrency(step)}</code> (${pct}%)`,
    `• 🎯 <b>Next Bonus:</b> <code>${formatCurrency(remaining)}</code> more ➜ <b>+${formatCurrency(rewardBonus)} Auto</b>`,
    `• 🏆 <b>Rewards Earned:</b> <code>${earnedStr}</code> (${countStr}x)</blockquote>`,
  ].join('\n');
}

/**
 * Checks if a user crossed any $50 cumulative top-up milestone and sends +$1.00 instant reward + VIP card
 */
export async function processDepositMilestoneReward(telegram, userId) {
  const result = await claimDepositMilestoneRewards(userId);
  if (!result.rewarded || result.bonusAmount <= 0) {
    return result;
  }

  const lang = await getUserLanguage(userId).catch(() => 'en');
  const bonusStr = formatCurrency(result.bonusAmount);
  const newBalStr = formatCurrency(result.newBalance);
  const milestoneStr = formatCurrency(result.milestoneAmount);
  const totalDepStr = formatCurrency(result.totalDeposited);

  const rewardCard = lang === 'km'
    ? [
        `🎁 <b>រង្វាន់ VIP ពិសេស • គ្រប់គោលដៅ ${milestoneStr}!</b>`,
        ``,
        `🎉 <b>សូមអបអរសាទរ!</b> ការបញ្ចូលសមតុល្យសរុបរបស់អ្នកបានគ្រប់ <code>${milestoneStr}</code> ហើយ!`,
        `ប្រព័ន្ធ Bot បានបន្ថែមប្រាក់រង្វាន់ចូលកាបូបដោយស្វ័យប្រវត្តិ៖`,
        ``,
        `<blockquote>🪙 <b>ប្រាក់រង្វាន់ទទួលបាន៖</b> <b>+${bonusStr}</b>`,
        `💳 <b>សមតុល្យថ្មីក្នុងកាបូប៖</b> <code>${newBalStr}</code>`,
        `🏆 <b>គោលដៅសម្រេចបាន៖</b> <code>${milestoneStr}</code>`,
        `💵 <b>បញ្ចូលសរុបទាំងអស់៖</b> <code>${totalDepStr}</code></blockquote>`,
        ``,
        `🔥 <i>រាល់ពេលបញ្ចូលលុយគ្រប់ $50.00 អ្នកនឹងទទួលបាន +$1.00 ពី Bot ភ្លាមៗដោយស្វ័យប្រវត្តិ!</i>`,
      ].join('\n')
    : (lang === 'zh'
      ? [
          `🎁 <b>VIP 充值里程碑奖励 • 已达成 ${milestoneStr}！</b>`,
          ``,
          `🎉 <b>恭喜您！</b> 您的累计充值总额已达到 <code>${milestoneStr}</code>！`,
          `系统机器人已自动为您发放现金奖励到钱包：`,
          ``,
          `<blockquote>🪙 <b>获得奖励：</b> <b>+${bonusStr}</b>`,
          `💳 <b>当前钱包余额：</b> <code>${newBalStr}</code>`,
          `🏆 <b>解锁里程碑：</b> <code>${milestoneStr}</code>`,
          `💵 <b>累计充值总额：</b> <code>${totalDepStr}</code></blockquote>`,
          ``,
          `🔥 <i>每累计充值满 $50.00，机器人都会立即自动赠送 +$1.00 余额奖励！</i>`,
        ].join('\n')
      : [
          `🎁 <b>VIP TOP-UP MILESTONE REWARD • ${milestoneStr} REACHED!</b>`,
          ``,
          `🎉 <b>Congratulations!</b> Your cumulative approved deposits have reached <code>${milestoneStr}</code>!`,
          `The bot has automatically credited your wallet reward:`,
          ``,
          `<blockquote>🪙 <b>Bonus Rewarded:</b> <b>+${bonusStr}</b>`,
          `💳 <b>New Wallet Balance:</b> <code>${newBalStr}</code>`,
          `🏆 <b>Milestone Unlocked:</b> <code>${milestoneStr}</code>`,
          `💵 <b>Total Deposited:</b> <code>${totalDepStr}</code></blockquote>`,
          ``,
          `🔥 <i>Every $50.00 deposited earns an instant +$1.00 bonus automatically from our bot!</i>`,
        ].join('\n'));

  if (telegram && typeof telegram.sendMessage === 'function') {
    try {
      await telegram.sendMessage(userId, rewardCard, {
        parse_mode: 'HTML',
        ...getMainInlineKeyboard(false, lang),
      });
    } catch (e) {
      console.error('Failed to notify user of deposit milestone reward:', e.message);
    }

    const adminRewardNotice = [
      `🎁 <b>VIP $50 Milestone Bonus Auto-Credited!</b>`,
      `👤 User ID: <code>${userId}</code>`,
      `🪙 Bonus Awarded: <b>+${bonusStr}</b> (${result.count}x milestone)`,
      `🏆 Milestone Reached: <code>${milestoneStr}</code>`,
      `💳 Total Deposited: <code>${totalDepStr}</code>`,
      `💰 New Balance: <code>${newBalStr}</code>`,
    ].join('\n');

    await sendOrderNotification(telegram, adminRewardNotice);
  }

  return result;
}

/**
 * Display User Account & Spending Dashboard (Sleek VIP Card Design)
 */
export async function showWallet(ctx) {
  const userId = ctx.from.id;
  clearAllUserInteractiveStates(userId);
  const lang = await getUserLanguage(userId);
  const usernameHandle = ctx.from.username ? ` (@${escapeHtml(ctx.from.username)})` : '';
  const name = [ctx.from.first_name, ctx.from.last_name].filter(Boolean).join(' ') || 'Customer';

  const stats = await getUserSpendingSummary(userId);
  const tierLabel = resolveLoyaltyTier(stats.totalSpent, lang);
  const rewardCard = buildDepositRewardProgressCard(
    stats.totalDeposited,
    stats.totalRewarded,
    stats.totalRewards,
    lang
  );

  const registeredDate = stats.createdAt
    ? new Date(stats.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
    : 'Active';

  const text = [
    `<b>${t(lang, 'account_title')}</b>`,
    ``,
    `👛 <b>${t(lang, 'account_balance')}:</b> <code>${formatCurrency(stats.balance)}</code>`,
    ``,
    `<blockquote>🪪 <b>${t(lang, 'account_customer')}:</b> <b>${escapeHtml(name)}</b>${usernameHandle}`,
    `🆔 <b>${t(lang, 'account_id')}:</b> <code>${userId}</code>`,
    `📅 <b>${t(lang, 'account_joined')}:</b> <code>${registeredDate}</code>`,
    `🏅 <b>${t(lang, 'account_tier')}:</b> ${tierLabel}</blockquote>`,
    ``,
    `<blockquote>📊 <b>${t(lang, 'account_activity')}</b>`,
    `• 🛒 <b>${t(lang, 'account_orders')}:</b> <code>${stats.totalOrders}</code>`,
    `• 💸 <b>${t(lang, 'account_spent')}:</b> <code>${formatCurrency(stats.totalSpent)}</code>`,
    `• 💳 <b>${t(lang, 'account_deposits')}:</b> <code>${formatCurrency(stats.totalDeposited)}</code> (${stats.totalDeposits}x)</blockquote>`,
    ``,
    rewardCard,
    ``,
    `${t(lang, 'account_note')}`,
  ].join('\n');

  const keyboard = Markup.inlineKeyboard([
    [
      Markup.button.callback(t(lang, 'btn_topup'), 'topup'),
    ],
    [
      Markup.button.callback(t(lang, 'btn_buy_tg'), 'countries'),
      Markup.button.callback(t(lang, 'btn_buy_ai'), 'digital_categories'),
    ],
    [
      Markup.button.callback(t(lang, 'btn_history'), 'my_orders'),
      Markup.button.callback(t(lang, 'btn_menu'), 'menu'),
    ],
  ]);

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

/**
 * Step 1: Top-Up Amount Selection Display
 * User chooses preset amount (+$1, +$5, +$10, +$20, +$50, +$100) or types a custom amount.
 */
export async function showTopUp(ctx, method = 'ABA') {
  const userId = ctx.from.id;
  clearAllUserInteractiveStates(userId);
  const lang = await getUserLanguage(userId);
  const stats = await getUserSpendingSummary(userId);
  const balance = Number(stats?.balance || 0);
  const normalizedMethod = method === 'Binance' ? 'Binance' : 'ABA';

  // Set pending state to choose_amount
  pendingDepositByUser.set(String(userId), {
    amount: 0,
    method: normalizedMethod,
    step: 'choose_amount',
    txId: '',
    proofFileId: '',
  });

  const rewardCard = buildDepositRewardProgressCard(
    stats.totalDeposited,
    stats.totalRewarded,
    stats.totalRewards,
    lang
  );

  const text = [
    `<b>${t(lang, 'topup_title')}</b>`,
    ``,
    `💰 <b>${t(lang, 'topup_balance')}:</b> <code>${formatCurrency(balance)}</code>`,
    ``,
    rewardCard,
    ``,
    `${t(lang, 'topup_choose_amount')}`,
    `${t(lang, 'topup_custom_hint')}`,
  ].join('\n');

  const keyboard = getTopUpAmountKeyboard(lang);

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

/**
 * Step 1b: Prompt User to Enter Custom Top-Up Amount
 */
export async function promptCustomTopUpAmount(ctx) {
  const userId = ctx.from.id;
  const lang = await getUserLanguage(userId);
  const wallet = await getWallet(userId);
  const balance = Number(wallet?.balance || 0);

  // Set pending deposit step to awaiting_custom_amount
  pendingDepositByUser.set(String(userId), {
    amount: 0,
    method: 'ABA',
    step: 'awaiting_custom_amount',
    txId: '',
    proofFileId: '',
  });

  const text = [
    `<b>${t(lang, 'custom_topup_title') || '✏️ ENTER CUSTOM TOP-UP AMOUNT'}</b>`,
    `━━━━━━━━━━━━━━━━━━━━`,
    `💰 <b>${t(lang, 'topup_balance')}:</b> <code>${formatCurrency(balance)}</code>`,
    ``,
    `💡 <i>${t(lang, 'custom_topup_prompt') || 'Please type the amount you want to top up (e.g. 0.83, 2.5, 15, or 50):'}</i>`,
    ``,
    `👇 <b>${t(lang, 'custom_topup_hint') || 'Type your amount in the chat below (minimum $0.50):'}</b>`,
  ].join('\n');

  const keyboard = Markup.inlineKeyboard([
    [Markup.button.callback(t(lang, 'btn_back') || '⬅️ Back', 'topup')],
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

/**
 * Step 2: Show QR Code & Payment Information for Selected Amount
 */
export async function showPaymentInstructions(ctx, method = 'ABA', amount = 0) {
  const userId = ctx.from.id;
  const lang = await getUserLanguage(userId);
  const normalizedAmount = Number(amount) || 1;
  const normalizedMethod = method === 'Binance' ? 'Binance' : 'ABA';
  const qrPath = path.resolve('data/aba_qr.png');

  // Update pending state to awaiting_payment
  pendingDepositByUser.set(String(userId), {
    amount: normalizedAmount,
    method: normalizedMethod,
    step: 'awaiting_payment',
    txId: '',
    proofFileId: '',
  });

  const keyboard = getTopUpPaymentKeyboard(normalizedMethod, normalizedAmount, lang);

  if (normalizedMethod === 'ABA') {
    const text = [
      `🏦 <b>ABA BANK TRANSFER (KHQR)</b>`,
      `━━━━━━━━━━━━━━━━━━━━`,
      `💵 <b>${t(lang, 'amount_to_pay')}:</b> <code>${formatCurrency(normalizedAmount)}</code>`,
      `👤 <b>${t(lang, 'account_name')}:</b> <code>${config.payment.bankAccountName}</code>`,
      `🔢 <b>${t(lang, 'account_no')}:</b> <code>${config.payment.abaAccountId}</code> <i>(tap to copy)</i>`,
      `━━━━━━━━━━━━━━━━━━━━`,
      `${t(lang, 'topup_steps_title')}`,
      `${t(lang, 'topup_step_1')}`,
      `${t(lang, 'topup_step_2', { amount: formatCurrency(normalizedAmount) })}`,
      `${t(lang, 'topup_step_3')}`,
    ].join('\n');

    if (ctx.callbackQuery) {
      await ctx.answerCbQuery();
    }

    if (fs.existsSync(qrPath)) {
      await ctx.replyWithPhoto(
        { source: qrPath },
        {
          caption: text,
          parse_mode: 'HTML',
          ...keyboard,
        }
      );
    } else {
      await ctx.reply(text, {
        parse_mode: 'HTML',
        ...keyboard,
      });
    }
    return;
  }

  // Binance USDT Method
  const binanceText = [
    `🪙 <b>BINANCE USDT DEPOSIT</b>`,
    `━━━━━━━━━━━━━━━━━━━━`,
    `💵 <b>${t(lang, 'amount_to_pay')}:</b> <code>${formatCurrency(normalizedAmount)} USDT</code>`,
    `💼 <b>Binance Pay ID / USDT:</b>`,
    `👉 <code>${config.payment.binanceId}</code> <i>(tap to copy)</i>`,
    `🌐 <b>Network:</b> USDT (Binance Pay / TRC20 / BEP20)`,
    `━━━━━━━━━━━━━━━━━━━━`,
    `📌 <b>Instructions:</b>`,
    `1️⃣ Transfer <b>${formatCurrency(normalizedAmount)} USDT</b> to Binance Pay ID above.`,
    `2️⃣ After sending, tap <b>"✅ I Have Paid"</b> below!`,
  ].join('\n');

  if (ctx.callbackQuery) {
    try {
      await ctx.editMessageText(binanceText, {
        parse_mode: 'HTML',
        ...keyboard,
      });
      await ctx.answerCbQuery();
      return;
    } catch {}
  }

  await ctx.reply(binanceText, {
    parse_mode: 'HTML',
    ...keyboard,
  });
}

/**
 * Step 3: Handle "I Have Paid" -> Request Tax ID / Transaction ID
 */
export async function handleDepositPaid(ctx, method = 'ABA', amount = 0) {
  const userId = ctx.from.id;
  const lang = await getUserLanguage(userId);
  const normalizedAmount = Number(amount) || 1;
  const normalizedMethod = method === 'Binance' ? 'Binance' : 'ABA';

  // Update pending deposit state to awaiting_tax_id
  pendingDepositByUser.set(String(userId), {
    amount: normalizedAmount,
    method: normalizedMethod,
    step: 'awaiting_tax_id',
    txId: '',
    proofFileId: '',
  });

  const text = [
    `<b>${t(lang, 'tax_id_title')}</b>`,
    `━━━━━━━━━━━━━━━━━━━━`,
    `💵 <b>${t(lang, 'amount_to_pay')}:</b> <code>${formatCurrency(normalizedAmount)}</code> (${normalizedMethod})`,
    ``,
    `${t(lang, 'tax_id_prompt')}`,
    `${t(lang, 'tax_id_example')}`,
    ``,
    `${t(lang, 'tax_id_photo_hint')}`,
    ``,
    `${t(lang, 'tax_id_auto_scan')}`,
  ].join('\n');

  const keyboard = getAwaitingTaxIdKeyboard(lang);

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

// Backward-compatible aliases
export async function selectDepositMethod(ctx, amount) {
  return showPaymentInstructions(ctx, 'ABA', amount);
}

export async function showDepositInstructions(ctx, method = 'ABA', amount = 0) {
  return showPaymentInstructions(ctx, method, amount);
}

/**
 * Finalize Deposit Submission and Notify Admin
 */
export async function submitPendingDeposit(ctx, amount, method, txId, proofFileId) {
  const userId = ctx.from.id;
  const username = ctx.from.username || '';
  const numAmount = Number(amount) || 0;

  if (numAmount <= 0) {
    console.warn(`[Deposit] Blocked invalid deposit submission with amount <= 0 from user ${userId}`);
    return;
  }

  const lang = await getUserLanguage(userId);
  const isAdmin = isAdminUser(ctx);

  const request = await createPaymentRequest({
    userId,
    username,
    method,
    amount: numAmount,
    txId: txId || '',
    proofFileId: proofFileId || '',
    status: 'pending',
  });

  clearUserDepositState(userId);

  // Notify user in their chosen language
  const userMsg = lang === 'km'
    ? `✅ <b>បានទទួលរូបភាពវិក្កយបត្ររួចរាល់!</b>\n\n` +
      `💰 ចំនួនទឹកប្រាក់៖ <code>${formatCurrency(numAmount)}</code> (${method})\n` +
      `🆔 លេខកូដស្នើសុំ៖ <code>#${request.id}</code>\n\n` +
      `⏳ <i>Admin កំពុងត្រួតពិនិត្យវិក្កយបត្ររបស់អ្នក។ សមតុល្យកាបូបនឹងត្រូវបានបញ្ចូលជូនក្នុងពេលឆាប់ៗនេះ!</i>`
    : lang === 'zh'
    ? `✅ <b>已收到付款凭证！</b>\n\n` +
      `💰 充值金额：<code>${formatCurrency(numAmount)}</code> (${method})\n` +
      `🆔 申请编号：<code>#${request.id}</code>\n\n` +
      `⏳ <i>管理员正在核对您的转账凭证，钱包余额将尽快为您充值入账！</i>`
    : `✅ <b>Payment Receipt Received!</b>\n\n` +
      `💰 Amount: <code>${formatCurrency(numAmount)}</code> (${method})\n` +
      `🆔 Request ID: <code>#${request.id}</code>\n\n` +
      `⏳ <i>Our admin is reviewing your receipt photo. Your wallet balance will be credited shortly!</i>`;

  await ctx.reply(userMsg, {
    parse_mode: 'HTML',
    ...getMainInlineKeyboard(isAdmin, lang),
  });

  // Notify admin
  if (config.adminChatId) {
    const adminCaption = [
      `💰 <b>New Wallet Top-Up Request #${request.id}</b>`,
      `👤 User: @${username || 'unknown'} (ID: <code>${userId}</code>)`,
      `💳 Method: <b>${method}</b>`,
      `💵 Amount: <code>${formatCurrency(numAmount)}</code>`,
      `📸 Proof: <i>Payment receipt photo attached below</i>`,
    ].join('\n');

    try {
      if (proofFileId) {
        await ctx.telegram.sendPhoto(config.adminChatId, proofFileId, {
          caption: adminCaption,
          parse_mode: 'HTML',
          ...getTopupApprovalKeyboard(request.id),
        });
      } else {
        await ctx.telegram.sendMessage(config.adminChatId, adminCaption, {
          parse_mode: 'HTML',
          ...getTopupApprovalKeyboard(request.id),
        });
      }
    } catch (e) {
      console.error('Failed to notify admin of topup request:', e.message);
    }
  }
}

/**
 * Parse ABA PayWay Payment Notification Message
 * Supports:
 * - "$4.00 ត្រូវបានបង់ដោយ CHHENG SOPHAL (*855)... លេខប្រតិបត្តិការ: 179534008988592។ APV: 379253។"
 * - Standard English/Khmer Trx ID & APV
 */
export function parseAbaPaywayNotification(text) {
  if (!text) return null;

  const amountMatch = text.match(/\$\s*([0-9]+(?:\.[0-9]+)?)/) || text.match(/([0-9]+(?:\.[0-9]+)?)\s*\$/);
  const trxMatch = text.match(/(?:លេខប្រតិបត្តិការ|Trx\.?\s*ID|Transaction\s*ID|TRX\s*ID)\s*[:\s\-]*([0-9A-Za-z]+)/i)
    || text.match(/\b(179[0-9]{8,15})\b/);
  const apvMatch = text.match(/APV\s*[:\s\-]*([0-9A-Za-z]+)/i);
  const payerMatch = text.match(/ត្រូវបានបង់ដោយ\s+([A-Za-z\s]+)(?:\s*\(\*([0-9]+)\))?/i);

  if (!amountMatch || (!trxMatch && !apvMatch)) {
    return null;
  }

  return {
    amount: parseFloat(amountMatch[1]),
    trxId: trxMatch ? (trxMatch[1] || trxMatch[0]).trim() : '',
    apv: apvMatch ? apvMatch[1].trim() : '',
    payerName: payerMatch ? payerMatch[1].trim() + (payerMatch[2] ? ` (*${payerMatch[2]})` : '') : 'Customer',
    rawText: text,
  };
}

/**
 * Auto-approve Top-Up from ABA Payment Notification in group
 */
export async function autoApproveFromGroupMessage(ctx) {
  const msg = ctx.message || ctx.channelPost;
  if (!msg) return false;

  const chat = ctx.chat;
  const isGroup = chat?.type === 'group' || chat?.type === 'supergroup' || chat?.type === 'channel';
  if (!isGroup) return false;

  const text = msg.text || msg.caption || '';
  const parsed = parseAbaPaywayNotification(text);

  if (!parsed) {
    return false;
  }

  // Auto-link payment group if not set or if group title contains ABA/order
  if (config.paymentGroupId !== chat.id) {
    config.paymentGroupId = chat.id;
    try {
      const { setSystemSetting } = await import('../db/index.js');
      await setSystemSetting('payment_group_id', String(chat.id));
      const { updateEnvVariable } = await import('../config/config.js');
      updateEnvVariable('PAYMENT_GROUP_ID', String(chat.id));
      console.log(`🏦 Auto-linked ABA Payment Group: "${chat.title || 'Group'}" (ID: ${chat.id})`);
    } catch {}
  }

  // 1. Log raw message
  await logGroupMessage({
    chatId: chat.id,
    messageId: msg.message_id || 0,
    text,
    trxId: parsed.trxId,
    amount: parsed.amount,
  });

  // 2. Record transaction into bank_transactions table
  await recordBankTransaction({
    chatId: chat.id,
    messageId: msg.message_id || 0,
    amount: parsed.amount,
    trxId: parsed.trxId,
    apv: parsed.apv,
    payerName: parsed.payerName,
    rawText: text,
  });

  console.log(`💰 New ABA PayWay transaction recorded: $${parsed.amount} | Trx: ${parsed.trxId} | APV: ${parsed.apv} | Payer: ${parsed.payerName}`);

  // 3. Check if customer already submitted a pending deposit with this Trx ID or APV
  const pendingRequest = await findPaymentRequestByTxId(parsed.trxId) || (parsed.apv ? await findPaymentRequestByTxId(parsed.apv) : null);
  
  if (pendingRequest && pendingRequest.status === 'pending') {
    const userId = Number(pendingRequest.user_id);
    const claimed = await claimBankTransaction(parsed.trxId, userId);
    if (claimed) {
      const wallet = await adjustWallet(userId, parsed.amount);
      await updatePaymentRequestStatus(pendingRequest.id, 'approved');

      try {
        await ctx.telegram.sendMessage(
          userId,
          `🎉 <b>TOP-UP VERIFIED & APPROVED!</b>\n` +
          `━━━━━━━━━━━━━━━━━━━━\n` +
          `💰 <b>Amount Credited:</b> +<code>${formatCurrency(parsed.amount)}</code>\n` +
          `💵 <b>New Balance:</b> <code>${formatCurrency(wallet.balance)}</code>\n` +
          `🔢 <b>Transaction ID:</b> <code>${parsed.trxId}</code>${parsed.apv ? ` (APV: <code>${parsed.apv}</code>)` : ''}\n` +
          `👤 <b>Payer:</b> ${parsed.payerName}\n` +
          `━━━━━━━━━━━━━━━━━━━━\n` +
          `✅ <i>Matched automatically via PayWay by ABA!</i>`,
          { parse_mode: 'HTML' }
        );
      } catch (e) {
        console.error('Failed to notify customer of matched deposit:', e.message);
      }
      await processDepositMilestoneReward(ctx.telegram, userId);
    }
  }

  return true;
}

/**
 * Handle Customer Transaction ID / APV Check in Private Chat
 * Supports:
 * - "លេខប្រតិបត្តិការ: 179537776198667"
 * - "APV: 878198"
 * - "179537776198667"
 * - "878198"
 * - Full copied ABA notification message
 */
export async function handleCustomerTaxIdCheck(ctx, text) {
  if (ctx.chat?.type !== 'private') return false;
  const raw = String(text || '').trim();
  if (!raw) return false;

  // 1. If user sent/forwarded the full PayWay notification text, auto-capture it
  const parsedNotification = parseAbaPaywayNotification(raw);
  if (parsedNotification && parsedNotification.trxId) {
    const existing = await findBankTransaction(parsedNotification.trxId);
    if (!existing) {
      await recordBankTransaction({
        chatId: ctx.chat.id,
        messageId: ctx.message?.message_id || 0,
        amount: parsedNotification.amount,
        trxId: parsedNotification.trxId,
        apv: parsedNotification.apv,
        payerName: parsedNotification.payerName,
        rawText: raw,
      });
      console.log(`🏦 Auto-recorded bank transaction from private chat: ${parsedNotification.trxId} ($${parsedNotification.amount})`);
    }
  }

  // 2. Extract candidate IDs (Trx ID and/or APV)
  let candidateTrxId = null;
  let candidateApv = null;

  // Labeled Trx ID: "លេខប្រតិបត្តិការ: 179537776198667" or "Transaction ID: ..."
  const trxMatch = raw.match(/(?:លេខប្រតិបត្តិការ|Trx\.?\s*ID|Transaction\s*ID|TRX\s*ID)\s*[:\s\-]*([0-9A-Za-z]+)/i)
    || raw.match(/\b(179[0-9]{8,15}|[0-9]{10,20})\b/);
  if (trxMatch) {
    candidateTrxId = (trxMatch[1] || trxMatch[0]).trim();
  }

  // Labeled APV: "APV: 878198" or "APV 878198"
  const apvMatch = raw.match(/APV\s*[:\s\-]*([0-9A-Za-z]+)/i);
  if (apvMatch) {
    candidateApv = apvMatch[1].trim();
  }

  // Pure numbers fallback
  const cleanRaw = raw.replace(/[។.,;:!\s]/g, '');
  if (!candidateTrxId && !candidateApv) {
    if (cleanRaw.length >= 10 && /^[0-9]+$/.test(cleanRaw)) {
      candidateTrxId = cleanRaw;
    } else if (cleanRaw.length >= 5 && cleanRaw.length <= 8 && /^[0-9A-Za-z]+$/.test(cleanRaw)) {
      candidateApv = cleanRaw;
    }
  }

  const pendingDeposit = pendingDepositByUser.get(String(ctx.from.id));

  // If user is just sending ordinary chat text and not awaiting tax id, skip
  if (!candidateTrxId && !candidateApv && pendingDeposit?.step !== 'awaiting_tax_id') {
    return false;
  }

  // 3. Search database: first by Trx ID, then by APV, then by cleanRaw
  let txRecord = null;
  if (candidateTrxId) {
    txRecord = await findBankTransaction(candidateTrxId);
  }
  if (!txRecord && candidateApv) {
    txRecord = await findBankTransaction(candidateApv);
  }
  if (!txRecord && cleanRaw) {
    txRecord = await findBankTransaction(cleanRaw);
  }

  const lang = await getUserLanguage(ctx.from.id);
  const lookupDisplay = candidateTrxId || candidateApv || raw;

  if (!txRecord) {
    // If user sent something looking like a transaction ID/APV or is awaiting tax ID
    if (candidateTrxId || candidateApv || pendingDeposit?.step === 'awaiting_tax_id') {
      await ctx.reply(
        `<b>${t(lang, 'tax_id_not_found_title')}</b>\n` +
        `━━━━━━━━━━━━━━━━━━━━\n` +
        `${t(lang, 'tax_id_not_found_desc', { id: lookupDisplay })}\n\n` +
        `📌 <b>Check:</b>\n` +
        `${t(lang, 'tax_id_check_1')}\n` +
        `${t(lang, 'tax_id_check_2')}\n` +
        `${t(lang, 'tax_id_check_3')}`,
        { parse_mode: 'HTML' }
      );
      return true;
    }
    return false;
  }

  // 4. Check if already claimed
  if (txRecord.status === 'claimed') {
    await ctx.reply(
      `${t(lang, 'tax_id_claimed')}`,
      { parse_mode: 'HTML' }
    );
    return true;
  }

  // 5. Claim transaction atomically
  const userId = ctx.from.id;
  const claimed = await claimBankTransaction(txRecord.trx_id, userId);

  if (!claimed) {
    await ctx.reply(
      `${t(lang, 'tax_id_claimed')}`,
      { parse_mode: 'HTML' }
    );
    return true;
  }

  // 6. Credit wallet
  const wallet = await adjustWallet(userId, txRecord.amount);

  // 7. Record in payment requests
  await createPaymentRequest({
    userId,
    username: ctx.from.username || '',
    method: 'ABA',
    amount: txRecord.amount,
    txId: txRecord.trx_id,
    proofFileId: '',
    status: 'approved',
  });

  clearUserDepositState(userId);

  // 8. Send success message to customer
  await ctx.reply(
    `<b>${t(lang, 'topup_success_title')}</b>\n` +
    `━━━━━━━━━━━━━━━━━━━━\n` +
    `💰 <b>${t(lang, 'topup_success_credited')}:</b> +<code>${formatCurrency(txRecord.amount)}</code>\n` +
    `💵 <b>${t(lang, 'topup_success_balance')}:</b> <code>${formatCurrency(wallet.balance)}</code>\n` +
    `🔢 <b>${t(lang, 'topup_success_trx')}:</b> <code>${txRecord.trx_id}</code>${txRecord.apv ? ` (APV: <code>${txRecord.apv}</code>)` : ''}\n` +
    `👤 <b>${t(lang, 'topup_success_payer')}:</b> ${txRecord.payer_name || 'Customer'}\n` +
    `━━━━━━━━━━━━━━━━━━━━\n` +
    `${t(lang, 'topup_success_verified')}`,
    {
      parse_mode: 'HTML',
      ...getMainInlineKeyboard(false, lang),
    }
  );

  // 9. Notify Order Channel
  const autoNotice = [
    `⚡ <b>Auto Top-Up Approved via ABA PayWay!</b>`,
    `👤 User: @${ctx.from.username || 'unknown'} (<code>${userId}</code>)`,
    `💰 Amount: <code>+${formatCurrency(txRecord.amount)}</code>`,
    `💵 New Balance: <code>${formatCurrency(wallet.balance)}</code>`,
    `🔢 Trx ID: <code>${txRecord.trx_id}</code>`,
    `🏷 APV: <code>${txRecord.apv || 'N/A'}</code>`,
    `👤 Payer: ${txRecord.payer_name || 'Customer'}`,
  ].join('\n');

  await sendOrderNotification(ctx.telegram, autoNotice);
  await processDepositMilestoneReward(ctx.telegram, userId);

  return true;
}
