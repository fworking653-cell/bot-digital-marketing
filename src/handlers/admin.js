/**
 * ------------------------------------------------------------------
 * 🛠️ ADMIN & OWNER CONTROL CENTER (src/handlers/admin.js)
 * ------------------------------------------------------------------
 * Purpose:
 *  - Main Admin Dashboard (/admin).
 *  - Owner Setup Center (/setup) for quick profit %, price caps, brand info.
 *  - User manager (lookup, ban/unban, manual balance adjust).
 *  - Payment approvals & CSV order reports export.
 *
 * 👉 Edit this file to customize:
 *  - Admin console features, commands, or financial metrics.
 * ------------------------------------------------------------------
 */

import { Markup } from 'telegraf';
import {
  config,
  setProfitMargin,
  setCustomerPriceLimit,
  setAiProfitMargin,
  setAiCustomerPriceLimit,
  setSmmProfitMargin,
  setSmmCustomerPriceLimit,
  setBrandSetting,
  toggleAutoTopup,
  toggleMaintenanceMode,
  toggleRewardsEnabled,
} from '../config/config.js';
import {
  getOrderSummary,
  getFinancialSummary,
  getAllProfiles,
  getUserProfile,
  getAdminUserFullStats,
  findUserByQuery,
  getWallet,
  adjustWallet,
  setWalletBalance,
  getUserBanStatus,
  setUserBanStatus,
  getPaymentRequestById,
  listPendingPaymentRequests,
  countPendingPaymentRequests,
  updatePaymentRequestStatus,
  claimPendingPaymentRequest,
  getUserLanguage,
  exportOrdersCsv,
} from '../db/index.js';
import { getSupplierBalance } from '../services/tglion.js';
import { getAitoolifyBalance, getAitoolifyProducts, getAitoolifyFolder } from '../services/aitoolify.js';
import { isAdminUser } from '../middleware/auth.js';
import { processDepositMilestoneReward } from './wallet.js';
import {
  formatCurrency,
  escapeHtml,
  getCountryFlag,
  getCountryShortCode,
  calculateAiCustomerPrice,
  calculateSmmPricePer1000,
  formatSmmRate,
  isAiCustomerAllowed,
} from '../utils/formatters.js';
import {
  pendingAdminConfigByUser,
  pendingAdminUserAction,
} from '../utils/state.js';
import {
  getAdminDashboardKeyboard,
  getOwnerSetupKeyboard,
  getProfitReportKeyboard,
  getAdminProfitKeyboard,
  getAdminLimitKeyboard,
  getAdminBrandKeyboard,
  getAdminUserActionsKeyboard,
  getTopupApprovalKeyboard,
  getAdminAiControlKeyboard,
  getAdminAiProfitKeyboard,
  getAdminAiLimitKeyboard,
  getAdminSmmControlKeyboard,
  getAdminSmmProfitKeyboard,
  getAdminSmmLimitKeyboard,
  getAdminRewardsLevelsKeyboard,
} from '../keyboards/adminKeyboards.js';

/**
 * Display Admin Dashboard Overview
 */
