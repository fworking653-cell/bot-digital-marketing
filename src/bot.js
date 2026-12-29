import http from 'http';
import { Telegraf } from 'telegraf';
import { config, applyPersistedSettings } from './config/config.js';
import { initDb, getAllSystemSettings, adjustWallet, setWalletBalance, setUserBanStatus, findUserByQuery } from './db/index.js';
import { authMiddleware, isAdminUser } from './middleware/auth.js';
import { handleStart, showMainMenu, showHowItWorks, showSupport, handleFaq, showLanguageSelection, setLanguage } from './handlers/start.js';
import {
  showCountries,
  promptSearchCountry,
  buyCountry,
  confirmPurchase,
  cancelPurchase,
  showStoreCategories,
  showDigitalCategories,
  showDigitalFolder,
  promptFindServiceNumber,
  showDigitalProducts,
  showDigitalProductDetails,
  buyDigitalProduct,
  startSmmOrder,
  showSmmOrderPreview,
  confirmSmmOrder,
  checkSmmOrderStatus,
} from './handlers/catalog.js';
import { fetchSmsCode } from './handlers/sms.js';
import { showWallet, showTopUp, promptCustomTopUpAmount, selectDepositMethod, showDepositInstructions, showPaymentInstructions, handleDepositPaid, autoApproveFromGroupMessage } from './handlers/wallet.js';
import { showOrders } from './handlers/orders.js';
import {
  showAdminDashboard,
  showOwnerSetupCenter,
  showAiAdminControl,
  syncSupplierApiCache,
  showAiProfitMenu,
  setAiProfit,
  promptCustomAiProfit,
  showAiLimitMenu,
  setAiLimit,
  promptCustomAiLimit,
  showAiStockInspector,
  showSmmAdminControl,
  showSmmProfitMenu,
  setSmmProfit,
  promptCustomSmmProfit,
  showSmmLimitMenu,
  setSmmLimit,
  promptCustomSmmLimit,
  showSmmStockInspector,
  toggleAutoTopupAction,
  toggleMaintenanceModeAction,
  showRewardsLevelsControl,
  toggleRewardsAction,
  promptRewardThreshold,
  promptRewardAmount,
  promptLevelThreshold,
  promptCustomProfit,
  promptCustomLimit,
  showProfitReport,
  showPendingRequests,
  showSingleTopUp,
  showSupplierApiBalance,
  showAdminHelp,
  beginBroadcast,
  executeBroadcast,
  exportCsv,
  backupDatabase,
  showProfitMenu,
  setProfit,
  showLimitMenu,
  setLimit,
  showBrandMenu,
  beginBrandConfig,
  showUserList,
  promptUserSearch,
  showUserDetails,
  toggleUserBan,
  adjustUserBal,
  promptSetBalance,
  clearUserBal,
  approveTopUp,
  rejectTopUp,
} from './handlers/admin.js';
import { handleTextMessage, handleMediaMessage } from './handlers/message.js';
import { formatCurrency } from './utils/formatters.js';
import { startSupplierBalanceMonitor } from './utils/monitor.js';

// Verify Bot Token
if (!config.botToken) {
  console.error('❌ Error: TELEGRAM_BOT_TOKEN is missing in your .env file!');
  process.exit(1);
}

const bot = new Telegraf(config.botToken);

// 1. Register Global Auth & Profile Sync Middleware
bot.use(authMiddleware);

// 1.1 Anti-Spam & Button Debounce Middleware
const userLastActionTimestamps = new Map();
bot.use(async (ctx, next) => {
  const userId = ctx.from?.id;
  if (!userId) return next();

  // If callback query (button tap)
  if (ctx.callbackQuery) {
    const now = Date.now();
    const lastAction = userLastActionTimestamps.get(userId) || 0;
    if (now - lastAction < 350) {
      // Fast duplicate click: silently answer callback to dismiss spinner
      return ctx.answerCbQuery().catch(() => {});
    }
    userLastActionTimestamps.set(userId, now);
  }

  // If text message
  if (ctx.message && ctx.message.text) {
    const now = Date.now();
    const lastAction = userLastActionTimestamps.get(`msg_${userId}`) || 0;
    if (now - lastAction < 250) {
      // Rapid message burst: ignore duplicate
      return;
    }
    userLastActionTimestamps.set(`msg_${userId}`, now);
  }

  return next();
});

