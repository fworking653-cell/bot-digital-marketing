import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';

dotenv.config();

/**
 * Safely updates an environment variable in the .env file on disk
 */
export function updateEnvVariable(key, value) {
  try {
    const envPath = path.resolve('.env');
    if (!fs.existsSync(envPath)) return;
    let content = fs.readFileSync(envPath, 'utf8');
    const regex = new RegExp(`^${key}=.*$`, 'm');
    const newLine = `${key}=${value}`;
    if (regex.test(content)) {
      content = content.replace(regex, newLine);
    } else {
      content += `\n${newLine}\n`;
    }
    fs.writeFileSync(envPath, content, 'utf8');
  } catch (err) {
    console.error(`Failed to update ${key} in .env:`, err.message);
  }
}

// Dynamic runtime configuration
export const config = {
  // Telegram Bot
  botToken: process.env.TELEGRAM_BOT_TOKEN || '',
  adminChatId: process.env.ADMIN_CHAT_ID ? String(process.env.ADMIN_CHAT_ID).split(',')[0].trim() : null,
  adminChatIds: String(process.env.ADMIN_CHAT_ID || '')
    .split(',')
    .map((id) => Number(id.trim()))
    .filter((id) => Number.isFinite(id) && id > 0),
  orderChannelId: process.env.ORDER_CHANNEL_ID || '-1003810203175',
  paymentGroupId: process.env.PAYMENT_GROUP_ID ? Number(process.env.PAYMENT_GROUP_ID) : null,
  autoTopupApproval: String(process.env.AUTO_TOPUP_APPROVAL || 'false').toLowerCase() === 'true' || process.env.AUTO_TOPUP_APPROVAL === '1',
  maintenanceMode: false,

  // TG-Lion API
  tgLion: {
    baseUrl: process.env.TG_LION_BASE_URL || 'https://TG-Lion.net',
    apiKey: process.env.TG_LION_API_KEY || '',
    yourId: process.env.TG_LION_YOUR_ID || '',
  },

  // AI Tools & Digital Products API (VersenAuto)
  aitoolify: {
    baseUrl: process.env.AITOOLIFY_BASE_URL || 'https://versenauto.autos/api/v1',
    apiKey: process.env.AITOOLIFY_API_KEY || '',
  },

  // Store & Brand Info
  brand: {
    name: process.env.BRAND_NAME || 'TG Digital Market',
    tagline: process.env.BRAND_TAGLINE || '⚡ Ready-to-Use Telegram Accounts • 🔒 Instant Login Code • 🚀 Fast Delivery',
    support: process.env.SUPPORT_CONTACT || '@a_tao_16',
    supportContact: process.env.SUPPORT_CONTACT || '@a_tao_16',
    welcomeText: process.env.WELCOME_TEXT || 'Welcome to our Telegram Account Store! Purchase ready-to-use Telegram accounts with instant automated login OTP codes.',
    topupInstructions: process.env.TOPUP_INSTRUCTIONS || 'Choose your top-up amount, scan the ABA QR code, and send your receipt screenshot for instant wallet credit.',
    supportMessageText: process.env.SUPPORT_MESSAGE_TEXT || 'Need assistance with your Telegram Account purchase, top-up, or login code? Our support team is here to help you 24/7.',
    catalogIntro: process.env.PRODUCT_CATALOG_INTRO || 'Select a country below to get a ready-to-use Telegram Account instantly:',
  },

  // Payment Details
  payment: {
    bankAccountName: process.env.BANK_ACCOUNT_NAME || 'VY SOPHAI',
    abaAccountId: process.env.ABA_ACCOUNT_ID || '016 159 237',
    binanceId: process.env.BINANCE_ID || 'Not set',
    abaQrPath: process.env.ABA_QR_PATH || 'data/aba_qr.png',
  },

  // Pricing & Reseller Rules
  pricing: {
    customerMaxPrice: Number(process.env.CUSTOMER_MAX_PRICE || 0),
    profitMarginPercent: Number(process.env.PROFIT_MARGIN_PERCENT || 30),
    aiProfitMarginPercent: Number(process.env.AI_PROFIT_MARGIN_PERCENT || 50),
    aiCustomerMaxPrice: Number(process.env.AI_CUSTOMER_MAX_PRICE || 0),
    smmProfitMarginPercent: Number(process.env.SMM_PROFIT_MARGIN_PERCENT ?? process.env.AI_PROFIT_MARGIN_PERCENT ?? 100),
    smmCustomerMaxPrice: Number(process.env.SMM_CUSTOMER_MAX_PRICE || 0),
  },

  // Top-Up Milestone Rewards (Configurable from Admin Console)
  rewards: {
    enabled: String(process.env.TOPUP_REWARD_ENABLED || 'true').toLowerCase() !== 'false',
    threshold: Number(process.env.TOPUP_REWARD_THRESHOLD || 50),
    amount: Number(process.env.TOPUP_REWARD_AMOUNT || 1.0),
  },

  // VIP Customer Level Spending Thresholds (Configurable from Admin Console)
  levels: {
    silver: Number(process.env.LEVEL_SILVER_MIN || 20),
    gold: Number(process.env.LEVEL_GOLD_MIN || 50),
    diamond: Number(process.env.LEVEL_DIAMOND_MIN || 100),
  },

  // Pre-configured pricing tiers & packages
  pricingPlans: [
    {
      id: 'starter',
      label: 'Starter Telegram Account',
      maxPrice: 1.0,
      description: 'Affordable accounts ready for immediate login',
      badge: '🥉 Starter',
      category: 'Entry',
    },
    {
      id: 'standard',
      label: 'Standard Telegram Account',
      maxPrice: 2.5,
      description: 'Popular high-quality accounts with instant login code',
      badge: '🥈 Most Popular',
      category: 'Standard',
    },
    {
      id: 'premium',
      label: 'Premium Telegram Account',
      maxPrice: 4.5,
      description: 'Top-tier clean accounts from high-reputation countries',
      badge: '🥇 VIP Access',
      category: 'Premium',
    },
  ],

  productCategories: [
    {
      id: 'starter',
      name: 'Starter Telegram Accounts',
      description: 'Budget-friendly ready-to-use Telegram accounts',
    },
    {
      id: 'standard',
      name: 'Standard Telegram Accounts',
      description: 'Most popular verified Telegram accounts with fast login codes',
    },
    {
      id: 'premium',
      name: 'Premium Telegram Accounts',
      description: 'High-tier private Telegram accounts with maximum stability',
    },
  ],

  featuredPackages: [
    {
      id: 'standard',
      title: 'Standard Package',
      price: 2.5,
      tag: '⭐ Most Popular',
      text: 'Perfect for everyday OTP and verification needs.',
    },
    {
      id: 'premium',
      title: 'Premium Package',
      price: 4.5,
      tag: '🔥 VIP Access',
      text: 'Maximum country coverage and highest delivery rate.',
    },
  ],
};

