/**
 * ------------------------------------------------------------------
 * 🛠️ ADMIN & OWNER KEYBOARDS (src/keyboards/adminKeyboards.js)
 * ------------------------------------------------------------------
 * Purpose:
 *  - Main Admin Dashboard 2-column keyboard.
 *  - Owner Setup Center keyboard.
 *  - 10% to 100% Quick Profit Margin presets with active ✅ indicator.
 *  - Customer price cap and user management action buttons.
 *
 * 👉 Edit this file to customize:
 *  - Admin button layouts, profit preset buttons, or setup menus.
 * ------------------------------------------------------------------
 */

import { Markup } from 'telegraf';
import { config } from '../config/config.js';
import { formatCurrency } from '../utils/formatters.js';

/**
 * Standard Admin Console Main Dashboard Keyboard
 * Organized cleanly into intuitive 2-column action groups.
 */
export function getAdminDashboardKeyboard(
  pendingCount = 0,
  autoApprove = config.autoTopupApproval,
  currentProfit = config.pricing.profitMarginPercent,
  currentLimit = config.pricing.customerMaxPrice,
  currentAiProfit = config.pricing.aiProfitMarginPercent,
  currentAiLimit = config.pricing.aiCustomerMaxPrice,
  currentSmmProfit = config.pricing.smmProfitMarginPercent,
  maintenanceMode = config.maintenanceMode
) {
  const pendingLabel = pendingCount > 0 ? `⏳ Pending Top-ups (${pendingCount})` : '⏳ Pending Top-ups (0)';
  const autoLabel = autoApprove ? '⚡ Auto-Approve: 🟢 ON' : '⚡ Auto-Approve: 🔴 OFF';
  const limitLabel = currentLimit > 0 ? `⚙️ Cap: ${formatCurrency(currentLimit)}` : '⚙️ Cap: No Limit';
  const maintenanceLabel = maintenanceMode ? '🛠️ Maintenance: 🔴 ON' : '🛠️ Maintenance: 🟢 OFF';

  return Markup.inlineKeyboard([
    [
      Markup.button.callback(`🤖 AI Accounts (${currentAiProfit}%)`, 'admin_ai_control'),
      Markup.button.callback(`🗳️ Social Media (${currentSmmProfit}%)`, 'admin_smm_control'),
    ],
    [
      Markup.button.callback(`📈 TG Profit: ${currentProfit}%`, 'admin_profit_menu'),
      Markup.button.callback(limitLabel, 'admin_limit_menu'),
    ],
    [
      Markup.button.callback('💰 Profit & Revenue', 'admin_profit_report'),
      Markup.button.callback('⚡ Supplier Balances', 'admin_api_balance'),
    ],
    [
      Markup.button.callback(pendingLabel, 'admin_pending_requests'),
      Markup.button.callback(autoLabel, 'admin_toggle_auto_topup'),
    ],
    [
      Markup.button.callback(maintenanceLabel, 'admin_toggle_maintenance'),
      Markup.button.callback('🎁 Rewards & Levels', 'admin_rewards_levels'),
    ],
    [
      Markup.button.callback('👥 User Manager', 'admin_users'),
      Markup.button.callback('🔍 Search User', 'admin_search_user_prompt'),
    ],
    [
      Markup.button.callback('📢 Broadcast Msg', 'admin_broadcast'),
      Markup.button.callback('📥 Export Orders CSV', 'export_orders'),
    ],
    [
      Markup.button.callback('💾 Backup Database (.db)', 'admin_backup_db'),
      Markup.button.callback('⚙️ Owner Setup Center', 'admin_owner_setup'),
    ],
    [
      Markup.button.callback('❓ Admin Help', 'admin_help_menu'),
      Markup.button.callback('🏠 Exit to Store Menu', 'menu'),
    ],
  ]);
}

/**
 * Store Owner Control & Setup Center Keyboard
 */