// 2. User Command Handlers
bot.command(['start', 'menu'], handleStart);
bot.command(['wallet', 'mywallet', 'account', 'myaccount', 'profile'], showWallet);
bot.command(['countries', 'buy', 'shop', 'store'], (ctx) => showCountries(ctx, 1));
bot.command(['code', 'otp', 'login', 'getcode'], (ctx) => fetchSmsCode(ctx));
bot.command(['orders', 'myorders', 'myaccounts', 'history'], showOrders);
bot.command(['guide', 'howitworks'], (ctx) => showHowItWorks(ctx));
bot.command(['support', 'help'], showSupport);
bot.command(['language', 'lang', 'setlang'], showLanguageSelection);

// 3. Admin Command Handlers (Standard Suite)
bot.command(['admin', 'dashboard'], showAdminDashboard);
bot.command(['setup', 'owner', 'owner_setup'], showOwnerSetupCenter);
bot.command(['profit', 'revenue'], showProfitReport);
bot.command('stats', showAdminDashboard);
bot.command('admin_help', showAdminHelp);
bot.command('pending', showPendingRequests);
bot.command('api_balance', showSupplierApiBalance);
bot.command('export', exportCsv);
bot.command(['backup', 'backup_db'], backupDatabase);

bot.command('topup', async (ctx) => {
  const parts = ctx.message.text.split(/\s+/).slice(1);
  if (parts.length >= 2 && isAdminUser(ctx)) {
    const targetUserId = Number(parts[0]);
    const amount = Number(parts[1]);
    if (Number.isFinite(targetUserId) && Number.isFinite(amount)) {
      const updated = await adjustWallet(targetUserId, amount);
      await ctx.reply(`✅ Added ${formatCurrency(amount)} to User <code>${targetUserId}</code>.\nNew balance: <b>${formatCurrency(updated.balance)}</b>`, {
        parse_mode: 'HTML',
      });
      return;
    }
  }
  await showTopUp(ctx);
});

bot.command('setbalance', async (ctx) => {
  if (!isAdminUser(ctx)) return;
  const parts = ctx.message.text.split(/\s+/).slice(1);
  if (parts.length >= 2) {
    const targetUserId = Number(parts[0]);
    const amount = Number(parts[1]);
    if (Number.isFinite(targetUserId) && Number.isFinite(amount) && amount >= 0) {
      await setWalletBalance(targetUserId, amount);
      await ctx.reply(`✅ Set User <code>${targetUserId}</code> wallet balance to <b>${formatCurrency(amount)}</b>.`, {
        parse_mode: 'HTML',
      });
      return;
    }
  }
  await ctx.reply('Usage: /setbalance <userId> <amount> (e.g. /setbalance 12345678 25)');
});

bot.command('user', async (ctx) => {
  if (!isAdminUser(ctx)) return;
  const query = ctx.message.text.split(/\s+/).slice(1).join(' ').trim();
  if (!query) {
    return showUserList(ctx);
  }
  const found = await findUserByQuery(query);
  if (found) {
    return showUserDetails(ctx, found.telegram_id);
  }
  await ctx.reply(`⚠️ No user found matching: <code>${query}</code>`, { parse_mode: 'HTML' });
});

bot.command('ban', async (ctx) => {
  if (!isAdminUser(ctx)) return;
  const parts = ctx.message.text.split(/\s+/).slice(1);
  const targetUserId = Number(parts[0]);
  if (Number.isFinite(targetUserId)) {
    await setUserBanStatus(targetUserId, true, parts.slice(1).join(' ') || 'Banned by admin');
    await ctx.reply(`🚫 User <code>${targetUserId}</code> has been banned.`, { parse_mode: 'HTML' });
    return;
  }
  await ctx.reply('Usage: /ban <userId> [reason]');
});