// Dynamic runtime configuration modifiers with persistence
export async function setCustomerPriceLimit(value, persist = true) {
  const parsed = Number(value);
  if (Number.isFinite(parsed)) {
    config.pricing.customerMaxPrice = Math.max(0, parsed);
    if (persist) {
      try {
        const { setSystemSetting } = await import('../db/index.js');
        await setSystemSetting('customer_max_price', config.pricing.customerMaxPrice);
        updateEnvVariable('CUSTOMER_MAX_PRICE', String(config.pricing.customerMaxPrice));
      } catch {}
    }
  }
  return config.pricing.customerMaxPrice;
}

export async function setProfitMargin(value, persist = true) {
  const parsed = Number(value);
  if (Number.isFinite(parsed)) {
    config.pricing.profitMarginPercent = Math.min(Math.max(parsed, 0), 1000);
    if (persist) {
      try {
        const { setSystemSetting } = await import('../db/index.js');
        await setSystemSetting('profit_margin', config.pricing.profitMarginPercent);
        updateEnvVariable('PROFIT_MARGIN_PERCENT', String(config.pricing.profitMarginPercent));
      } catch {}
    }
  }
  return config.pricing.profitMarginPercent;
}

export async function setAiProfitMargin(value, persist = true) {
  const parsed = Number(value);
  if (Number.isFinite(parsed)) {
    config.pricing.aiProfitMarginPercent = Math.min(Math.max(parsed, 0), 1000);
    if (persist) {
      try {
        const { setSystemSetting } = await import('../db/index.js');
        await setSystemSetting('ai_profit_margin', config.pricing.aiProfitMarginPercent);
        updateEnvVariable('AI_PROFIT_MARGIN_PERCENT', String(config.pricing.aiProfitMarginPercent));
      } catch (e) {
        console.error('Failed to persist ai profit margin:', e.message);
      }
    }
  }
  return config.pricing.aiProfitMarginPercent;
}