export function getOwnerSetupKeyboard(
  autoApprove = config.autoTopupApproval,
  currentProfit = config.pricing.profitMarginPercent,
  currentLimit = config.pricing.customerMaxPrice
) {
  const limitLabel = currentLimit > 0 ? formatCurrency(currentLimit) : 'No limit';

  return Markup.inlineKeyboard([
    [
      Markup.button.callback(`📈 Profit Margin (${currentProfit}%)`, 'admin_profit_menu'),
      Markup.button.callback(`⚙️ Price Cap (${limitLabel})`, 'admin_limit_menu'),
    ],
    [
      Markup.button.callback('🏦 ABA Bank Setup', 'admin_set_aba'),
      Markup.button.callback('👤 Bank Name Setup', 'admin_set_bank_name'),
    ],
    [
      Markup.button.callback('🪙 Binance USDT Setup', 'admin_set_binance'),
      Markup.button.callback(`⚡ Auto-Approve: ${autoApprove ? '🟢 ON' : '🔴 OFF'}`, 'admin_toggle_auto_topup'),
    ],
    [
      Markup.button.callback('🏷️ Store Brand Name', 'admin_set_brand_name'),
      Markup.button.callback('✍️ Store Tagline', 'admin_set_brand_tagline'),
    ],
    [
      Markup.button.callback('📞 Support Username', 'admin_set_support'),
      Markup.button.callback('📝 Welcome Message', 'admin_set_welcome_text'),
    ],
    [
      Markup.button.callback('💳 Top-up Text', 'admin_set_topup_instructions'),
      Markup.button.callback('🛍️ Catalog Intro', 'admin_set_catalog_intro'),
    ],
    [
      Markup.button.callback('⬅️ Back to Dashboard', 'admin_dashboard'),
      Markup.button.callback('🏠 Store Menu', 'menu'),
    ],
  ]);
}

/**
 * Dedicated Profit & Financial Analytics Keyboard
 */
export function getProfitReportKeyboard() {
  return Markup.inlineKeyboard([
    [
      Markup.button.callback('📈 Change Profit Margin (10%-100%)', 'admin_profit_menu'),
      Markup.button.callback('⚙️ Change Price Limit ($)', 'admin_limit_menu'),
    ],
    [
      Markup.button.callback('🔄 Refresh Report', 'admin_profit_report'),
      Markup.button.callback('📥 Export CSV Report', 'export_orders'),
    ],
    [
      Markup.button.callback('⬅️ Back to Dashboard', 'admin_dashboard'),
      Markup.button.callback('🏠 Store Menu', 'menu'),
    ],
  ]);
}

/**
 * Profit Margin Selection Keyboard with 10% to 100% options + active indicators
 */
export function getAdminProfitKeyboard(currentMargin = config.pricing.profitMarginPercent) {
  const activeMargin = Number(currentMargin);

  const formatProfitBtn = (percent) => {
    const isSelected = activeMargin === percent;
    return Markup.button.callback(
      isSelected ? `✅ ${percent}%` : `${percent}%`,
      `admin_profit:${percent}`
    );
  };

  const presets = [10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 150, 200];
  const isCustomActive = !presets.includes(activeMargin) && activeMargin > 0;
  const customLabel = isCustomActive ? `✅ Custom: ${activeMargin}% (Tap to edit)` : '✏️ Type Custom Profit %';

  return Markup.inlineKeyboard([
    [
      formatProfitBtn(10),
      formatProfitBtn(20),
      formatProfitBtn(30),
      formatProfitBtn(40),
    ],
    [
      formatProfitBtn(50),
      formatProfitBtn(60),
      formatProfitBtn(70),
      formatProfitBtn(80),
    ],
    [
      formatProfitBtn(90),
      formatProfitBtn(100),
      formatProfitBtn(150),
      formatProfitBtn(200),
    ],
    [
      Markup.button.callback(customLabel, 'admin_custom_profit_prompt'),
    ],
    [
      Markup.button.callback('⬅️ Back to Setup', 'admin_owner_setup'),
      Markup.button.callback('🏠 Admin Dashboard', 'admin_dashboard'),
    ],
  ]);
}

/**
 * Customer Max Price Limit Keyboard with active indicators
 */