bot.command('unban', async (ctx) => {
  if (!isAdminUser(ctx)) return;
  const parts = ctx.message.text.split(/\s+/).slice(1);
  const targetUserId = Number(parts[0]);
  if (Number.isFinite(targetUserId)) {
    await setUserBanStatus(targetUserId, false);
    await ctx.reply(`✅ User <code>${targetUserId}</code> has been unbanned.`, { parse_mode: 'HTML' });
    return;
  }
  await ctx.reply('Usage: /unban <userId>');
});

bot.command('broadcast', async (ctx) => {
  if (!isAdminUser(ctx)) return;
  const msg = ctx.message.text.split(/\s+/).slice(1).join(' ').trim();
  if (!msg) {
    return beginBroadcast(ctx);
  }
  await executeBroadcast(ctx, msg);
});

bot.command('set_markup', async (ctx) => {
  if (!isAdminUser(ctx)) return;
  const val = ctx.message.text.split(/\s+/)[1];
  if (!val) {
    await ctx.reply('Usage: /set_markup 30 (for 30% profit)');
    return;
  }
  await setProfit(ctx, val);
});

bot.command('set_limit', async (ctx) => {
  if (!isAdminUser(ctx)) return;
  const val = ctx.message.text.split(/\s+/)[1];
  if (!val) {
    await ctx.reply('Usage: /set_limit 1.5 (for max $1.50 limit) or /set_limit 0 for no limit');
    return;
  }
  await setLimit(ctx, val);
});

bot.command(['ai_admin', 'ai_tools', 'aitools'], showAiAdminControl);

bot.command(['ai_profit', 'set_ai_profit'], async (ctx) => {
  if (!isAdminUser(ctx)) return;
  const val = ctx.message.text.split(/\s+/)[1];
  if (!val) {
    return showAiProfitMenu(ctx);
  }
  await setAiProfit(ctx, val);
});

bot.command(['ai_limit', 'set_ai_limit'], async (ctx) => {
  if (!isAdminUser(ctx)) return;
  const val = ctx.message.text.split(/\s+/)[1];
  if (!val) {
    return showAiLimitMenu(ctx);
  }
  await setAiLimit(ctx, val);
});

bot.command(['ai_stock', 'aistocks'], (ctx) => showAiStockInspector(ctx, 1));

bot.command(['smm_admin', 'smm', 'social_admin'], showSmmAdminControl);
bot.command(['smm_profit', 'set_smm_profit'], async (ctx) => {
  if (!isAdminUser(ctx)) return;
  const val = ctx.message.text.split(/\s+/)[1];
  if (!val) {
    return showSmmProfitMenu(ctx);
  }
  await setSmmProfit(ctx, val);
});
bot.command(['smm_limit', 'set_smm_limit'], async (ctx) => {
  if (!isAdminUser(ctx)) return;
  const val = ctx.message.text.split(/\s+/)[1];
  if (!val) {
    return showSmmLimitMenu(ctx);
  }
  await setSmmLimit(ctx, val);
});
bot.command(['smm_stock', 'smmstocks'], (ctx) => showSmmStockInspector(ctx));