export async function setAiCustomerPriceLimit(value, persist = true) {
  const parsed = Number(value);
  if (Number.isFinite(parsed)) {
    config.pricing.aiCustomerMaxPrice = Math.max(0, parsed);
    if (persist) {
      try {
        const { setSystemSetting } = await import('../db/index.js');
        await setSystemSetting('ai_price_limit', config.pricing.aiCustomerMaxPrice);
        updateEnvVariable('AI_CUSTOMER_MAX_PRICE', String(config.pricing.aiCustomerMaxPrice));
      } catch (e) {
        console.error('Failed to persist ai price limit:', e.message);
      }
    }
  }
  return config.pricing.aiCustomerMaxPrice;
}

export async function setSmmProfitMargin(value, persist = true) {
  const parsed = Number(value);
  if (Number.isFinite(parsed)) {
    config.pricing.smmProfitMarginPercent = Math.min(Math.max(parsed, 0), 1000);
    if (persist) {
      try {
        const { setSystemSetting } = await import('../db/index.js');
        await setSystemSetting('smm_profit_margin', config.pricing.smmProfitMarginPercent);
        updateEnvVariable('SMM_PROFIT_MARGIN_PERCENT', String(config.pricing.smmProfitMarginPercent));
      } catch (e) {
        console.error('Failed to persist smm profit margin:', e.message);
      }
    }
  }
  return config.pricing.smmProfitMarginPercent;
}

export async function setSmmCustomerPriceLimit(value, persist = true) {
  const parsed = Number(value);
  if (Number.isFinite(parsed)) {
    config.pricing.smmCustomerMaxPrice = Math.max(0, parsed);
    if (persist) {
      try {
        const { setSystemSetting } = await import('../db/index.js');
        await setSystemSetting('smm_price_limit', config.pricing.smmCustomerMaxPrice);
        updateEnvVariable('SMM_CUSTOMER_MAX_PRICE', String(config.pricing.smmCustomerMaxPrice));
      } catch (e) {
        console.error('Failed to persist smm price limit:', e.message);
      }
    }
  }
  return config.pricing.smmCustomerMaxPrice;
}

export async function toggleAutoTopup(persist = true) {
  config.autoTopupApproval = !config.autoTopupApproval;
  if (persist) {
    try {
      const { setSystemSetting } = await import('../db/index.js');
      await setSystemSetting('auto_topup_approval', config.autoTopupApproval ? 'true' : 'false');
      updateEnvVariable('AUTO_TOPUP_APPROVAL', String(config.autoTopupApproval));
    } catch {}
  }
  return config.autoTopupApproval;
}

export async function toggleMaintenanceMode(persist = true) {
  const nextValue = !config.maintenanceMode;
  if (persist) {
    const { setSystemSetting } = await import('../db/index.js');
    await setSystemSetting('maintenance_mode', nextValue ? 'true' : 'false');
  }
  config.maintenanceMode = nextValue;
  return config.maintenanceMode;
}

export async function toggleRewardsEnabled(persist = true) {
  const nextValue = !config.rewards.enabled;
  config.rewards.enabled = nextValue;
  if (persist) {
    try {
      const { setSystemSetting } = await import('../db/index.js');
      await setSystemSetting('rewards_enabled', nextValue ? 'true' : 'false');
    } catch {}
  }
  return config.rewards.enabled;
}

export async function setRewardThreshold(value, persist = true) {
  const parsed = Number(value);
  if (Number.isFinite(parsed) && parsed > 0) {
    config.rewards.threshold = Math.round(parsed * 100) / 100;
    if (persist) {
      try {
        const { setSystemSetting } = await import('../db/index.js');
        await setSystemSetting('reward_threshold', config.rewards.threshold);
      } catch {}
    }
  }
  return config.rewards.threshold;
}

export async function setRewardAmount(value, persist = true) {
  const parsed = Number(value);
  if (Number.isFinite(parsed) && parsed >= 0) {
    config.rewards.amount = Math.round(parsed * 100) / 100;
    if (persist) {
      try {
        const { setSystemSetting } = await import('../db/index.js');
        await setSystemSetting('reward_amount', config.rewards.amount);
      } catch {}
    }
  }
  return config.rewards.amount;
}

export async function setLevelThreshold(tier, value, persist = true) {
  const parsed = Number(value);
  if (!['silver', 'gold', 'diamond'].includes(tier)) return 0;
  if (Number.isFinite(parsed) && parsed > 0) {
    config.levels[tier] = Math.round(parsed * 100) / 100;
    if (persist) {
      try {
        const { setSystemSetting } = await import('../db/index.js');
        await setSystemSetting(`level_${tier}`, config.levels[tier]);
      } catch {}
    }
  }
  return config.levels[tier];
}