export function getAdminLimitKeyboard(currentLimit = config.pricing.customerMaxPrice) {
  const activeLimit = Number(currentLimit);

  const formatLimitBtn = (val, label) => {
    const isSelected = Math.abs(activeLimit - val) < 0.001;
    return Markup.button.callback(
      isSelected ? `✅ ${label}` : label,
      `admin_limit:${val}`
    );
  };

  return Markup.inlineKeyboard([
    [
      formatLimitBtn(0, 'No limit ($0)'),
      formatLimitBtn(0.8, 'Max $0.80'),
      formatLimitBtn(1.0, 'Max $1.00'),
    ],
    [
      formatLimitBtn(1.5, 'Max $1.50'),
      formatLimitBtn(2.0, 'Max $2.00'),
      formatLimitBtn(2.5, 'Max $2.50'),
    ],
    [
      formatLimitBtn(3.0, 'Max $3.00'),
      formatLimitBtn(4.0, 'Max $4.00'),
      formatLimitBtn(5.0, 'Max $5.00'),
    ],
    [
      Markup.button.callback('✏️ Type Custom Price Limit ($)', 'admin_custom_limit_prompt'),
    ],
    [
      Markup.button.callback('⬅️ Back to Setup', 'admin_owner_setup'),
      Markup.button.callback('🏠 Admin Dashboard', 'admin_dashboard'),
    ],
  ]);
}

/**
 * Store Branding & Payment Info Customization Keyboard
 */
export function getAdminBrandKeyboard() {
  return Markup.inlineKeyboard([
    [
      Markup.button.callback('Store Name', 'admin_set_brand_name'),
      Markup.button.callback('Tagline', 'admin_set_brand_tagline'),
    ],
    [
      Markup.button.callback('Support Contact', 'admin_set_support'),
      Markup.button.callback('Bank Owner Name', 'admin_set_bank_name'),
    ],
    [
      Markup.button.callback('ABA Account ID', 'admin_set_aba'),
      Markup.button.callback('Binance Address', 'admin_set_binance'),
    ],
    [
      Markup.button.callback('Welcome Text', 'admin_set_welcome_text'),
      Markup.button.callback('Top-up Text', 'admin_set_topup_instructions'),
    ],
    [
      Markup.button.callback('Help Message', 'admin_set_support_message'),
      Markup.button.callback('Catalog Intro', 'admin_set_catalog_intro'),
    ],
    [
      Markup.button.callback('⬅️ Back to Setup', 'admin_owner_setup'),
      Markup.button.callback('🏠 Admin Dashboard', 'admin_dashboard'),
    ],
  ]);
}

/**
 * Single User Management Actions Keyboard
 */
export function getAdminUserActionsKeyboard(userId, isBanned) {
  return Markup.inlineKeyboard([
    [
      Markup.button.callback(isBanned ? '✅ Unban User' : '🚫 Ban User', `admin_toggle_ban:${userId}`),
    ],
    [
      Markup.button.callback('+$5', `admin_balance_adjust:${userId}:5`),
      Markup.button.callback('+$10', `admin_balance_adjust:${userId}:10`),
      Markup.button.callback('+$20', `admin_balance_adjust:${userId}:20`),
      Markup.button.callback('+$50', `admin_balance_adjust:${userId}:50`),
    ],
    [
      Markup.button.callback('✏️ Set Exact Balance', `admin_set_balance:${userId}`),
      Markup.button.callback('🗑️ Clear to $0', `admin_clear_balance:${userId}`),
    ],
    [
      Markup.button.callback('⬅️ Back to Users', 'admin_users'),
      Markup.button.callback('🏠 Admin Dashboard', 'admin_dashboard'),
    ],
  ]);
}

/**
 * Top-Up Approval Request Keyboard for Admin
 */
export function getTopupApprovalKeyboard(requestId) {
  return Markup.inlineKeyboard([
    [
      Markup.button.callback('✅ Approve', `approve_topup:${requestId}`),
      Markup.button.callback('❌ Reject', `reject_topup:${requestId}`),
    ],
  ]);
}

/**
 * AI Tools & Digital Products Main Admin Control Keyboard
 */
export function getAdminAiControlKeyboard(
  aiMargin = config.pricing.aiProfitMarginPercent,
  aiLimit = config.pricing.aiCustomerMaxPrice
) {
  const limitLabel = aiLimit > 0 ? formatCurrency(aiLimit) : 'No limit ($0)';

  return Markup.inlineKeyboard([
    [
      Markup.button.callback(`📈 Profit Margin (${aiMargin}%)`, 'admin_ai_profit_menu'),
      Markup.button.callback(`⚙️ Price Limit (${limitLabel})`, 'admin_ai_limit_menu'),
    ],
    [
      Markup.button.callback('🔄 Sync API Cache', 'admin_sync_cache'),
      Markup.button.callback('⚡ Supplier Balance', 'admin_api_balance'),
    ],
    [
      Markup.button.callback('📦 Inspect AI & SMM Stock', 'admin_ai_stock_view'),
    ],
    [
      Markup.button.callback('⬅️ Back to Admin Dashboard', 'admin_dashboard'),
      Markup.button.callback('🏠 Store Menu', 'menu'),
    ],
  ]);
}