// 4. Action / Callback Query Handlers (User & Store)
bot.action('menu', showMainMenu);
bot.action(['store_categories', 'categories'], showStoreCategories);
bot.action('digital_categories', showDigitalCategories);
bot.action(/^digital_folder:(\d+)(?::(\d+))?$/, (ctx) => showDigitalFolder(ctx, Number(ctx.match[1]), Number(ctx.match[2] || 1)));
bot.action('find_service_number', promptFindServiceNumber);
bot.action(/^digital_category:(.+):(\d+)$/, (ctx) => showDigitalProducts(ctx, ctx.match[1], Number(ctx.match[2])));
bot.action(/^digital_product:(\d+)$/, (ctx) => showDigitalProductDetails(ctx, ctx.match[1]));
bot.action(/^buy_digital:(\d+)$/, (ctx) => buyDigitalProduct(ctx, ctx.match[1]));
bot.action(/^smm_order_start:(\d+)$/, (ctx) => startSmmOrder(ctx, ctx.match[1]));
bot.action(/^smm_qty:(\d+):(\d+)$/, (ctx) => showSmmOrderPreview(ctx, ctx.match[1], ctx.match[2]));
bot.action(/^smm_confirm:(\d+):(\d+)$/, (ctx) => confirmSmmOrder(ctx, ctx.match[1], ctx.match[2]));
bot.action(/^smm_status:(.+)$/, (ctx) => checkSmmOrderStatus(ctx, ctx.match[1]));
bot.action('countries', (ctx) => showCountries(ctx, 1));
bot.action('search_country', promptSearchCountry);
bot.action(/^countries_page:(\d+)$/, (ctx) => showCountries(ctx, Number(ctx.match[1])));
bot.action(/^country:(.+)$/, (ctx) => buyCountry(ctx, ctx.match[1]));
bot.action(/^confirm_purchase:(.+)$/, (ctx) => confirmPurchase(ctx, ctx.match[1]));
bot.action('cancel_purchase', cancelPurchase);
bot.action('get_code', (ctx) => fetchSmsCode(ctx));
bot.action(['wallet', 'my_account'], showWallet);
bot.action('topup', (ctx) => showTopUp(ctx, 'ABA'));
bot.action('topup_custom', promptCustomTopUpAmount);
bot.action(/^topup_method:(ABA|Binance)$/, (ctx) => showPaymentInstructions(ctx, ctx.match[1], 1));
bot.action(/^topup_amount:(\d+(?:\.\d+)?)$/, (ctx) => showPaymentInstructions(ctx, 'ABA', ctx.match[1]));
bot.action(/^deposit_method:(ABA|Binance):(\d+(?:\.\d+)?)$/, (ctx) => showPaymentInstructions(ctx, ctx.match[1], ctx.match[2]));
bot.action(/^topup_paid:(ABA|Binance):(\d+(?:\.\d+)?)$/, (ctx) => handleDepositPaid(ctx, ctx.match[1], ctx.match[2]));
bot.action(/^deposit_paid:(ABA|Binance):(\d+(?:\.\d+)?)$/, (ctx) => handleDepositPaid(ctx, ctx.match[1], ctx.match[2]));
bot.action('pay_aba', (ctx) => showTopUp(ctx, 'ABA'));
bot.action(['my_orders', 'history'], showOrders);
bot.action('how_it_works', (ctx) => showHowItWorks(ctx));
bot.action(/^guide_step:(\d+)$/, (ctx) => showHowItWorks(ctx, ctx.match[1]));
bot.action('support', showSupport);
bot.action(['change_language', 'choose_language'], showLanguageSelection);
bot.action(/^set_lang:(km|en|zh)$/, (ctx) => setLanguage(ctx, ctx.match[1]));
bot.action(/^faq_(duration|nosms|topup)$/, (ctx) => handleFaq(ctx, ctx.match[1]));