export async function showAdminDashboard(ctx) {
  if (!isAdminUser(ctx)) {
    if (ctx.callbackQuery) await ctx.answerCbQuery('Admin access required', { show_alert: true });
    return;
  }

  // Clear any pending prompt inputs so admin is never stuck in input state
  pendingAdminConfigByUser.delete(String(ctx.from.id));
  pendingAdminUserAction.delete(String(ctx.from.id));

  // Fetch financial & store metrics in parallel for instant sub-millisecond loading
  const [finance, profiles, pendingCount] = await Promise.all([
    getFinancialSummary(),
    getAllProfiles(),
    countPendingPaymentRequests(),
  ]);
  const limitText = config.pricing.customerMaxPrice > 0
    ? formatCurrency(config.pricing.customerMaxPrice)
    : 'No limit ($0)';
  const aiLimitText = config.pricing.aiCustomerMaxPrice > 0
    ? formatCurrency(config.pricing.aiCustomerMaxPrice)
    : 'No limit ($0)';
  const smmLimitText = config.pricing.smmCustomerMaxPrice > 0
    ? `${formatCurrency(config.pricing.smmCustomerMaxPrice)}/1K`
    : 'No limit ($0)';

  const text = [
    `🎛️ <b>${config.brand.name} — Admin Control Center</b>`,
    `<i>${config.brand.tagline}</i>`,
    '────────────────────────',
    `💰 <b>Total Net Profit:</b> <code>+${formatCurrency(finance.totalProfit)}</code>`,
    `💵 <b>Total Gross Sales:</b> <code>${formatCurrency(finance.totalRevenue)}</code>`,
    `🛒 <b>Completed Orders:</b> <code>${finance.totalOrders}</code>`,
    `👥 <b>Registered Users:</b> <code>${finance.totalUsers}</code> (Profiles: ${profiles.length})`,
    `⏳ <b>Pending Top-ups:</b> <code>${pendingCount}</code>`,
    '────────────────────────',
    `📌 <b>Store Controls & Margins:</b>`,
    `• <b>🤖 AI Accounts Margin:</b> <code>${config.pricing.aiProfitMarginPercent}%</code> (Cap: ${aiLimitText})`,
    `• <b>🗳️ Social Media Margin:</b> <code>${config.pricing.smmProfitMarginPercent}%</code> (Max Rate: ${smmLimitText})`,
    `• <b>📱 Telegram Margin:</b> <code>${config.pricing.profitMarginPercent}%</code> (Cap: ${limitText})`,
    `• <b>Auto-Approve:</b> ${config.autoTopupApproval ? '🟢 Enabled' : '🔴 Manual Review'}`,
    `• <b>Maintenance:</b> ${config.maintenanceMode ? '🔴 ON (Customers blocked)' : '🟢 OFF (Store open)'}`,
    `• <b>Bank Info:</b> <code>${config.payment.abaAccountId}</code> (${config.payment.bankAccountName})`,
    '────────────────────────',
    `👇 <i>Select any quick action button below to manage your store:</i>`,
  ].join('\n');

  const keyboard = getAdminDashboardKeyboard(
    pendingCount,
    config.autoTopupApproval,
    config.pricing.profitMarginPercent,
    config.pricing.customerMaxPrice,
    config.pricing.aiProfitMarginPercent,
    config.pricing.aiCustomerMaxPrice,
    config.pricing.smmProfitMarginPercent,
    config.maintenanceMode
  );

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
 * Dedicated Store Profit & Financial Analytics Report
 */
export async function showProfitReport(ctx) {
  if (!isAdminUser(ctx)) return;
  const finance = await getFinancialSummary();
  const margin = config.pricing.profitMarginPercent;

  // Realized net profit
  const totalProfit = finance.totalProfit;
  const totalRevenue = finance.totalRevenue;
  const totalCost = finance.totalCost;

  // Top countries
  const countryLines = finance.topCountries && finance.topCountries.length
    ? finance.topCountries.map((c, idx) => {
        const flag = getCountryFlag(c.country_code, c.country_name);
        const code = getCountryShortCode(c.country_code, c.country_name);
        return `${idx + 1}. ${flag} <b>${code}</b> — Profit: <b>+${formatCurrency(c.total_profit)}</b> (${c.order_count} orders)`;
      })
    : ['<i>No orders recorded yet</i>'];

  // Example profit calculation preview
  const calc1Base = 0.50;
  const calc1Sold = (calc1Base * (1 + margin / 100)).toFixed(2);
  const calc1Profit = (calc1Sold - calc1Base).toFixed(2);

  const calc2Base = 1.00;
  const calc2Sold = (calc2Base * (1 + margin / 100)).toFixed(2);
  const calc2Profit = (calc2Sold - calc2Base).toFixed(2);

  const calc3Base = 2.00;
  const calc3Sold = (calc3Base * (1 + margin / 100)).toFixed(2);
  const calc3Profit = (calc3Sold - calc3Base).toFixed(2);

  const report = [
    `💰 <b>Store Profit & Financial Analytics</b>`,
    '',
    `💵 <b>Total Net Profit:</b> <code>+${formatCurrency(totalProfit)}</code>`,
    `📈 <b>Total Gross Sales:</b> <code>${formatCurrency(totalRevenue)}</code>`,
    `📉 <b>Total Supplier Costs:</b> <code>${formatCurrency(totalCost)}</code>`,
    `🛒 <b>Total Completed Orders:</b> <code>${finance.totalOrders}</code>`,
    '',
    `📅 <b>Today's Profit:</b> <code>+${formatCurrency(finance.todayProfit)}</code> (${finance.todayOrders} orders)`,
    `🗓️ <b>This Month's Profit:</b> <code>+${formatCurrency(finance.monthProfit)}</code> (${finance.monthOrders} orders)`,
    '',
    `📊 <b>Active Profit Margin Markup:</b> <code>${margin}%</code>`,
    '',
    `🏆 <b>Top Profitable Countries:</b>`,
    countryLines.join('\n'),
    '',
    `🧮 <b>Live Margin Pricing Breakdown (${margin}% markup):</b>`,
    `• $0.50 Base ➔ Sold at $${calc1Sold} (Your Profit: <b>+$${calc1Profit}</b>)`,
    `• $1.00 Base ➔ Sold at $${calc2Sold} (Your Profit: <b>+$${calc2Profit}</b>)`,
    `• $2.00 Base ➔ Sold at $${calc3Sold} (Your Profit: <b>+$${calc3Profit}</b>)`,
  ].join('\n');

  if (ctx.callbackQuery) {
    try {
      await ctx.editMessageText(report, {
        parse_mode: 'HTML',
        ...getProfitReportKeyboard(),
      });
      await ctx.answerCbQuery();
      return;
    } catch {}
  }

  await ctx.reply(report, {
    parse_mode: 'HTML',
    ...getProfitReportKeyboard(),
  });
}

/**
 * View Pending Top-Up Requests List
 */
export async function showPendingRequests(ctx) {
  if (!isAdminUser(ctx)) return;
  const pendingList = await listPendingPaymentRequests();

  if (!pendingList.length) {
    if (ctx.callbackQuery) {
      await ctx.answerCbQuery('✅ All caught up! No pending top-up requests.', { show_alert: true });
      return;
    }
    await ctx.reply('✅ <b>All caught up!</b>\n\nThere are no pending top-up requests waiting for approval.', {
      parse_mode: 'HTML',
      ...getAdminDashboardKeyboard(0),
    });
    return;
  }

  const buttons = pendingList.slice(0, 10).map((req) => {
    const handle = req.username ? `@${req.username}` : `User ${req.user_id}`;
    return [
      Markup.button.callback(
        `#${req.id} • ${handle} • ${formatCurrency(req.amount)} (${req.method})`,
        `admin_view_topup:${req.id}`
      ),
    ];
  });

  buttons.push([Markup.button.callback('⬅️ Back to Dashboard', 'admin_dashboard')]);

  const text = `⏳ <b>Pending Top-Up Requests (${pendingList.length})</b>\n\nSelect a request to review payment proof & approve:`;

  if (ctx.callbackQuery) {
    try {
      await ctx.editMessageText(text, { parse_mode: 'HTML', ...Markup.inlineKeyboard(buttons) });
      await ctx.answerCbQuery();
      return;
    } catch {}
  }
  await ctx.reply(text, { parse_mode: 'HTML', ...Markup.inlineKeyboard(buttons) });
}

/**
 * View Single Top-Up Request Details
 */
export async function showSingleTopUp(ctx, requestId) {
  if (!isAdminUser(ctx)) return;
  const req = await getPaymentRequestById(Number(requestId));
  if (!req) {
    if (ctx.callbackQuery) await ctx.answerCbQuery('Request not found', { show_alert: true });
    return showPendingRequests(ctx);
  }

  const caption = [
    `💰 <b>Review Top-Up Request #${req.id}</b>`,
    '',
    `👤 <b>User:</b> @${req.username || 'unknown'} (<code>${req.user_id}</code>)`,
    `💳 <b>Method:</b> ${req.method}`,
    `💵 <b>Amount:</b> <code>${formatCurrency(req.amount)}</code>`,
    `🧾 <b>TxID / Reference:</b> <code>${req.tx_id || 'None'}</code>`,
    `⏱️ <b>Date:</b> ${req.created_at}`,
    `📊 <b>Status:</b> ${req.status.toUpperCase()}`,
  ].join('\n');

  if (req.proof_file_id) {
    await ctx.replyWithPhoto(req.proof_file_id, {
      caption,
      parse_mode: 'HTML',
      ...getTopupApprovalKeyboard(req.id),
    });
  } else {
    await ctx.reply(caption, {
      parse_mode: 'HTML',
      ...getTopupApprovalKeyboard(req.id),
    });
  }
}

/**
 * Check TG-Lion & Aitoolify Supplier Account Balances
 */
export async function showSupplierApiBalance(ctx) {
  if (!isAdminUser(ctx)) return;

  // Query both supplier APIs concurrently with timeout protection
  const [tgResult, aitoResult, aitoProducts] = await Promise.all([
    getSupplierBalance().catch((e) => ({ status: 'error', message: e.message })),
    getAitoolifyBalance().catch((e) => ({ success: false, error: e.message })),
    getAitoolifyProducts().catch(() => []),
  ]);

  const inStockCount = Array.isArray(aitoProducts) ? aitoProducts.filter((p) => p.inStock).length : 0;
  const aitoTotalCount = Array.isArray(aitoProducts) ? aitoProducts.length : 0;

  const tgBalDisplay = tgResult.status === 'ok' ? `<code>${tgResult.balance}</code>` : '<code>⚠️ Checking...</code>';
  const aitoBalDisplay = aitoResult.success ? `<code>$${aitoResult.balance.toFixed(2)} ${aitoResult.currency}</code>` : '<code>⚠️ Error</code>';

  const balanceText = [
    `⚡ <b>SUPPLIER APIs & RESELLER STATUS</b>`,
    '────────────────────────',
    `🤖 <b>Aitoolify Studio (AI Tools & Software):</b>`,
    `• <b>Reseller Balance:</b> ${aitoBalDisplay}`,
    `• <b>Products In Stock:</b> <code>${inStockCount} / ${aitoTotalCount} items</code>`,
    `• <b>Endpoint:</b> <code>${config.aitoolify.baseUrl}</code>`,
    `• <b>Status:</b> ${aitoResult.success ? '🟢 Online & Ready' : '🔴 Connection issue'}`,
    '────────────────────────',
    `📱 <b>TG-Lion (Telegram Accounts):</b>`,
    `• <b>Balance:</b> ${tgBalDisplay}`,
    `• <b>Reseller ID:</b> <code>${config.tgLion.yourId}</code>`,
    `• <b>Status:</b> ${tgResult.status === 'ok' ? '🟢 Online & Ready' : '🟡 Stock Syncing'}`,
  ].join('\n');

  if (ctx.callbackQuery) {
    try {
      await ctx.editMessageText(balanceText, {
        parse_mode: 'HTML',
        ...Markup.inlineKeyboard([[Markup.button.callback('⬅️ Back to Dashboard', 'admin_dashboard')]]),
      });
      await ctx.answerCbQuery().catch(() => {});
      return;
    } catch {}
  }

  await ctx.reply(balanceText, {
    parse_mode: 'HTML',
    ...Markup.inlineKeyboard([[Markup.button.callback('⬅️ Back to Dashboard', 'admin_dashboard')]]),
  });
}

/**
 * Display Standard Admin Help Manual
 */
export async function showAdminHelp(ctx) {
  if (!isAdminUser(ctx)) return;

  const helpText = [
    `🛠 <b>Standard Admin Commands & Syntax</b>`,
    '',
    `📊 <b>Dashboard & Analytics:</b>`,
    `• <code>/admin</code> — Open main admin console`,
    `• <code>/stats</code> — View quick order & revenue stats`,
    `• <code>/export</code> — Download full <code>orders_export.csv</code> report`,
    `• <code>/backup</code> — Download live <code>bot.db</code> SQLite backup`,
    `• <code>/api_balance</code> — Check live TG-Lion balance`,
    '',
    `👥 <b>User & Wallet Controls:</b>`,
    `• <code>/user &lt;id or username&gt;</code> — Lookup user profile & manage`,
    `• <code>/topup &lt;userId&gt; &lt;amount&gt;</code> — Add funds to user wallet`,
    `• <code>/setbalance &lt;userId&gt; &lt;amount&gt;</code> — Set exact user balance`,
    `• <code>/ban &lt;userId&gt;</code> — Suspend user access`,
    `• <code>/unban &lt;userId&gt;</code> — Restore user access`,
    '',
    `⚙️ <b>Store & Pricing Configuration:</b>`,
    `• <code>/ai_admin</code> — Open AI Accounts control panel`,
    `• <code>/ai_profit &lt;percent&gt;</code> — Set AI Accounts profit margin %`,
    `• <code>/ai_limit &lt;price&gt;</code> — Set AI Accounts max price cap`,
    `• <code>/smm_admin</code> — Open Social Media Services (SMM) control panel`,
    `• <code>/smm_profit &lt;percent&gt;</code> — Set Social Media profit margin %`,
    `• <code>/smm_limit &lt;price&gt;</code> — Set Social Media max rate cap ($/1K)`,
    `• <code>/set_markup &lt;percent&gt;</code> — Update TG account profit %`,
    `• <code>/set_limit &lt;price&gt;</code> — Set TG account price cap`,
    `• <code>/pending</code> — Review pending deposit receipts`,
    `• <code>/broadcast &lt;message&gt;</code> — Send mass announcement to all users`,
  ].join('\n');

  if (ctx.callbackQuery) {
    try {
      await ctx.editMessageText(helpText, {
        parse_mode: 'HTML',
        ...Markup.inlineKeyboard([[Markup.button.callback('⬅️ Back to Dashboard', 'admin_dashboard')]]),
      });
      await ctx.answerCbQuery();
      return;
    } catch {}
  }

  await ctx.reply(helpText, {
    parse_mode: 'HTML',
    ...Markup.inlineKeyboard([[Markup.button.callback('⬅️ Back to Dashboard', 'admin_dashboard')]]),
  });
}

/**
 * Initiate Broadcast to all users
 */
export async function beginBroadcast(ctx) {
  if (!isAdminUser(ctx)) return;
  pendingAdminConfigByUser.set(String(ctx.from.id), {
    type: 'broadcast',
    label: 'broadcast message',
  });

  if (ctx.callbackQuery) await ctx.answerCbQuery();
  await ctx.reply(
    `📢 <b>Send Broadcast Announcement</b>\n\n` +
    `Type the message you want to broadcast to all active bot users:\n` +
    `<i>(HTML formatting is supported)</i>`,
    {
      parse_mode: 'HTML',
      ...Markup.inlineKeyboard([[Markup.button.callback('❌ Cancel', 'admin_dashboard')]]),
    }
  );
}

/**
 * Execute Mass Broadcast Message
 */
export async function executeBroadcast(ctx, messageText) {
  if (!isAdminUser(ctx)) return;
  const profiles = await getAllProfiles();

  await ctx.reply(`📢 <b>Broadcasting to ${profiles.length} users...</b>`, { parse_mode: 'HTML' });

  let sent = 0;
  let failed = 0;

  for (const user of profiles) {
    try {
      await ctx.telegram.sendMessage(user.telegram_id, messageText, { parse_mode: 'HTML' });
      sent++;
    } catch {
      failed++;
    }
  }

  await ctx.reply(
    `✅ <b>Broadcast Finished!</b>\n\n` +
    `• Delivered: <b>${sent}</b> users\n` +
    `• Failed / Blocked: <b>${failed}</b> users`,
    {
      parse_mode: 'HTML',
      ...getAdminDashboardKeyboard(),
    }
  );
}

/**
 * Export Orders to CSV
 */
export async function exportCsv(ctx) {
  if (!isAdminUser(ctx)) return;
  if (ctx.callbackQuery) await ctx.answerCbQuery('Generating CSV...');

  const exportPath = await exportOrdersCsv();
  await ctx.replyWithDocument(
    { source: exportPath, filename: 'orders_export.csv' },
    { caption: '📊 Exported Orders CSV Report' }
  );
}

/**
 * Backup Live SQLite Database (bot.db) directly to Admin Telegram Chat
 */
export async function backupDatabase(ctx) {
  if (!isAdminUser(ctx)) return;
  if (ctx.callbackQuery) await ctx.answerCbQuery('💾 Preparing database backup...').catch(() => {});

  try {
    const fs = await import('fs');
    const path = await import('path');
    const { run } = await import('../db/index.js');

    // Flush WAL transactions cleanly into main bot.db before sending
    await run('PRAGMA wal_checkpoint(FULL);');

    const dbPath = path.resolve('data/bot.db');
    if (!fs.existsSync(dbPath)) {
      await ctx.reply('⚠️ Database file not found.');
      return;
    }

    const stats = fs.statSync(dbPath);
    const sizeKb = (stats.size / 1024).toFixed(1);
    const [finance, profiles] = await Promise.all([
      getFinancialSummary(),
      getAllProfiles(),
    ]);

    const dateTag = new Date().toISOString().slice(0, 10);
    const caption = [
      `💾 <b>DATABASE BACKUP READY</b>`,
      `━━━━━━━━━━━━━━━━━━━━`,
      `📁 <b>File:</b> <code>bot_${dateTag}.db</code> (${sizeKb} KB)`,
      `👥 <b>Users:</b> <code>${profiles.length}</code> | 🛒 <b>Orders:</b> <code>${finance.totalOrders}</code>`,
      `💰 <b>Total Revenue:</b> <code>${formatCurrency(finance.totalRevenue)}</code>`,
      `━━━━━━━━━━━━━━━━━━━━`,
      `<i>Keep this file safe! It contains all customer balances & order history.</i>`,
    ].join('\n');

    await ctx.replyWithDocument(
      { source: dbPath, filename: `tg_market_backup_${dateTag}.db` },
      { caption, parse_mode: 'HTML' }
    );
  } catch (err) {
    console.error('Database backup error:', err);
    await ctx.reply(`❌ Backup failed: ${err.message}`);
  }
}

/**
 * Store Owner Control & Setup Center
 */
export async function showOwnerSetupCenter(ctx) {
  if (!isAdminUser(ctx)) return;
  pendingAdminConfigByUser.delete(String(ctx.from.id));
  pendingAdminUserAction.delete(String(ctx.from.id));

  const limitText = config.pricing.customerMaxPrice > 0 ? formatCurrency(config.pricing.customerMaxPrice) : 'No limit';

  const text = [
    `⚙️ <b>Store Owner Control & Setup Center</b>`,
    `<i>Configure all your bot store settings live from Telegram:</i>`,
    '────────────────────────',
    `📈 <b>Profit Margin:</b> <code>${config.pricing.profitMarginPercent}%</code> (Quick 10% - 200% Buttons)`,
    `⚙️ <b>Customer Price Cap:</b> <code>${limitText}</code>`,
    `🏦 <b>Bank Name:</b> <code>${config.payment.bankAccountName}</code>`,
    `💳 <b>ABA Account ID:</b> <code>${config.payment.abaAccountId}</code>`,
    `🪙 <b>Binance USDT Address:</b> <code>${config.payment.binanceId}</code>`,
    `⚡ <b>Auto-Approve Top-ups:</b> ${config.autoTopupApproval ? '🟢 Enabled (Instant)' : '🔴 Disabled (Manual Review)'}`,
    `🏷️ <b>Store Brand Name:</b> <code>${config.brand.name}</code>`,
    `✍️ <b>Store Tagline:</b> <i>${config.brand.tagline}</i>`,
    `📞 <b>Support Contact:</b> <code>${config.brand.supportContact}</code>`,
    '────────────────────────',
    `👇 <i>Tap any button below to update settings:</i>`,
  ].join('\n');

  const keyboard = getOwnerSetupKeyboard(
    config.autoTopupApproval,
    config.pricing.profitMarginPercent,
    config.pricing.customerMaxPrice
  );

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
 * Toggle Auto Top-up Approval
 */
export async function toggleAutoTopupAction(ctx) {
  if (!isAdminUser(ctx)) return;
  const nextVal = await toggleAutoTopup();
  if (ctx.callbackQuery) {
    await ctx.answerCbQuery(`⚡ Auto-Approval is now ${nextVal ? '🟢 ON' : '🔴 OFF'}!`, { show_alert: true });
    // Re-render dashboard or setup center
    return showAdminDashboard(ctx);
  }
  await ctx.reply(`⚡ <b>Auto-Approval is now ${nextVal ? '🟢 ON (Instant Top-ups)' : '🔴 OFF (Manual Review)'}</b>`, {
    parse_mode: 'HTML',
    ...getAdminDashboardKeyboard(),
  });
}

export async function toggleMaintenanceModeAction(ctx) {
  if (!isAdminUser(ctx)) return;

  try {
    const enabled = await toggleMaintenanceMode();
    if (ctx.callbackQuery) {
      await ctx.answerCbQuery(
        `🛠️ Maintenance mode is now ${enabled ? 'ON' : 'OFF'}.`,
        { show_alert: true }
      );
      return showAdminDashboard(ctx);
    }

    await ctx.reply(`🛠️ <b>Maintenance mode is now ${enabled ? 'ON' : 'OFF'}.</b>`, {
      parse_mode: 'HTML',
      ...getAdminDashboardKeyboard(),
    });
  } catch (err) {
    console.error('Failed to toggle maintenance mode:', err);
    if (ctx.callbackQuery) {
      await ctx.answerCbQuery('Could not update maintenance mode. Please try again.', { show_alert: true });
    } else {
      await ctx.reply('Could not update maintenance mode. Please try again.');
    }
  }
}

/**
 * Show Rewards & VIP Level Limits Control Panel
 */
export async function showRewardsLevelsControl(ctx) {
  if (!isAdminUser(ctx)) return;
  pendingAdminConfigByUser.delete(String(ctx.from.id));
  pendingAdminUserAction.delete(String(ctx.from.id));

  const r = config.rewards || { enabled: true, threshold: 50, amount: 1 };
  const l = config.levels || { silver: 20, gold: 50, diamond: 100 };

  const text = [
    `🎁 <b>Top-Up Rewards & VIP Level Limits</b>`,
    `━━━━━━━━━━━━━━━━━━━━`,
    `<b>💰 Auto Top-Up Milestone Reward:</b>`,
    `• Status: ${r.enabled ? '🟢 <b>ON</b>' : '🔴 <b>OFF</b>'}`,
    `• Every <code>${formatCurrency(r.threshold)}</code> deposited → <b>+${formatCurrency(r.amount)}</b> auto bonus`,
    ``,
    `<b>🏆 VIP Level Spending Thresholds:</b>`,
    `• ✨ New Member: <code>$0.00</code>`,
    `• 🥉 Bronze Member: <code>&gt; $0.00</code>`,
    `• 🥈 Silver Member: <code>${formatCurrency(l.silver)}+</code>`,
    `• 🥇 Gold VIP: <code>${formatCurrency(l.gold)}+</code>`,
    `• 💎 Diamond VIP: <code>${formatCurrency(l.diamond)}+</code>`,
    `━━━━━━━━━━━━━━━━━━━━`,
    `👇 <i>Tap any button below to update (saved permanently to database):</i>`,
  ].join('\n');

  const keyboard = getAdminRewardsLevelsKeyboard(
    r.enabled,
    r.threshold,
    r.amount,
    l.silver,
    l.gold,
    l.diamond
  );

  if (ctx.callbackQuery) {
    try {
      await ctx.editMessageText(text, { parse_mode: 'HTML', ...keyboard });
      await ctx.answerCbQuery();
      return;
    } catch {}
  }
  await ctx.reply(text, { parse_mode: 'HTML', ...keyboard });
}

export async function toggleRewardsAction(ctx) {
  if (!isAdminUser(ctx)) return;
  const enabled = await toggleRewardsEnabled();
  if (ctx.callbackQuery) {
    await ctx.answerCbQuery(`🎁 Auto Top-Up Reward is now ${enabled ? 'ON' : 'OFF'}!`, { show_alert: true });
    return showRewardsLevelsControl(ctx);
  }
  await ctx.reply(`🎁 <b>Auto Top-Up Reward is now ${enabled ? 'ON' : 'OFF'}.</b>`, { parse_mode: 'HTML' });
  return showRewardsLevelsControl(ctx);
}

export async function promptRewardThreshold(ctx) {
  if (!isAdminUser(ctx)) return;
  pendingAdminConfigByUser.set(String(ctx.from.id), {
    type: 'custom_reward_threshold',
    label: 'Top-Up Reward Threshold ($)',
  });
  if (ctx.callbackQuery) await ctx.answerCbQuery();
  await ctx.reply(
    `🎯 <b>Set Top-Up Reward Threshold</b>\n\n` +
    `Current: <code>${formatCurrency(config.rewards?.threshold ?? 50)}</code>\n\n` +
    `Send the cumulative deposit amount (USD) required for each bonus (e.g. <code>25</code>, <code>50</code>, <code>100</code>):`,
    {
      parse_mode: 'HTML',
      ...Markup.inlineKeyboard([[Markup.button.callback('❌ Cancel', 'admin_rewards_levels')]]),
    }
  );
}

export async function promptRewardAmount(ctx) {
  if (!isAdminUser(ctx)) return;
  pendingAdminConfigByUser.set(String(ctx.from.id), {
    type: 'custom_reward_amount',
    label: 'Top-Up Reward Bonus Amount ($)',
  });
  if (ctx.callbackQuery) await ctx.answerCbQuery();
  await ctx.reply(
    `💵 <b>Set Top-Up Reward Bonus Amount</b>\n\n` +
    `Current: <code>${formatCurrency(config.rewards?.amount ?? 1)}</code>\n\n` +
    `Send the free bonus amount (USD) awarded per milestone (e.g. <code>0.50</code>, <code>1</code>, <code>2</code>, <code>5</code>):`,
    {
      parse_mode: 'HTML',
      ...Markup.inlineKeyboard([[Markup.button.callback('❌ Cancel', 'admin_rewards_levels')]]),
    }
  );
}

export async function promptLevelThreshold(ctx, tier) {
  if (!isAdminUser(ctx)) return;
  const cleanTier = ['silver', 'gold', 'diamond'].includes(tier) ? tier : 'silver';
  const tierLabels = { silver: '🥈 Silver Member', gold: '🥇 Gold VIP', diamond: '💎 Diamond VIP' };
  const currentVal = Number(config.levels?.[cleanTier] ?? 20);
  pendingAdminConfigByUser.set(String(ctx.from.id), {
    type: `custom_level_${cleanTier}`,
    label: `${tierLabels[cleanTier]} Minimum Spend ($)`,
  });
  if (ctx.callbackQuery) await ctx.answerCbQuery();
  await ctx.reply(
    `🏆 <b>Set ${tierLabels[cleanTier]} Spending Limit</b>\n\n` +
    `Current minimum spend: <code>${formatCurrency(currentVal)}</code>\n\n` +
    `Send the new minimum total spend (USD) required for ${tierLabels[cleanTier]} (e.g. <code>20</code>, <code>50</code>, <code>100</code>, <code>200</code>):`,
    {
      parse_mode: 'HTML',
      ...Markup.inlineKeyboard([[Markup.button.callback('❌ Cancel', 'admin_rewards_levels')]]),
    }
  );
}

/**
 * Prompt for Custom Profit Percent
 */
export async function promptCustomProfit(ctx) {
  if (!isAdminUser(ctx)) return;
  pendingAdminConfigByUser.set(String(ctx.from.id), {
    type: 'custom_profit',
    label: 'Custom Profit Margin (%)',
  });
  if (ctx.callbackQuery) await ctx.answerCbQuery();
  await ctx.reply(
    `📈 <b>Set Custom Profit Margin</b>\n\n` +
    `Current Margin: <code>${config.pricing.profitMarginPercent}%</code>\n\n` +
    `Please type your desired profit percentage (e.g. <code>15</code> for 15%, <code>35</code> for 35%, <code>85</code> for 85%):`,
    {
      parse_mode: 'HTML',
      ...Markup.inlineKeyboard([[Markup.button.callback('❌ Cancel', 'admin_profit_menu')]]),
    }
  );
}

/**
 * Prompt for Custom Price Limit
 */
export async function promptCustomLimit(ctx) {
  if (!isAdminUser(ctx)) return;
  pendingAdminConfigByUser.set(String(ctx.from.id), {
    type: 'custom_limit',
    label: 'Custom Price Limit ($)',
  });
  if (ctx.callbackQuery) await ctx.answerCbQuery();
  await ctx.reply(
    `⚙️ <b>Set Custom Price Limit</b>\n\n` +
    `Current Limit: <code>${config.pricing.customerMaxPrice > 0 ? formatCurrency(config.pricing.customerMaxPrice) : 'No limit'}</code>\n\n` +
    `Please type the maximum allowed price in USD (e.g. <code>1.75</code>, or <code>0</code> for no limit):`,
    {
      parse_mode: 'HTML',
      ...Markup.inlineKeyboard([[Markup.button.callback('❌ Cancel', 'admin_limit_menu')]]),
    }
  );
}

/**
 * Show Profit Margin Selector (10% to 100% Quick Buttons + Highlights)
 */
export async function showProfitMenu(ctx) {
  if (!isAdminUser(ctx)) return;
  pendingAdminConfigByUser.delete(String(ctx.from.id));
  pendingAdminUserAction.delete(String(ctx.from.id));
  const margin = config.pricing.profitMarginPercent;

  // Real pricing examples for the owner
  const calc1Base = 0.50;
  const calc1Sold = (calc1Base * (1 + margin / 100)).toFixed(2);
  const calc1Profit = (calc1Sold - calc1Base).toFixed(2);

  const calc2Base = 1.00;
  const calc2Sold = (calc2Base * (1 + margin / 100)).toFixed(2);
  const calc2Profit = (calc2Sold - calc2Base).toFixed(2);

  const text = [
    `📈 <b>Store Profit Margin Control (10% - 200%)</b>`,
    '',
    `📌 <b>Active Margin:</b> <code>${margin}%</code> (marked with ✅ below)`,
    `<i>Customer Price = Base Cost × (1 + ${margin}%)</i>`,
    '',
    `💡 <b>Live Pricing Examples with ${margin}%:</b>`,
    `• $0.50 Supplier Cost ➔ Sell at <b>$${calc1Sold}</b> (Profit: <b>+$${calc1Profit}</b>)`,
    `• $1.00 Supplier Cost ➔ Sell at <b>$${calc2Sold}</b> (Profit: <b>+$${calc2Profit}</b>)`,
    '',
    `👇 <i>Tap any profit % button below to set instantly:</i>`,
  ].join('\n');

  const keyboard = getAdminProfitKeyboard(margin);

  if (ctx.callbackQuery) {
    try {
      await ctx.editMessageText(text, { parse_mode: 'HTML', ...keyboard });
      await ctx.answerCbQuery();
      return;
    } catch {}
  }
  await ctx.reply(text, { parse_mode: 'HTML', ...keyboard });
}

/**
 * Set Profit Margin
 */
export async function setProfit(ctx, value) {
  if (!isAdminUser(ctx)) return;
  const updated = await setProfitMargin(value);
  if (ctx.callbackQuery) {
    await ctx.answerCbQuery(`✅ Profit margin set to ${updated}%!`, { show_alert: true });
    return showProfitMenu(ctx);
  }
  await ctx.reply(`✅ <b>Profit margin updated to ${updated}%</b>\nCustomer Price = Base Price × (1 + ${updated}%)`, {
    parse_mode: 'HTML',
    ...getAdminDashboardKeyboard(),
  });
}

/**
 * Show Price Limit Selector
 */
export async function showLimitMenu(ctx) {
  if (!isAdminUser(ctx)) return;
  pendingAdminConfigByUser.delete(String(ctx.from.id));
  pendingAdminUserAction.delete(String(ctx.from.id));
  const currentLimit = config.pricing.customerMaxPrice;
  const limitText = currentLimit > 0 ? formatCurrency(currentLimit) : 'No limit ($0)';

  const text = [
    `⚙️ <b>Customer Max Price Limit Control</b>`,
    '',
    `📌 <b>Active Price Cap:</b> <code>${limitText}</code> (marked with ✅ below)`,
    `<i>Telegram accounts priced above this amount will be hidden from users.</i>`,
    '',
    `👇 <i>Select a maximum price limit or type a custom amount:</i>`,
  ].join('\n');

  const keyboard = getAdminLimitKeyboard(currentLimit);

  if (ctx.callbackQuery) {
    try {
      await ctx.editMessageText(text, { parse_mode: 'HTML', ...keyboard });
      await ctx.answerCbQuery();
      return;
    } catch {}
  }
  await ctx.reply(text, { parse_mode: 'HTML', ...keyboard });
}

/**
 * Set Price Limit
 */
export async function setLimit(ctx, value) {
  if (!isAdminUser(ctx)) return;
  const updated = await setCustomerPriceLimit(value);
  const label = updated > 0 ? formatCurrency(updated) : 'No limit';
  if (ctx.callbackQuery) {
    await ctx.answerCbQuery(`✅ Price limit set to ${label}!`, { show_alert: true });
    return showLimitMenu(ctx);
  }
  await ctx.reply(`✅ <b>Customer price limit updated to: ${label}</b>`, {
    parse_mode: 'HTML',
    ...getAdminDashboardKeyboard(),
  });
}

/**
 * Show Brand Customization Menu
 */
export async function showBrandMenu(ctx) {
  if (!isAdminUser(ctx)) return;
  const text = [
    `🏷️ <b>Store Branding & Payment Settings</b>`,
    '',
    `• Store Name: <b>${config.brand.name}</b>`,
    `• Tagline: <i>${config.brand.tagline}</i>`,
    `• Support: <code>${config.brand.supportContact}</code>`,
    `• Bank Account: <b>${config.payment.bankAccountName}</b>`,
    `• ABA ID: <code>${config.payment.abaAccountId}</code>`,
    `• Binance ID: <code>${config.payment.binanceId}</code>`,
    '',
    `Select a setting below to edit:`,
  ].join('\n');

  if (ctx.callbackQuery) {
    try {
      await ctx.editMessageText(text, { parse_mode: 'HTML', ...getAdminBrandKeyboard() });
      await ctx.answerCbQuery();
      return;
    } catch {}
  }
  await ctx.reply(text, { parse_mode: 'HTML', ...getAdminBrandKeyboard() });
}

/**
 * Prompt Admin for Setting Input
 */
export async function beginBrandConfig(ctx, type, label) {
  if (!isAdminUser(ctx)) return;
  pendingAdminConfigByUser.set(String(ctx.from.id), { type, label });
  if (ctx.callbackQuery) await ctx.answerCbQuery();
  await ctx.reply(`✏️ Please send the new <b>${label}</b> in the chat now:`, {
    parse_mode: 'HTML',
    ...Markup.inlineKeyboard([[Markup.button.callback('❌ Cancel', 'admin_dashboard')]]),
  });
}

/**
 * Show Users List for Management with Smart Pagination
 */
export async function showUserList(ctx, page = 1) {
  if (!isAdminUser(ctx)) return;
  pendingAdminConfigByUser.delete(String(ctx.from.id));
  pendingAdminUserAction.delete(String(ctx.from.id));

  const profiles = await getAllProfiles();
  const PAGE_SIZE = 8;
  const totalPages = Math.max(1, Math.ceil(profiles.length / PAGE_SIZE));
  const safePage = Math.min(Math.max(Number(page) || 1, 1), totalPages);
  const start = (safePage - 1) * PAGE_SIZE;
  const pageItems = profiles.slice(start, start + PAGE_SIZE);

  const buttons = pageItems.map((user) => {
    const handle = user.username ? `@${user.username}` : user.first_name || 'User';
    return [Markup.button.callback(`${handle} (ID: ${user.telegram_id})`, `admin_user:${user.telegram_id}`)];
  });

  const navRow = [];
  if (safePage > 1) {
    navRow.push(Markup.button.callback('◀ Prev', `admin_users_page:${safePage - 1}`));
  }
  navRow.push(Markup.button.callback(`📄 ${safePage} / ${totalPages}`, 'noop'));
  if (safePage < totalPages) {
    navRow.push(Markup.button.callback('Next ▶', `admin_users_page:${safePage + 1}`));
  }
  if (navRow.length > 0) buttons.push(navRow);

  buttons.push([
    Markup.button.callback('🔍 Search User', 'admin_search_user_prompt'),
    Markup.button.callback('⬅️ Back to Dashboard', 'admin_dashboard'),
  ]);

  const text = `👥 <b>User Management (Total: ${profiles.length})</b>\n\nPage <b>${safePage} / ${totalPages}</b>\nSelect any user to manage their balance or ban status:`;

  if (ctx.callbackQuery) {
    try {
      await ctx.editMessageText(text, { parse_mode: 'HTML', ...Markup.inlineKeyboard(buttons) });
      await ctx.answerCbQuery();
      return;
    } catch {}
  }
  await ctx.reply(text, { parse_mode: 'HTML', ...Markup.inlineKeyboard(buttons) });
}

/**
 * Prompt for user search
 */
export async function promptUserSearch(ctx) {
  if (!isAdminUser(ctx)) return;
  pendingAdminConfigByUser.set(String(ctx.from.id), {
    type: 'search_user',
    label: 'User ID or @Username to search',
  });
  if (ctx.callbackQuery) await ctx.answerCbQuery();
  await ctx.reply('🔍 <b>Search User:</b>\n\nPlease send the <b>Telegram User ID</b> or <b>@username</b>:', {
    parse_mode: 'HTML',
    ...Markup.inlineKeyboard([[Markup.button.callback('❌ Cancel', 'admin_users')]]),
  });
}

/**
 * Resolves VIP level badge & next-tier progress for admin view
 */
function resolveAdminUserLevel(totalSpent = 0) {
  const spent = Number(totalSpent || 0);
  const silverMin = Number(config.levels?.silver || 20);
  const goldMin = Number(config.levels?.gold || 50);
  const diamondMin = Number(config.levels?.diamond || 100);
  if (spent >= diamondMin) return { label: '💎 Diamond VIP', next: null };
  if (spent >= goldMin) return { label: '🥇 Gold VIP', next: { name: 'Diamond VIP', remaining: Math.max(0, diamondMin - spent) } };
  if (spent >= silverMin) return { label: '🥈 Silver Member', next: { name: 'Gold VIP', remaining: Math.max(0, goldMin - spent) } };
  if (spent > 0) return { label: '🥉 Bronze Member', next: { name: 'Silver', remaining: Math.max(0, silverMin - spent) } };
  return { label: '✨ New Member', next: { name: 'Bronze', remaining: 0.01 } };
}

function formatAdminDate(dateStr) {
  if (!dateStr) return 'N/A';
  const raw = String(dateStr).trim();
  const normalized = raw.includes('T') ? raw : `${raw.replace(' ', 'T')}Z`;
  const d = new Date(normalized);
  if (Number.isNaN(d.getTime())) return raw.slice(0, 10);
  return d.toISOString().slice(0, 16).replace('T', ' ');
}

function formatLangLabel(langCode) {
  if (langCode === 'km') return '🇰🇭 Khmer';
  if (langCode === 'zh') return '🇨🇳 Chinese';
  return '🇬🇧 English';
}

/**
 * Show Single User Details & Actions (Full Profile, VIP Level, Spend, Profit & Deposits)
 */
export async function showUserDetails(ctx, userId) {
  if (!isAdminUser(ctx)) return;
  const uid = Number(userId);
  const [profile, wallet, banStatus, stats] = await Promise.all([
    getUserProfile(uid),
    getWallet(uid),
    getUserBanStatus(uid),
    getAdminUserFullStats(uid),
  ]);

  const level = resolveAdminUserLevel(stats.totalSpent);
  const fullName = `${profile?.first_name || ''} ${profile?.last_name || ''}`.trim() || 'N/A';
  const usernameText = profile?.username ? `@${escapeHtml(profile.username)}` : 'none';
  const avgOrder = stats.totalOrders > 0 ? stats.totalSpent / stats.totalOrders : 0;

  let lastOrderLine = 'None yet';
  if (stats.lastOrder) {
    const lo = stats.lastOrder;
    const itemLabel = lo.delivery_type === 'telegram_account' || !lo.delivery_type
      ? `${getCountryFlag(lo.country_code, lo.country_name)} ${escapeHtml(lo.country_code || lo.country_name || 'TG')}`
      : escapeHtml((lo.product_name || lo.country_name || 'Digital').slice(0, 26));
    lastOrderLine = `${itemLabel} • <code>${formatCurrency(lo.price)}</code> (${formatAdminDate(lo.created_at)})`;
  }

  const lines = [
    `👤 <b>User Details</b>`,
    `━━━━━━━━━━━━━━━━━━━━`,
    `• <b>Username:</b> ${usernameText}`,
    `• <b>Name:</b> ${escapeHtml(fullName)}`,
    `• <b>Telegram ID:</b> <code>${uid}</code>`,
    `• <b>Language:</b> ${formatLangLabel(profile?.language)}`,
    `• <b>Status:</b> ${banStatus.is_banned ? `🚫 <b>BANNED</b>${banStatus.reason ? ` (<i>${escapeHtml(banStatus.reason)}</i>)` : ''}` : '✅ <b>Active</b>'}`,
    `• <b>Member Since:</b> <code>${formatAdminDate(profile?.created_at)}</code>`,
    `• <b>Last Active:</b> <code>${formatAdminDate(profile?.updated_at)}</code>`,
    ``,
    `🏆 <b>VIP Level & Spending</b>`,
    `━━━━━━━━━━━━━━━━━━━━`,
    `• <b>Level:</b> ${level.label}`,
    ...(level.next
      ? [`• <b>Next Tier:</b> <code>${formatCurrency(level.next.remaining)}</code> more → ${level.next.name}`]
      : [`• <b>Next Tier:</b> MAX LEVEL 🎉`]),
    `• <b>Wallet Balance:</b> <code>${formatCurrency(wallet?.balance || 0)}</code>`,
    `• <b>Total Spent:</b> <code>${formatCurrency(stats.totalSpent)}</code>`,
    `• <b>Total Orders:</b> <code>${stats.totalOrders}</code> (Avg: <code>${formatCurrency(avgOrder)}</code>)`,
    `• <b>Orders Breakdown:</b> TG <code>${stats.breakdown.tg}</code> • AI <code>${stats.breakdown.ai}</code> • SMM <code>${stats.breakdown.smm}</code>`,
    `• <b>Net Profit Generated:</b> <code>+${formatCurrency(stats.totalProfit)}</code>`,
    ``,
    `💳 <b>Deposits & Rewards</b>`,
    `━━━━━━━━━━━━━━━━━━━━`,
    `• <b>Total Deposited:</b> <code>${formatCurrency(stats.totalDeposited)}</code> (${stats.totalDeposits} approved)`,
    ...(stats.pendingDeposits > 0
      ? [`• <b>Pending Top-ups:</b> ⏳ <code>${stats.pendingDeposits}</code> (<code>${formatCurrency(stats.pendingAmount)}</code>)`]
      : []),
    `• <b>Rewards Earned:</b> <code>${formatCurrency(stats.totalRewarded)}</code> (${stats.totalRewards}x)`,
    `• <b>Last Order:</b> ${lastOrderLine}`,
  ];

  const text = lines.join('\n');
  const keyboard = getAdminUserActionsKeyboard(uid, banStatus.is_banned);

  if (ctx.callbackQuery) {
    try {
      await ctx.editMessageText(text, { parse_mode: 'HTML', ...keyboard });
      await ctx.answerCbQuery();
      return;
    } catch {}
  }
  await ctx.reply(text, { parse_mode: 'HTML', ...keyboard });
}

/**
 * Toggle User Ban Status
 */
export async function toggleUserBan(ctx, userId) {
  if (!isAdminUser(ctx)) return;
  const status = await getUserBanStatus(Number(userId));
  const nextVal = !status.is_banned;
  await setUserBanStatus(Number(userId), nextVal, nextVal ? 'Banned by admin' : 'Unbanned');
  if (ctx.callbackQuery) await ctx.answerCbQuery(nextVal ? 'User Banned' : 'User Unbanned');
  await showUserDetails(ctx, userId);
}

/**
 * Adjust User Balance by Delta
 */
export async function adjustUserBal(ctx, userId, delta) {
  if (!isAdminUser(ctx)) return;
  const updated = await adjustWallet(Number(userId), Number(delta));
  if (ctx.callbackQuery) {
    await ctx.answerCbQuery(`✅ Added ${formatCurrency(delta)}! New Balance: ${formatCurrency(updated.balance)}`, { show_alert: true });
  } else {
    await ctx.reply(`✅ Added ${formatCurrency(delta)} to User <code>${userId}</code>.\nNew Balance: <code>${formatCurrency(updated.balance)}</code>`, {
      parse_mode: 'HTML',
    });
  }
  await showUserDetails(ctx, userId);
}

/**
 * Prompt Admin to Set Exact Balance
 */
export async function promptSetBalance(ctx, userId) {
  if (!isAdminUser(ctx)) return;
  pendingAdminUserAction.set(String(ctx.from.id), {
    type: 'set_balance',
    targetUserId: Number(userId),
  });
  if (ctx.callbackQuery) await ctx.answerCbQuery();
  await ctx.reply(`✏️ Send the new wallet balance (in USD) for User <code>${userId}</code>. Example: <code>25.50</code>`, {
    parse_mode: 'HTML',
    ...Markup.inlineKeyboard([[Markup.button.callback('❌ Cancel', 'admin_users')]]),
  });
}

/**
 * Clear User Balance to 0
 */
export async function clearUserBal(ctx, userId) {
  if (!isAdminUser(ctx)) return;
  await setWalletBalance(Number(userId), 0);
  if (ctx.callbackQuery) {
    await ctx.answerCbQuery('🗑️ Wallet balance reset to $0.00', { show_alert: true });
  } else {
    await ctx.reply(`🗑️ Wallet balance for User <code>${userId}</code> reset to <b>$0.00</b>.`, {
      parse_mode: 'HTML',
    });
  }
  await showUserDetails(ctx, userId);
}

/**
 * Approve Top-Up Request (Atomically locked so rapid double-clicks can never double-credit)
 */
export async function approveTopUp(ctx, requestId) {
  if (!isAdminUser(ctx)) return;
  const { claimed, request } = await claimPendingPaymentRequest(Number(requestId), 'approved');
  if (!request || !claimed) {
    if (ctx.callbackQuery) {
      await ctx.answerCbQuery(
        request ? `Request already ${request.status}` : 'Request not found',
        { show_alert: true }
      ).catch(() => {});
    }
    return;
  }

  const amount = Number(request.amount || 0);
  const wallet = await adjustWallet(request.user_id, amount);

  if (ctx.callbackQuery) {
    await ctx.answerCbQuery(`✅ Approved +${formatCurrency(amount)}!`).catch(() => {});
    try {
      if (ctx.callbackQuery.message.caption) {
        await ctx.editMessageCaption(
          `${ctx.callbackQuery.message.caption}\n\n✅ <b>STATUS: APPROVED (+${formatCurrency(amount)})</b> by Admin`,
          { parse_mode: 'HTML' }
        );
      } else {
        await ctx.editMessageText(
          `${ctx.callbackQuery.message.text}\n\n✅ <b>STATUS: APPROVED (+${formatCurrency(amount)})</b> by Admin`,
          { parse_mode: 'HTML' }
        );
      }
    } catch {}
  } else {
    await ctx.reply(`✅ Top-up request <b>#${requestId}</b> approved for User <code>${request.user_id}</code>: +<b>${formatCurrency(amount)}</b>`, {
      parse_mode: 'HTML',
    });
  }

  // Notify customer in their preferred language
  try {
    const custLang = await getUserLanguage(request.user_id);
    const approveNotice = custLang === 'km'
      ? `🎉 <b>ការបញ្ចូលសមតុល្យត្រូវបានអនុម័ត!</b>\n\n` +
        `💰 ចំនួនទឹកប្រាក់បានបញ្ចូល៖ <code>${formatCurrency(amount)}</code>\n` +
        `💳 សមតុល្យថ្មីរបស់អ្នក៖ <code>${formatCurrency(wallet.balance)}</code>\n\n` +
        `សូមអរគុណ! ឥឡូវនេះអ្នកអាចបញ្ជាទិញទំនិញបានភ្លាមៗ។`
      : (custLang === 'zh'
        ? `🎉 <b>充值已审核通过！</b>\n\n` +
          `💰 到账金额：<code>${formatCurrency(amount)}</code>\n` +
          `💳 当前钱包余额：<code>${formatCurrency(wallet.balance)}</code>\n\n` +
          `感谢支持！您现在可以随时选购商品。`
        : `🎉 <b>Top-Up Approved!</b>\n\n` +
          `Amount Credited: <code>${formatCurrency(amount)}</code>\n` +
          `New Wallet Balance: <code>${formatCurrency(wallet.balance)}</code>\n\n` +
          `Thank you for topping up! You can now purchase products anytime.`);
    await ctx.telegram.sendMessage(request.user_id, approveNotice, { parse_mode: 'HTML' });
  } catch (e) {
    console.error('Failed to notify customer of approved deposit:', e.message);
  }

  await processDepositMilestoneReward(ctx.telegram, request.user_id);
}

/**
 * Reject Top-Up Request (Atomically prevents rejecting an already approved request)
 */
export async function rejectTopUp(ctx, requestId) {
  if (!isAdminUser(ctx)) return;
  const { claimed, request } = await claimPendingPaymentRequest(Number(requestId), 'rejected');
  if (!request || !claimed) {
    if (ctx.callbackQuery) {
      await ctx.answerCbQuery(
        request ? `Request already ${request.status}` : 'Request not found',
        { show_alert: true }
      ).catch(() => {});
    }
    return;
  }

  if (ctx.callbackQuery) {
    await ctx.answerCbQuery('❌ Top-Up Rejected').catch(() => {});
    try {
      if (ctx.callbackQuery.message.caption) {
        await ctx.editMessageCaption(
          `${ctx.callbackQuery.message.caption}\n\n❌ <b>STATUS: REJECTED</b> by Admin`,
          { parse_mode: 'HTML' }
        );
      } else {
        await ctx.editMessageText(
          `${ctx.callbackQuery.message.text}\n\n❌ <b>STATUS: REJECTED</b> by Admin`,
          { parse_mode: 'HTML' }
        );
      }
    } catch {}
  } else {
    await ctx.reply(`❌ Top-up request <b>#${requestId}</b> for User <code>${request.user_id}</code> was marked as rejected.`, {
      parse_mode: 'HTML',
    });
  }

  // Notify customer in their preferred language
  try {
    const custLang = await getUserLanguage(request.user_id);
    const rejectNotice = custLang === 'km'
      ? `❌ <b>សំណើបញ្ចូលសមតុល្យត្រូវបានបដិសេធ</b>\n\n` +
        `យើងមិនអាចផ្ទៀងផ្ទាត់សំណើ <code>#${requestId}</code> បានទេ។ សូមពិនិត្យលេខប្រតិបត្តិការ/វិក្កយបត្រ ឬទាក់ទង Admin។`
      : (custLang === 'zh'
        ? `❌ <b>充值申请未通过</b>\n\n` +
          `无法核实您的充值申请 <code>#${requestId}</code>。请检查交易单号或凭证，或联系客服。`
        : `❌ <b>Top-Up Request Rejected</b>\n\n` +
          `We could not verify your payment request #${requestId}. Please ensure your transaction ID and receipt are valid, or contact our support team.`);
    await ctx.telegram.sendMessage(request.user_id, rejectNotice, { parse_mode: 'HTML' });
  } catch (e) {
    console.error('Failed to notify customer of rejected deposit:', e.message);
  }
}

/**
 * ------------------------------------------------------------------
 * 🤖 AI TOOLS & DIGITAL PRODUCTS ADMIN CONTROLS
 * ------------------------------------------------------------------
 */

/**
 * Display AI Tools & Digital Products Main Control Center
 */
export async function showAiAdminControl(ctx) {
  if (!isAdminUser(ctx)) return;
  if (ctx.callbackQuery) await ctx.answerCbQuery().catch(() => {});
  pendingAdminConfigByUser.delete(String(ctx.from.id));
  pendingAdminUserAction.delete(String(ctx.from.id));

  const [aitoBal, aitoProducts] = await Promise.all([
    getAitoolifyBalance().catch((e) => ({ success: false, balance: 0, currency: 'USDT', error: e.message })),
    getAitoolifyProducts().catch(() => []),
  ]);
  const inStock = Array.isArray(aitoProducts) ? aitoProducts.filter((p) => p.inStock) : [];

  const aiMargin = config.pricing.aiProfitMarginPercent;
  const aiLimit = config.pricing.aiCustomerMaxPrice;
  const aiLimitText = aiLimit > 0 ? formatCurrency(aiLimit) : 'No limit ($0)';

  // Calculate quick sample prices for both AI and Social Media
  const sampleItems = [
    { name: 'ChatGPT Free 1M', cost: 0.25 },
    { name: 'Canva Pro 1M', cost: 0.92 },
    { name: 'CapCut Pro 1M', cost: 1.15 },
    { name: 'Telegram 1K Members', cost: 0.075 },
    { name: 'TikTok 1K Views', cost: 0.011 },
  ];

  const sampleLines = sampleItems.map((item) => {
    const custPrice = calculateAiCustomerPrice(item.cost);
    const profit = Math.max(0, custPrice - item.cost);
    return `• <b>${item.name}:</b> Cost $${item.cost.toFixed(3)} ➜ Sells: <b>${formatCurrency(custPrice)}</b> (Profit: <code>+${formatCurrency(profit)}</code>)`;
  }).join('\n');

  const balVal = Number(aitoBal?.balance || 0);
  const balWarning = balVal < 1.0 ? ' ⚠️ <i>(Low balance — please top up VersenAuto)</i>' : ' 🟢 <i>(Healthy)</i>';

  const text = [
    `🤖 <b>AI ACCOUNTS & 🗳️ SOCIAL MEDIA — ADMIN CONTROL</b>`,
    `────────────────────────`,
    `💰 <b>VersenAuto Balance:</b> <code>$${balVal.toFixed(3)} USDT</code>${balWarning}`,
    `🌐 <b>Supplier API:</b> <code>${config.aitoolify.baseUrl}</code>`,
    `📦 <b>Catalog Products:</b> <code>${aitoProducts.length} items</code> (In Stock: <b>${inStock.length}</b>)`,
    `📁 <b>Departments:</b> <code>🧠 AI Accounts (21) | 🗳️ Social Media (14)</code>`,
    `────────────────────────`,
    `⚙️ <b>Active Pricing & Margin Controls:</b>`,
    `📈 <b>Profit Margin:</b> <code>${aiMargin}%</code> (Current Markup)`,
    `🛡️ <b>Price Limit Cap:</b> <code>${aiLimitText}</code>`,
    `────────────────────────`,
    `💡 <b>Live Selling Price Previews (with ${aiMargin}% profit markup):</b>`,
    sampleLines,
    `────────────────────────`,
    `👇 <i>Choose an action below to modify margins, limits, or sync cache:</i>`,
  ].join('\n');

  const keyboard = getAdminAiControlKeyboard(aiMargin, aiLimit);

  if (ctx.callbackQuery) {
    try {
      await ctx.editMessageText(text, { parse_mode: 'HTML', ...keyboard });
      return;
    } catch {}
  }

  await ctx.reply(text, { parse_mode: 'HTML', ...keyboard });
}

/**
 * Sync Supplier API Cache
 */
export async function syncSupplierApiCache(ctx) {
  if (!isAdminUser(ctx)) return;
  if (ctx.callbackQuery) {
    await ctx.answerCbQuery('🔄 Syncing supplier catalog & cache...').catch(() => {});
  }

  try {
    const { getAitoolifyProducts, warmFolderCounts, syncAitoolifyCache } = await import('../services/aitoolify.js');
    const [prods] = await Promise.all([
      getAitoolifyProducts(true),
      warmFolderCounts(),
      syncAitoolifyCache(),
    ]);

    if (ctx.callbackQuery) {
      await ctx.answerCbQuery(`✅ Synchronized ${prods.length} products successfully!`, { show_alert: true }).catch(() => {});
    }
  } catch (err) {
    if (ctx.callbackQuery) {
      await ctx.answerCbQuery(`⚠️ Sync error: ${err.message}`, { show_alert: true }).catch(() => {});
    }
  }

  return showAiAdminControl(ctx);
}

/**
 * Display AI Profit Margin Selection Menu
 */
export async function showAiProfitMenu(ctx) {
  if (!isAdminUser(ctx)) return;
  if (ctx.callbackQuery) await ctx.answerCbQuery().catch(() => {});
  pendingAdminConfigByUser.delete(String(ctx.from.id));
  pendingAdminUserAction.delete(String(ctx.from.id));

  const current = config.pricing.aiProfitMarginPercent;
  const text = [
    `📈 <b>SET AI TOOLS PROFIT MARGIN</b>`,
    `────────────────────────`,
    `Current Margin: <b>${current}%</b>`,
    '',
    `Choose a preset profit margin percentage below, or type your own custom percentage:`,
    `• <b>30% - 50%:</b> Low & competitive prices`,
    `• <b>75% - 100%:</b> Standard 2x retail markup (Recommended)`,
    `• <b>150% - 200%:</b> High profit for premium services`,
  ].join('\n');

  const keyboard = getAdminAiProfitKeyboard(current);

  if (ctx.callbackQuery) {
    try {
      await ctx.editMessageText(text, { parse_mode: 'HTML', ...keyboard });
      return;
    } catch {}
  }

  await ctx.reply(text, { parse_mode: 'HTML', ...keyboard });
}

/**
 * Set AI Profit Margin (from button)
 */
export async function setAiProfit(ctx, value) {
  if (!isAdminUser(ctx)) return;
  const updated = await setAiProfitMargin(Number(value));
  if (ctx.callbackQuery) {
    await ctx.answerCbQuery(`AI Profit set to ${updated}%!`, { show_alert: true });
  }
  return showAiAdminControl(ctx);
}

/**
 * Prompt Admin for Custom AI Profit Margin
 */
export async function promptCustomAiProfit(ctx) {
  if (!isAdminUser(ctx)) return;
  pendingAdminConfigByUser.set(String(ctx.from.id), {
    type: 'custom_ai_profit',
    label: 'AI Tools Profit Margin',
  });

  const promptText = `✏️ <b>Enter Custom AI Profit Margin %:</b>\n\n` +
    `Current: <b>${config.pricing.aiProfitMarginPercent}%</b>\n\n` +
    `Type any whole percentage number (e.g. <code>45</code>, <code>80</code>, or <code>120</code>) directly in this chat:`;

  if (ctx.callbackQuery) {
    await ctx.answerCbQuery();
    await ctx.reply(promptText, {
      parse_mode: 'HTML',
      ...Markup.inlineKeyboard([[Markup.button.callback('❌ Cancel', 'admin_ai_control')]]),
    });
    return;
  }

  await ctx.reply(promptText, {
    parse_mode: 'HTML',
    ...Markup.inlineKeyboard([[Markup.button.callback('❌ Cancel', 'admin_ai_control')]]),
  });
}

/**
 * Display AI Price Limit Selection Menu
 */
export async function showAiLimitMenu(ctx) {
  if (!isAdminUser(ctx)) return;
  if (ctx.callbackQuery) await ctx.answerCbQuery().catch(() => {});
  pendingAdminConfigByUser.delete(String(ctx.from.id));
  pendingAdminUserAction.delete(String(ctx.from.id));

  const current = config.pricing.aiCustomerMaxPrice;
  const label = current > 0 ? formatCurrency(current) : 'No limit ($0)';

  const text = [
    `⚙️ <b>SET AI TOOLS CUSTOMER PRICE LIMIT</b>`,
    `────────────────────────`,
    `Current Cap: <b>${label}</b>`,
    '',
    `Set a maximum price limit for AI tools. Any product that costs more than this limit will be automatically hidden from customer view:`,
    `• <b>No limit:</b> Show all available products`,
    `• <b>Max $10 - $20:</b> Budget-friendly tools only`,
    `• <b>Max $50:</b> Include all premium subscriptions`,
  ].join('\n');

  const keyboard = getAdminAiLimitKeyboard(current);

  if (ctx.callbackQuery) {
    try {
      await ctx.editMessageText(text, { parse_mode: 'HTML', ...keyboard });
      return;
    } catch {}
  }

  await ctx.reply(text, { parse_mode: 'HTML', ...keyboard });
}

/**
 * Set AI Price Limit (from button)
 */
export async function setAiLimit(ctx, value) {
  if (!isAdminUser(ctx)) return;
  const val = Number(value);
  const updated = await setAiCustomerPriceLimit(val);
  const label = updated > 0 ? formatCurrency(updated) : 'No limit';
  if (ctx.callbackQuery) {
    await ctx.answerCbQuery(`AI Price Cap set to: ${label}!`, { show_alert: true });
  }
  return showAiAdminControl(ctx);
}

/**
 * Prompt Admin for Custom AI Price Limit
 */
export async function promptCustomAiLimit(ctx) {
  if (!isAdminUser(ctx)) return;
  pendingAdminConfigByUser.set(String(ctx.from.id), {
    type: 'custom_ai_limit',
    label: 'AI Tools Price Limit',
  });

  const promptText = `✏️ <b>Enter Custom AI Price Limit ($):</b>\n\n` +
    `Current: <b>${config.pricing.aiCustomerMaxPrice > 0 ? formatCurrency(config.pricing.aiCustomerMaxPrice) : 'No limit'}</b>\n\n` +
    `Type any dollar number (e.g. <code>12.5</code>, <code>25</code>, or <code>0</code> for no limit) directly in this chat:`;

  if (ctx.callbackQuery) {
    await ctx.answerCbQuery();
    await ctx.reply(promptText, {
      parse_mode: 'HTML',
      ...Markup.inlineKeyboard([[Markup.button.callback('❌ Cancel', 'admin_ai_control')]]),
    });
    return;
  }

  await ctx.reply(promptText, {
    parse_mode: 'HTML',
    ...Markup.inlineKeyboard([[Markup.button.callback('❌ Cancel', 'admin_ai_control')]]),
  });
}

/**
 * Display AI Stock & Cost Inspector for Admin
 */
export async function showAiStockInspector(ctx, page = 1) {
  if (!isAdminUser(ctx)) return;
  if (ctx.callbackQuery) await ctx.answerCbQuery().catch(() => {});

  const allProducts = await getAitoolifyProducts();
  const inStock = allProducts.filter((p) => p.inStock);

  const PAGE_SIZE = 8;
  const totalPages = Math.max(1, Math.ceil(inStock.length / PAGE_SIZE));
  const safePage = Math.min(Math.max(Number(page) || 1, 1), totalPages);
  const start = (safePage - 1) * PAGE_SIZE;
  const pageItems = inStock.slice(start, start + PAGE_SIZE);

  const lines = pageItems.map((p, idx) => {
    const custPrice = calculateAiCustomerPrice(p.price);
    const profit = Math.max(0, custPrice - p.price);
    return `<b>${start + idx + 1}. ${p.name}</b>\n` +
           `   📦 Stock: <code>${p.stock}</code> | Cost: <code>$${p.price.toFixed(2)}</code>\n` +
           `   💰 Sells: <b>${formatCurrency(custPrice)}</b> ➜ Profit: <code>+${formatCurrency(profit)}</code>`;
  }).join('\n\n');

  const text = [
    `📦 <b>AI STOCK & WHOLESALE COST INSPECTOR</b>`,
    `────────────────────────`,
    `Page <b>${safePage} / ${totalPages}</b> (Total in stock: <b>${inStock.length}</b>)`,
    `Markup: <b>${config.pricing.aiProfitMarginPercent}%</b>`,
    `────────────────────────`,
    lines,
    `────────────────────────`,
    `👇 <i>Tap Next/Prev to browse all products:</i>`,
  ].join('\n');

  const navRow = [];
  if (safePage > 1) {
    navRow.push(Markup.button.callback('◀ Prev', `admin_ai_stock_page:${safePage - 1}`));
  }
  navRow.push(Markup.button.callback(`📄 ${safePage} / ${totalPages}`, 'noop'));
  if (safePage < totalPages) {
    navRow.push(Markup.button.callback('Next ▶', `admin_ai_stock_page:${safePage + 1}`));
  }

  const buttons = [];
  if (navRow.length > 0) buttons.push(navRow);
  buttons.push([
    Markup.button.callback('📈 Change AI Profit %', 'admin_ai_profit_menu'),
    Markup.button.callback('⚙️ Change Price Cap', 'admin_ai_limit_menu'),
  ]);
  buttons.push([
    Markup.button.callback('⬅️ Back to AI Controls', 'admin_ai_control'),
    Markup.button.callback('🏠 Admin Dashboard', 'admin_dashboard'),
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
 * ------------------------------------------------------------------
 * 🗳️ SOCIAL MEDIA SERVICES (SMM) ADMIN CONTROLS
 * ------------------------------------------------------------------
 */

/**
 * Display Social Media Services (SMM) Admin Control Center
 */
export async function showSmmAdminControl(ctx) {
  if (!isAdminUser(ctx)) return;
  if (ctx.callbackQuery) await ctx.answerCbQuery().catch(() => {});
  pendingAdminConfigByUser.delete(String(ctx.from.id));
  pendingAdminUserAction.delete(String(ctx.from.id));

  const [aitoBal, smmRoot] = await Promise.all([
    getAitoolifyBalance().catch((e) => ({ success: false, balance: 0, currency: 'USDT', error: e.message })),
    getAitoolifyFolder(46).catch(() => ({ folders: [] })),
  ]);

  const platforms = smmRoot?.folders || [];
  const smmMargin = config.pricing.smmProfitMarginPercent;
  const smmLimit = config.pricing.smmCustomerMaxPrice;
  const smmLimitText = smmLimit > 0 ? `${formatCurrency(smmLimit)}/1K` : 'No limit ($0)';

  const sampleItems = [
    { name: 'TG Members (3D Non-Drop)', costPer1k: 0.072 },
    { name: 'TG Members (45D Non-Drop)', costPer1k: 0.40 },
    { name: 'TikTok Views (Instant)', costPer1k: 0.011 },
    { name: 'TikTok Followers (5K/D)', costPer1k: 2.07 },
    { name: 'Instagram Likes / Views', costPer1k: 0.15 },
  ];

  const sampleLines = sampleItems.map((item) => {
    const custPer1k = calculateSmmPricePer1000(item.costPer1k);
    const profitPer1k = Math.max(0, custPer1k - item.costPer1k);
    return `• <b>${item.name}:</b> Cost $${item.costPer1k.toFixed(3)}/1K ➜ Sells: <b>${formatSmmRate(custPer1k)}/1K</b> (+$${profitPer1k.toFixed(3)})`;
  }).join('\n');

  const balVal = Number(aitoBal?.balance || 0);
  const balWarning = balVal < 1.0 ? ' ⚠️ <i>(Low balance — top up VersenAuto)</i>' : ' 🟢 <i>(Healthy)</i>';

  const text = [
    `🗳️ <b>SOCIAL MEDIA SERVICES (SMM) — ADMIN CONTROL</b>`,
    `────────────────────────`,
    `💰 <b>VersenAuto Balance:</b> <code>$${balVal.toFixed(3)} USDT</code>${balWarning}`,
    `🌐 <b>Platforms Active:</b> <code>${platforms.length || 14} platforms (TG, TikTok, FB, IG, YT...)</code>`,
    `────────────────────────`,
    `⚙️ <b>Active SMM Pricing Rules:</b>`,
    `📈 <b>SMM Profit Margin:</b> <code>${smmMargin}%</code> (Markup per 1,000)`,
    `🛡️ <b>Max Rate Cap:</b> <code>${smmLimitText}</code>`,
    `────────────────────────`,
    `💡 <b>Live SMM Selling Price Previews (${smmMargin}% profit markup):</b>`,
    sampleLines,
    `────────────────────────`,
    `👇 <i>Choose an action below to adjust SMM margins or inspect platforms:</i>`,
  ].join('\n');

  const keyboard = getAdminSmmControlKeyboard(smmMargin, smmLimit);

  if (ctx.callbackQuery) {
    try {
      await ctx.editMessageText(text, { parse_mode: 'HTML', ...keyboard });
      return;
    } catch {}
  }

  await ctx.reply(text, { parse_mode: 'HTML', ...keyboard });
}

/**
 * Display SMM Profit Margin Selection Menu
 */
export async function showSmmProfitMenu(ctx) {
  if (!isAdminUser(ctx)) return;
  if (ctx.callbackQuery) await ctx.answerCbQuery().catch(() => {});
  pendingAdminConfigByUser.delete(String(ctx.from.id));

  const current = config.pricing.smmProfitMarginPercent;
  const text = [
    `📈 <b>SET SOCIAL MEDIA (SMM) PROFIT MARGIN</b>`,
    `────────────────────────`,
    `Current Margin: <b>${current}%</b>`,
    '',
    `Choose a preset profit margin % for Telegram, TikTok, Instagram & YouTube services:`,
    `• <b>50% - 100%:</b> Fast growth & competitive pricing`,
    `• <b>150% - 300%:</b> High reseller profit on cheap 1K views/members`,
  ].join('\n');

  const keyboard = getAdminSmmProfitKeyboard(current);
  if (ctx.callbackQuery) {
    try {
      await ctx.editMessageText(text, { parse_mode: 'HTML', ...keyboard });
      return;
    } catch {}
  }
  await ctx.reply(text, { parse_mode: 'HTML', ...keyboard });
}

/**
 * Set SMM Profit Margin (from button or command)
 */
export async function setSmmProfit(ctx, value) {
  if (!isAdminUser(ctx)) return;
  const updated = await setSmmProfitMargin(Number(value));
  if (ctx.callbackQuery) {
    await ctx.answerCbQuery(`Social Media Profit set to ${updated}%!`, { show_alert: true });
  }
  return showSmmAdminControl(ctx);
}

/**
 * Prompt Admin for Custom SMM Profit Margin %
 */
export async function promptCustomSmmProfit(ctx) {
  if (!isAdminUser(ctx)) return;
  pendingAdminConfigByUser.set(String(ctx.from.id), {
    type: 'custom_smm_profit',
    label: 'Social Media Profit Margin',
  });

  const promptText = `✏️ <b>Enter Custom Social Media Profit Margin %:</b>\n\n` +
    `Current: <b>${config.pricing.smmProfitMarginPercent}%</b>\n\n` +
    `Type any whole percentage number (e.g. <code>80</code>, <code>150</code>, or <code>250</code>):`;

  if (ctx.callbackQuery) await ctx.answerCbQuery().catch(() => {});
  await ctx.reply(promptText, {
    parse_mode: 'HTML',
    ...Markup.inlineKeyboard([[Markup.button.callback('❌ Cancel', 'admin_smm_control')]]),
  });
}

/**
 * Display SMM Max Price Per 1K Limit Menu
 */
export async function showSmmLimitMenu(ctx) {
  if (!isAdminUser(ctx)) return;
  if (ctx.callbackQuery) await ctx.answerCbQuery().catch(() => {});
  pendingAdminConfigByUser.delete(String(ctx.from.id));

  const current = config.pricing.smmCustomerMaxPrice;
  const label = current > 0 ? `${formatCurrency(current)}/1K` : 'No limit ($0)';

  const text = [
    `⚙️ <b>SET SOCIAL MEDIA MAX RATE CAP ($/1K)</b>`,
    `────────────────────────`,
    `Current Cap: <b>${label}</b>`,
    '',
    `Services whose price per 1,000 exceeds this cap will be hidden from customers:`,
  ].join('\n');

  const keyboard = getAdminSmmLimitKeyboard(current);
  if (ctx.callbackQuery) {
    try {
      await ctx.editMessageText(text, { parse_mode: 'HTML', ...keyboard });
      return;
    } catch {}
  }
  await ctx.reply(text, { parse_mode: 'HTML', ...keyboard });
}

/**
 * Set SMM Price Cap
 */
export async function setSmmLimit(ctx, value) {
  if (!isAdminUser(ctx)) return;
  const updated = await setSmmCustomerPriceLimit(Number(value));
  const label = updated > 0 ? `${formatCurrency(updated)}/1K` : 'No limit';
  if (ctx.callbackQuery) {
    await ctx.answerCbQuery(`SMM Max Rate Cap set to: ${label}!`, { show_alert: true });
  }
  return showSmmAdminControl(ctx);
}

/**
 * Prompt Admin for Custom SMM Max Rate Cap ($/1K)
 */
export async function promptCustomSmmLimit(ctx) {
  if (!isAdminUser(ctx)) return;
  pendingAdminConfigByUser.set(String(ctx.from.id), {
    type: 'custom_smm_limit',
    label: 'Social Media Max Rate ($/1K)',
  });

  const promptText = `✏️ <b>Enter Custom SMM Max Rate ($/1K):</b>\n\n` +
    `Current: <b>${config.pricing.smmCustomerMaxPrice > 0 ? formatCurrency(config.pricing.smmCustomerMaxPrice) + '/1K' : 'No limit'}</b>\n\n` +
    `Type any dollar amount (e.g. <code>5</code>, <code>15</code>, or <code>0</code> for no limit):`;

  if (ctx.callbackQuery) await ctx.answerCbQuery().catch(() => {});
  await ctx.reply(promptText, {
    parse_mode: 'HTML',
    ...Markup.inlineKeyboard([[Markup.button.callback('❌ Cancel', 'admin_smm_control')]]),
  });
}

/**
 * Inspect SMM Platforms & Subcategories Overview
 */
export async function showSmmStockInspector(ctx) {
  if (!isAdminUser(ctx)) return;
  if (ctx.callbackQuery) await ctx.answerCbQuery().catch(() => {});

  const smmRoot = await getAitoolifyFolder(46).catch(() => ({ folders: [] }));
  const platforms = smmRoot?.folders || [];

  const lines = platforms.map((f, idx) => {
    return `${idx + 1}. ${f.emoji} <b>${f.cleanName}</b> — <code>${f.count || 0} subcategories</code>`;
  }).join('\n');

  const text = [
    `🗳️ <b>SOCIAL MEDIA PLATFORMS OVERVIEW</b>`,
    `────────────────────────`,
    `SMM Markup: <b>${config.pricing.smmProfitMarginPercent}%</b>`,
    `────────────────────────`,
    lines || '<i>No platforms loaded yet. Tap Sync Cache.</i>',
    `────────────────────────`,
    `💡 <i>Tap "Sync SMM & AI Cache" anytime to pull new services from supplier.</i>`,
  ].join('\n');

  const keyboard = Markup.inlineKeyboard([
    [
      Markup.button.callback('📈 Change SMM Profit %', 'admin_smm_profit_menu'),
      Markup.button.callback('🔄 Sync Cache', 'admin_sync_cache'),
    ],
    [
      Markup.button.callback('⬅️ Back to SMM Controls', 'admin_smm_control'),
      Markup.button.callback('🏠 Admin Dashboard', 'admin_dashboard'),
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