/**
 * AI Profit Margin Preset Selection Keyboard
 */
export function getAdminAiProfitKeyboard(currentMargin = config.pricing.aiProfitMarginPercent) {
  const activeMargin = Number(currentMargin);

  const formatProfitBtn = (percent) => {
    const isSelected = activeMargin === percent;
    return Markup.button.callback(
      isSelected ? `✅ ${percent}%` : `${percent}%`,
      `admin_ai_profit:${percent}`
    );
  };

  const presets = [20, 30, 50, 75, 100, 150, 200, 300];
  const isCustomActive = !presets.includes(activeMargin) && activeMargin > 0;
  const customLabel = isCustomActive ? `✅ Custom: ${activeMargin}% (Tap to edit)` : '✏️ Type Custom AI Profit %';

  return Markup.inlineKeyboard([
    [
      formatProfitBtn(20),
      formatProfitBtn(30),
      formatProfitBtn(50),
      formatProfitBtn(75),
    ],
    [
      formatProfitBtn(100),
      formatProfitBtn(150),
      formatProfitBtn(200),
      formatProfitBtn(300),
    ],
    [
      Markup.button.callback(customLabel, 'admin_custom_ai_profit_prompt'),
    ],
    [
      Markup.button.callback('⬅️ Back to AI Controls', 'admin_ai_control'),
      Markup.button.callback('🏠 Admin Dashboard', 'admin_dashboard'),
    ],
  ]);
}

/**
 * AI Price Cap Limit Selection Keyboard
 */
export function getAdminAiLimitKeyboard(currentLimit = config.pricing.aiCustomerMaxPrice) {
  const activeLimit = Number(currentLimit);

  const formatLimitBtn = (val, label) => {
    const isSelected = Math.abs(activeLimit - val) < 0.001;
    return Markup.button.callback(
      isSelected ? `✅ ${label}` : label,
      `admin_ai_limit:${val}`
    );
  };

  return Markup.inlineKeyboard([
    [
      formatLimitBtn(0, 'No limit ($0)'),
      formatLimitBtn(5, 'Max $5.00'),
      formatLimitBtn(10, 'Max $10.00'),
    ],
    [
      formatLimitBtn(15, 'Max $15.00'),
      formatLimitBtn(20, 'Max $20.00'),
      formatLimitBtn(30, 'Max $30.00'),
    ],
    [
      formatLimitBtn(50, 'Max $50.00'),
      formatLimitBtn(100, 'Max $100.00'),
    ],
    [
      Markup.button.callback('✏️ Type Custom AI Price Limit ($)', 'admin_custom_ai_limit_prompt'),
    ],
    [
      Markup.button.callback('⬅️ Back to AI Controls', 'admin_ai_control'),
      Markup.button.callback('🏠 Admin Dashboard', 'admin_dashboard'),
    ],
  ]);
}

/**
 * Social Media Services (SMM) Main Admin Control Keyboard
 */
export function getAdminSmmControlKeyboard(
  smmMargin = config.pricing.smmProfitMarginPercent,
  smmLimit = config.pricing.smmCustomerMaxPrice
) {
  const limitLabel = smmLimit > 0 ? `${formatCurrency(smmLimit)}/1K` : 'No limit ($0)';

  return Markup.inlineKeyboard([
    [
      Markup.button.callback(`📈 SMM Profit (${smmMargin}%)`, 'admin_smm_profit_menu'),
      Markup.button.callback(`⚙️ Max Rate (${limitLabel})`, 'admin_smm_limit_menu'),
    ],
    [
      Markup.button.callback('🔄 Sync SMM & AI Cache', 'admin_sync_cache'),
      Markup.button.callback('⚡ Supplier Balance', 'admin_api_balance'),
    ],
    [
      Markup.button.callback('🗳️ View SMM Platforms & Costs', 'admin_smm_stock_view'),
    ],
    [
      Markup.button.callback('⬅️ Back to Admin Dashboard', 'admin_dashboard'),
      Markup.button.callback('🏠 Store Menu', 'menu'),
    ],
  ]);
}

/**
 * Social Media Services (SMM) Profit Margin Selection Keyboard
 */