// 5. Action / Callback Query Handlers (Admin Controls)
bot.action('admin_dashboard', showAdminDashboard);
bot.action('admin_owner_setup', showOwnerSetupCenter);
bot.action('admin_sync_cache', syncSupplierApiCache);
bot.action('admin_ai_control', showAiAdminControl);
bot.action('admin_ai_profit_menu', showAiProfitMenu);
bot.action(/^admin_ai_profit:(\d+(?:\.\d+)?)$/, (ctx) => setAiProfit(ctx, ctx.match[1]));
bot.action('admin_custom_ai_profit_prompt', promptCustomAiProfit);
bot.action('admin_ai_limit_menu', showAiLimitMenu);
bot.action(/^admin_ai_limit:(.+)$/, (ctx) => setAiLimit(ctx, ctx.match[1]));
bot.action('admin_custom_ai_limit_prompt', promptCustomAiLimit);
bot.action('admin_ai_stock_view', (ctx) => showAiStockInspector(ctx, 1));
bot.action(/^admin_ai_stock_page:(\d+)$/, (ctx) => showAiStockInspector(ctx, Number(ctx.match[1])));
bot.action('admin_smm_control', showSmmAdminControl);
bot.action('admin_smm_profit_menu', showSmmProfitMenu);
bot.action(/^admin_smm_profit:(\d+(?:\.\d+)?)$/, (ctx) => setSmmProfit(ctx, ctx.match[1]));
bot.action('admin_custom_smm_profit_prompt', promptCustomSmmProfit);
bot.action('admin_smm_limit_menu', showSmmLimitMenu);
bot.action(/^admin_smm_limit:(.+)$/, (ctx) => setSmmLimit(ctx, ctx.match[1]));
bot.action('admin_custom_smm_limit_prompt', promptCustomSmmLimit);
bot.action('admin_smm_stock_view', (ctx) => showSmmStockInspector(ctx));
bot.action('admin_profit_report', showProfitReport);
bot.action('admin_pending_requests', showPendingRequests);
bot.action(/^admin_view_topup:(\d+)$/, (ctx) => showSingleTopUp(ctx, ctx.match[1]));
bot.action('admin_api_balance', showSupplierApiBalance);
bot.action('admin_broadcast', beginBroadcast);
bot.action('admin_help_menu', showAdminHelp);
bot.action('export_orders', exportCsv);
bot.action('admin_backup_db', backupDatabase);
bot.action('admin_toggle_auto_topup', toggleAutoTopupAction);
bot.action('admin_toggle_maintenance', toggleMaintenanceModeAction);
bot.action('admin_rewards_levels', showRewardsLevelsControl);
bot.action('admin_toggle_rewards', toggleRewardsAction);
bot.action('admin_reward_threshold_prompt', promptRewardThreshold);
bot.action('admin_reward_amount_prompt', promptRewardAmount);
bot.action(/^admin_level_prompt:(silver|gold|diamond)$/, (ctx) => promptLevelThreshold(ctx, ctx.match[1]));
bot.action('admin_custom_profit_prompt', promptCustomProfit);
bot.action('admin_custom_limit_prompt', promptCustomLimit);
bot.action('admin_profit_menu', showProfitMenu);
bot.action(/^admin_profit:(\d+(?:\.\d+)?)$/, (ctx) => setProfit(ctx, ctx.match[1]));
bot.action('admin_limit_menu', showLimitMenu);
bot.action(/^admin_limit:(.+)$/, (ctx) => setLimit(ctx, ctx.match[1]));
bot.action('admin_brand_menu', showBrandMenu);
bot.action('admin_set_brand_name', (ctx) => beginBrandConfig(ctx, 'brand_name', 'Store Name'));
bot.action('admin_set_brand_tagline', (ctx) => beginBrandConfig(ctx, 'brand_tagline', 'Tagline'));
bot.action('admin_set_support', (ctx) => beginBrandConfig(ctx, 'support', 'Support Contact'));
bot.action('admin_set_bank_name', (ctx) => beginBrandConfig(ctx, 'bank_name', 'Bank Account Name'));
bot.action('admin_set_aba', (ctx) => beginBrandConfig(ctx, 'aba', 'ABA Account ID'));
bot.action('admin_set_binance', (ctx) => beginBrandConfig(ctx, 'binance', 'Binance Address'));
bot.action('admin_set_welcome_text', (ctx) => beginBrandConfig(ctx, 'welcome_text', 'Welcome Message'));
bot.action('admin_set_topup_instructions', (ctx) => beginBrandConfig(ctx, 'topup_instructions', 'Top-up Instructions'));
bot.action('admin_set_support_message', (ctx) => beginBrandConfig(ctx, 'support_message', 'Support Message'));
bot.action('admin_set_catalog_intro', (ctx) => beginBrandConfig(ctx, 'catalog_intro', 'Catalog Intro'));
bot.action('admin_users', (ctx) => showUserList(ctx, 1));
bot.action(/^admin_users_page:(\d+)$/, (ctx) => showUserList(ctx, Number(ctx.match[1])));
bot.action('admin_search_user_prompt', promptUserSearch);
bot.action(/^admin_user:(\d+)$/, (ctx) => showUserDetails(ctx, ctx.match[1]));
bot.action(/^admin_toggle_ban:(\d+)$/, (ctx) => toggleUserBan(ctx, ctx.match[1]));
bot.action(/^admin_balance_adjust:(\d+):(-?\d+(?:\.\d+)?)$/, (ctx) => adjustUserBal(ctx, ctx.match[1], ctx.match[2]));
bot.action(/^admin_set_balance:(\d+)$/, (ctx) => promptSetBalance(ctx, ctx.match[1]));
bot.action(/^admin_clear_balance:(\d+)$/, (ctx) => clearUserBal(ctx, ctx.match[1]));
bot.action(/^approve_topup:(\d+)$/, (ctx) => approveTopUp(ctx, ctx.match[1]));
bot.action(/^reject_topup:(\d+)$/, (ctx) => rejectTopUp(ctx, ctx.match[1]));
bot.action('noop', (ctx) => ctx.answerCbQuery());