const BRAND_TO_ENV_MAP = {
  brand_name: 'BRAND_NAME',
  brand_tagline: 'BRAND_TAGLINE',
  support: 'SUPPORT_CONTACT',
  bank_name: 'BANK_ACCOUNT_NAME',
  aba: 'ABA_ACCOUNT_ID',
  binance: 'BINANCE_ID',
  welcome_text: 'WELCOME_TEXT',
  topup_instructions: 'TOPUP_INSTRUCTIONS',
  support_message: 'SUPPORT_MESSAGE_TEXT',
  catalog_intro: 'PRODUCT_CATALOG_INTRO',
};

export async function setBrandSetting(key, value, persist = true) {
  const clean = String(value || '').trim();
  if (!clean) return;

  switch (key) {
    case 'brand_name':
      config.brand.name = clean;
      break;
    case 'brand_tagline':
      config.brand.tagline = clean;
      break;
    case 'support':
      config.brand.supportContact = clean;
      break;
    case 'bank_name':
      config.payment.bankAccountName = clean;
      break;
    case 'aba':
      config.payment.abaAccountId = clean;
      break;
    case 'binance':
      config.payment.binanceId = clean;
      break;
    case 'welcome_text':
      config.brand.welcomeText = clean;
      break;
    case 'topup_instructions':
      config.brand.topupInstructions = clean;
      break;
    case 'support_message':
      config.brand.supportMessageText = clean;
      break;
    case 'catalog_intro':
      config.brand.catalogIntro = clean;
      break;
  }

  if (persist) {
    try {
      const { setSystemSetting } = await import('../db/index.js');
      await setSystemSetting(key, clean);
      if (BRAND_TO_ENV_MAP[key]) {
        updateEnvVariable(BRAND_TO_ENV_MAP[key], clean);
      }
    } catch {}
  }
}

export function applyPersistedSettings(settingsList = []) {
  for (const item of settingsList) {
    if (!item || !item.key) continue;
    if (item.key === 'profit_margin') {
      config.pricing.profitMarginPercent = Number(item.value);
    } else if (item.key === 'customer_max_price') {
      config.pricing.customerMaxPrice = Number(item.value);
    } else if (item.key === 'ai_profit_margin') {
      config.pricing.aiProfitMarginPercent = Number(item.value);
    } else if (item.key === 'ai_price_limit') {
      config.pricing.aiCustomerMaxPrice = Number(item.value);
    } else if (item.key === 'smm_profit_margin') {
      config.pricing.smmProfitMarginPercent = Number(item.value);
    } else if (item.key === 'smm_price_limit') {
      config.pricing.smmCustomerMaxPrice = Number(item.value);
    } else if (item.key === 'auto_topup_approval') {
      config.autoTopupApproval = item.value === 'true' || item.value === '1';
    } else if (item.key === 'maintenance_mode') {
      config.maintenanceMode = item.value === 'true' || item.value === '1';
    } else if (item.key === 'rewards_enabled') {
      config.rewards.enabled = item.value !== 'false' && item.value !== '0';
    } else if (item.key === 'reward_threshold') {
      const v = Number(item.value);
      if (Number.isFinite(v) && v > 0) config.rewards.threshold = v;
    } else if (item.key === 'reward_amount') {
      const v = Number(item.value);
      if (Number.isFinite(v) && v >= 0) config.rewards.amount = v;
    } else if (item.key === 'level_silver') {
      const v = Number(item.value);
      if (Number.isFinite(v) && v > 0) config.levels.silver = v;
    } else if (item.key === 'level_gold') {
      const v = Number(item.value);
      if (Number.isFinite(v) && v > 0) config.levels.gold = v;
    } else if (item.key === 'level_diamond') {
      const v = Number(item.value);
      if (Number.isFinite(v) && v > 0) config.levels.diamond = v;
    } else {
      setBrandSetting(item.key, item.value, false);
    }
  }
}

export function resolveCustomerPlan(priceLimit) {
  const parsed = Number(priceLimit);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return config.pricingPlans[1];
  }
  const matched = config.pricingPlans.find((plan) => parsed <= plan.maxPrice);
  return matched || config.pricingPlans[config.pricingPlans.length - 1];
}

export function getPlanById(planId) {
  return config.pricingPlans.find((plan) => plan.id === planId) || config.pricingPlans[1];
}