export function getAdminSmmProfitKeyboard(currentMargin = config.pricing.smmProfitMarginPercent) {
  const activeMargin = Number(currentMargin);

  const formatProfitBtn = (percent) => {
    const isSelected = activeMargin === percent;
    return Markup.button.callback(
      isSelected ? `✅ ${percent}%` : `${percent}%`,
      `admin_smm_profit:${percent}`
    );
  };

  const presets = [30, 50, 75, 100, 150, 200, 300, 500];
  const isCustomActive = !presets.includes(activeMargin) && activeMargin > 0;
  const customLabel = isCustomActive ? `✅ Custom: ${activeMargin}% (Tap to edit)` : '✏️ Type Custom SMM Profit %';

  return Markup.inlineKeyboard([
    [
      formatProfitBtn(30),
      formatProfitBtn(50),
      formatProfitBtn(75),
      formatProfitBtn(100),
    ],
    [
      formatProfitBtn(150),
      formatProfitBtn(200),
      formatProfitBtn(300),
      formatProfitBtn(500),
    ],
    [
      Markup.button.callback(customLabel, 'admin_custom_smm_profit_prompt'),
    ],
    [
      Markup.button.callback('⬅️ Back to SMM Controls', 'admin_smm_control'),
      Markup.button.callback('🏠 Admin Dashboard', 'admin_dashboard'),
    ],
  ]);
}

/**
 * Social Media Services (SMM) Max Price Per 1K Limit Keyboard
 */
export function getAdminSmmLimitKeyboard(currentLimit = config.pricing.smmCustomerMaxPrice) {
  const activeLimit = Number(currentLimit);

  const formatLimitBtn = (val, label) => {
    const isSelected = Math.abs(activeLimit - val) < 0.001;
    return Markup.button.callback(
      isSelected ? `✅ ${label}` : label,
      `admin_smm_limit:${val}`
    );
  };

  return Markup.inlineKeyboard([
    [
      formatLimitBtn(0, 'No limit ($0)'),
      formatLimitBtn(1, 'Max $1/1K'),
      formatLimitBtn(3, 'Max $3/1K'),
    ],
    [
      formatLimitBtn(5, 'Max $5/1K'),
      formatLimitBtn(10, 'Max $10/1K'),
      formatLimitBtn(25, 'Max $25/1K'),
    ],
    [
      Markup.button.callback('✏️ Type Custom Max Rate ($/1K)', 'admin_custom_smm_limit_prompt'),
    ],
    [
      Markup.button.callback('⬅️ Back to SMM Controls', 'admin_smm_control'),
      Markup.button.callback('🏠 Admin Dashboard', 'admin_dashboard'),
    ],
  ]);
}

/**
 * Top-Up Rewards & VIP Level Limits Control Keyboard
 */
export function getAdminRewardsLevelsKeyboard(
  rewardsEnabled = config.rewards?.enabled !== false,
  rewardThreshold = config.rewards?.threshold ?? 50,
  rewardAmount = config.rewards?.amount ?? 1,
  silverMin = config.levels?.silver ?? 20,
  goldMin = config.levels?.gold ?? 50,
  diamondMin = config.levels?.diamond ?? 100
) {
  const toggleLabel = rewardsEnabled ? '🎁 Auto Top-Up Reward: 🟢 ON' : '🎁 Auto Top-Up Reward: 🔴 OFF';
  return Markup.inlineKeyboard([
    [Markup.button.callback(toggleLabel, 'admin_toggle_rewards')],
    [
      Markup.button.callback(`🎯 Threshold: ${formatCurrency(rewardThreshold)}`, 'admin_reward_threshold_prompt'),
      Markup.button.callback(`💵 Bonus: ${formatCurrency(rewardAmount)}`, 'admin_reward_amount_prompt'),
    ],
    [
      Markup.button.callback(`🥈 Silver: ${formatCurrency(silverMin)}`, 'admin_level_prompt:silver'),
      Markup.button.callback(`🥇 Gold: ${formatCurrency(goldMin)}`, 'admin_level_prompt:gold'),
    ],
    [
      Markup.button.callback(`💎 Diamond VIP: ${formatCurrency(diamondMin)}`, 'admin_level_prompt:diamond'),
    ],
    [
      Markup.button.callback('⬅️ Back to Dashboard', 'admin_dashboard'),
      Markup.button.callback('🏠 Store Menu', 'menu'),
    ],
  ]);
}