// 6. Generic Message Listeners (Text, Channel Posts, Photos, Receipts)
bot.on('text', handleTextMessage);
bot.on('channel_post', (ctx) => autoApproveFromGroupMessage(ctx));
bot.on(['photo', 'document'], handleMediaMessage);

// 7. Global Error Handler
bot.catch((err, ctx) => {
  const errMsg = err?.message || err?.response?.description || '';
  if (errMsg.includes('message is not modified') || errMsg.includes('query is too old')) {
    return;
  }
  console.error(`❌ Bot error encountered for update ${ctx?.update?.update_id}:`, errMsg || err);
});

// 8. Initialize Database and Launch Bot
await initDb();
const savedSettings = await getAllSystemSettings();
applyPersistedSettings(savedSettings);
console.log(`📦 Database initialized successfully. Loaded ${savedSettings.length} persisted custom settings.`);
console.log(`📊 Active Store Controls: Profit Margin = ${config.pricing.profitMarginPercent}%, Price Limit = ${config.pricing.customerMaxPrice > 0 ? '$' + config.pricing.customerMaxPrice : 'No Limit'}`);

bot.launch().then(() => {
  console.log(`🚀 ${config.brand.name} bot is online and ready!`);
  startSupplierBalanceMonitor(bot.telegram);
});

// 9. Built-in Lightweight HTTP Health-Check Server (For 24/7 Cloud Web Hosting on Render/Railway/Koyeb)
const PORT = process.env.PORT || 3000;
const server = http.createServer((req, res) => {
  if (req.url === '/' || req.url === '/health' || req.url === '/ping') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({
      status: 'online',
      bot: config.brand.name || 'Telegram Digital Store Bot',
      uptime_seconds: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
    }));
    return;
  }
  res.writeHead(404, { 'Content-Type': 'text/plain' });
  res.end('Not Found');
});

server.listen(PORT, () => {
  console.log(`🌐 Cloud health-check server listening on port ${PORT}`);
});

// Graceful Shutdown & Process Crash Guards
process.once('SIGINT', () => {
  server.close();
  bot.stop('SIGINT');
});
process.once('SIGTERM', () => {
  server.close();
  bot.stop('SIGTERM');
});

process.on('unhandledRejection', (reason) => {
  if (reason?.response?.error_code === 409) {
    console.warn('⚠️ Telegram 409 Conflict: another instance of this bot is running. Only one instance can run at a time.');
    return;
  }
  console.error('⚠️ Unhandled Rejection:', reason?.message || reason);
});

process.on('uncaughtException', (err) => {
  if (err?.response?.error_code === 409) {
    console.warn('⚠️ Telegram 409 Conflict: another instance of this bot is running.');
    return;
  }
  console.error('⚠️ Uncaught Exception:', err?.message || err);
});
