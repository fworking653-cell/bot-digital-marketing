import fs from 'fs';
import path from 'path';
import sqlite3 from 'sqlite3';
import { config } from '../config/config.js';

const dbDir = path.join(process.cwd(), 'data');
const dbPath = path.join(dbDir, 'bot.db');
const seedDbPath = path.join(process.cwd(), 'initial_data', 'bot.db');
const seedQrPath = path.join(process.cwd(), 'initial_data', 'aba_qr.png');
const targetQrPath = path.join(dbDir, 'aba_qr.png');

fs.mkdirSync(dbDir, { recursive: true });

// Auto-seed volume on first mount if empty
if (!fs.existsSync(dbPath) && fs.existsSync(seedDbPath)) {
  try {
    fs.copyFileSync(seedDbPath, dbPath);
    console.log('✅ Initialized persistent volume with existing user database!');
  } catch (err) {
    console.error('Failed to copy seed database to volume:', err);
  }
}

if (!fs.existsSync(targetQrPath) && fs.existsSync(seedQrPath)) {
  try {
    fs.copyFileSync(seedQrPath, targetQrPath);
  } catch {}
}

const db = new sqlite3.Database(dbPath);

export function run(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function onRun(err) {
      if (err) {
        reject(err);
        return;
      }
      resolve({ lastID: this.lastID, changes: this.changes });
    });
  });
}

export function get(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => {
      if (err) {
        reject(err);
        return;
      }
      resolve(row || null);
    });
  });
}

export function all(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => {
      if (err) {
        reject(err);
        return;
      }
      resolve(rows || []);
    });
  });
}

export async function initDb() {
  // High-Concurrency Pragmas for SQLite (WAL Mode & Fast Busy Handlers)
  try {
    await run('PRAGMA journal_mode = WAL;');
    await run('PRAGMA synchronous = NORMAL;');
    await run('PRAGMA busy_timeout = 5000;');
  } catch {}

  await run(`
    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      username TEXT,
      first_name TEXT,
      last_name TEXT,
      country_code TEXT,
      country_name TEXT,
      phone_number TEXT,
      price TEXT,
      supplier_cost REAL DEFAULT 0,
      profit REAL DEFAULT 0,
      new_balance TEXT,
      status TEXT DEFAULT 'created',
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // Migrate existing tables if columns missing
  try {
    await run('ALTER TABLE orders ADD COLUMN supplier_cost REAL DEFAULT 0');
  } catch {}
  try {
    await run('ALTER TABLE orders ADD COLUMN profit REAL DEFAULT 0');
  } catch {}
  try {
    await run('ALTER TABLE orders ADD COLUMN product_id INTEGER DEFAULT 0');
  } catch {}
  try {
    await run('ALTER TABLE orders ADD COLUMN product_name TEXT DEFAULT ""');
  } catch {}
  try {
    await run('ALTER TABLE orders ADD COLUMN delivery_type TEXT DEFAULT "telegram_account"');
  } catch {}
  try {
    await run('ALTER TABLE orders ADD COLUMN delivered_data TEXT DEFAULT ""');
  } catch {}

  await run(`
    CREATE TABLE IF NOT EXISTS user_profiles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      telegram_id INTEGER UNIQUE NOT NULL,
      username TEXT,
      first_name TEXT,
      last_name TEXT,
      language TEXT DEFAULT 'en',
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP
    )
  `);

  try {
    await run('ALTER TABLE user_profiles ADD COLUMN language TEXT DEFAULT "en"');
  } catch {}
  try {
    await run('ALTER TABLE user_profiles ADD COLUMN has_chosen_lang INTEGER DEFAULT 0');
  } catch {}

  await run(`
    CREATE TABLE IF NOT EXISTS wallets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER UNIQUE NOT NULL,
      balance REAL DEFAULT 0,
      currency TEXT DEFAULT 'USD',
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP
    )
  `);

  await run(`
    CREATE TABLE IF NOT EXISTS subscriptions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      plan_id TEXT,
      status TEXT DEFAULT 'active',
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP
    )
  `);

  await run(`
    CREATE TABLE IF NOT EXISTS payment_requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      username TEXT,
      method TEXT,
      amount REAL DEFAULT 0,
      tx_id TEXT,
      proof_file_id TEXT,
      status TEXT DEFAULT 'pending',
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP
    )
  `);

  await run(`
    CREATE TABLE IF NOT EXISTS user_bans (
      user_id INTEGER UNIQUE NOT NULL,
      is_banned INTEGER DEFAULT 0,
      reason TEXT,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP
    )
  `);

  await run(`
    CREATE TABLE IF NOT EXISTS group_message_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      chat_id INTEGER,
      message_id INTEGER,
      text TEXT,
      trx_id TEXT,
      amount REAL DEFAULT 0,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    )
  `);

  await run(`
    CREATE TABLE IF NOT EXISTS bank_transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      chat_id INTEGER,
      message_id INTEGER,
      amount REAL NOT NULL,
      trx_id TEXT UNIQUE,
      apv TEXT,
      payer_name TEXT,
      status TEXT DEFAULT 'unclaimed',
      claimed_by_user_id INTEGER,
      claimed_at TEXT,
      raw_text TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    )
  `);

  await run(`
    CREATE TABLE IF NOT EXISTS system_settings (
      key TEXT PRIMARY KEY,
      value TEXT,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP
    )
  `);

  await run(`
    CREATE TABLE IF NOT EXISTS deposit_rewards (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      milestone_index INTEGER NOT NULL,
      threshold_amount REAL NOT NULL,
      reward_amount REAL NOT NULL,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(user_id, milestone_index)
    )
  `);

  // Performance Indexes for Instant Concurrency & Fast Queries
  await run('CREATE INDEX IF NOT EXISTS idx_orders_user_id ON orders(user_id);');
  await run('CREATE INDEX IF NOT EXISTS idx_wallets_user_id ON wallets(user_id);');
  await run('CREATE INDEX IF NOT EXISTS idx_user_profiles_telegram_id ON user_profiles(telegram_id);');
  await run('CREATE INDEX IF NOT EXISTS idx_payment_requests_user_id ON payment_requests(user_id);');
  await run('CREATE INDEX IF NOT EXISTS idx_bank_transactions_apv ON bank_transactions(apv);');
  await run('CREATE INDEX IF NOT EXISTS idx_bank_transactions_status ON bank_transactions(status);');
  await run('CREATE INDEX IF NOT EXISTS idx_deposit_rewards_user_id ON deposit_rewards(user_id);');
}

export async function setSystemSetting(key, value) {
  await run(
    `INSERT INTO system_settings (key, value, updated_at) VALUES (?, ?, CURRENT_TIMESTAMP)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = CURRENT_TIMESTAMP`,
    [key, String(value ?? '')]
  );
}

export async function getSystemSetting(key, fallback = null) {
  const row = await get('SELECT value FROM system_settings WHERE key = ?', [key]);
  return row ? row.value : fallback;
}

export async function getAllSystemSettings() {
  return all('SELECT * FROM system_settings');
}

export async function recordOrder(order) {
  const price = Number(order.price || 0);
  const supplierCost = Number(order.supplierCost || 0);
  const profit = Number(order.profit !== undefined ? order.profit : Math.max(0, price - supplierCost));

  const result = await run(
    `
      INSERT INTO orders (
        user_id, username, first_name, last_name, country_code, country_name,
        phone_number, price, supplier_cost, profit, new_balance, status,
        product_id, product_name, delivery_type, delivered_data
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `,
    [
      order.userId,
      order.username || '',
      order.firstName || '',
      order.lastName || '',
      order.countryCode || '',
      order.countryName || '',
      order.phoneNumber || '',
      order.price || '',
      supplierCost,
      profit,
      order.newBalance || '',
      order.status || 'created',
      order.productId || 0,
      order.productName || '',
      order.deliveryType || (order.productId ? 'digital_product' : 'telegram_account'),
      order.deliveredData || '',
    ],
  );

  return {
    id: result.lastID,
    ...order,
    supplierCost,
    profit,
    status: order.status || 'created',
  };
}

export async function upsertUserProfile(profile) {
  await run(
    `
      INSERT INTO user_profiles (telegram_id, username, first_name, last_name, language, updated_at)
      VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
      ON CONFLICT(telegram_id) DO UPDATE SET
        username = excluded.username,
        first_name = excluded.first_name,
        last_name = excluded.last_name,
        language = COALESCE(user_profiles.language, excluded.language, 'en'),
        updated_at = CURRENT_TIMESTAMP
    `,
    [
      profile.telegramId,
      profile.username || '',
      profile.firstName || '',
      profile.lastName || '',
      profile.language || 'en',
    ],
  );

  return get('SELECT * FROM user_profiles WHERE telegram_id = ?', [profile.telegramId]);
}

export async function getUserProfile(telegramId) {
  return get('SELECT * FROM user_profiles WHERE telegram_id = ?', [telegramId]);
}

export async function getUserLanguage(userId) {
  const row = await get('SELECT language FROM user_profiles WHERE telegram_id = ?', [Number(userId)]);
  return row?.language || 'en';
}

export async function setUserLanguage(userId, language) {
  const clean = ['km', 'en', 'zh'].includes(language) ? language : 'en';
  const numId = Number(userId);
  await run(
    `INSERT INTO user_profiles (telegram_id, language, has_chosen_lang) VALUES (?, ?, 1)
     ON CONFLICT(telegram_id) DO UPDATE SET language = excluded.language, has_chosen_lang = 1, updated_at = CURRENT_TIMESTAMP`,
    [numId, clean]
  );
  return clean;
}

export async function hasUserChosenLanguage(userId) {
  const row = await get('SELECT has_chosen_lang FROM user_profiles WHERE telegram_id = ?', [Number(userId)]);
  return Boolean(row && row.has_chosen_lang === 1);
}

export async function getAllProfiles() {
  return all('SELECT * FROM user_profiles ORDER BY updated_at DESC');
}

export async function getOrCreateWallet(userId) {
  await run(
    `INSERT INTO wallets (user_id, balance, currency) VALUES (?, 0, "USD")
     ON CONFLICT(user_id) DO NOTHING`,
    [userId]
  );
  return get('SELECT * FROM wallets WHERE user_id = ?', [userId]);
}

export async function adjustWallet(userId, delta) {
  await getOrCreateWallet(userId);
  const numDelta = Number(delta);
  if (!Number.isFinite(numDelta)) {
    return getOrCreateWallet(userId);
  }
  // Atomic SQL update guarantees 100% race-condition free concurrency
  await run(
    'UPDATE wallets SET balance = ROUND(balance + ?, 2), updated_at = CURRENT_TIMESTAMP WHERE user_id = ?',
    [numDelta, Number(userId)]
  );
  return getOrCreateWallet(userId);
}

export async function setWalletBalance(userId, nextBalance) {
  const current = await getOrCreateWallet(userId);
  const currentBalance = Number(current?.balance || 0);
  const safeNextBalance = Number(nextBalance);
  if (!Number.isFinite(safeNextBalance)) {
    return current;
  }
  const delta = safeNextBalance - currentBalance;
  return adjustWallet(userId, delta);
}

export async function getWallet(userId) {
  return getOrCreateWallet(userId);
}

export async function listWallets() {
  return all('SELECT * FROM wallets ORDER BY updated_at DESC');
}

export async function setUserBanStatus(userId, isBanned, reason = '') {
  const bannedFlag = isBanned ? 1 : 0;
  await run(
    `
      INSERT INTO user_bans (user_id, is_banned, reason, updated_at)
      VALUES (?, ?, ?, CURRENT_TIMESTAMP)
      ON CONFLICT(user_id) DO UPDATE SET
        is_banned = excluded.is_banned,
        reason = excluded.reason,
        updated_at = CURRENT_TIMESTAMP
    `,
    [userId, bannedFlag, reason || ''],
  );
  return getUserBanStatus(userId);
}

export async function getUserBanStatus(userId) {
  const row = await get('SELECT * FROM user_bans WHERE user_id = ?', [userId]);
  if (!row) {
    return { user_id: userId, is_banned: false, reason: '' };
  }

  return {
    user_id: Number(row.user_id),
    is_banned: Number(row.is_banned || 0) === 1,
    reason: row.reason || '',
    updated_at: row.updated_at,
  };
}

export async function saveSubscription(userId, planId, status = 'active') {
  const existing = await get('SELECT * FROM subscriptions WHERE user_id = ? ORDER BY created_at DESC LIMIT 1', [userId]);

  if (existing) {
    await run(
      'UPDATE subscriptions SET plan_id = ?, status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
      [planId, status, existing.id],
    );
    return get('SELECT * FROM subscriptions WHERE id = ?', [existing.id]);
  }

  await run(
    'INSERT INTO subscriptions (user_id, plan_id, status) VALUES (?, ?, ?)',
    [userId, planId, status],
  );

  return get('SELECT * FROM subscriptions WHERE user_id = ? ORDER BY created_at DESC LIMIT 1', [userId]);
}

export async function getSubscription(userId) {
  return get('SELECT * FROM subscriptions WHERE user_id = ? ORDER BY created_at DESC LIMIT 1', [userId]);
}

export async function getRecentOrderForUser(userId) {
  return get(
    `SELECT * FROM orders 
     WHERE user_id = ? AND (delivery_type = 'telegram_account' OR delivery_type IS NULL OR delivery_type = '')
     ORDER BY id DESC LIMIT 1`,
    [userId],
  );
}

export async function saveTelegramOtpToOrder(userId, phoneNumber, code, pass = null) {
  try {
    const cleanOtp = pass ? `OTP: ${code} | 2FA: ${pass}` : `OTP: ${code}`;
    await run(
      `UPDATE orders SET delivered_data = ?, status = 'completed'
       WHERE id = (
         SELECT id FROM orders
         WHERE user_id = ? AND phone_number = ?
         ORDER BY id DESC LIMIT 1
       )`,
      [cleanOtp, userId, String(phoneNumber)]
    );
  } catch {}
}

export async function getOrdersForUser(userId, limit = 5) {
  return all(
    'SELECT * FROM orders WHERE user_id = ? ORDER BY created_at DESC LIMIT ?',
    [userId, Number(limit) || 5],
  );
}

export const TOPUP_REWARD_THRESHOLD = 50;
export const TOPUP_REWARD_AMOUNT = 1.0;

export async function claimDepositMilestoneRewards(userId) {
  const numUserId = Number(userId);
  const rewardsEnabled = config.rewards?.enabled !== false;
  const threshold = Number(config.rewards?.threshold || TOPUP_REWARD_THRESHOLD);
  const bonusPerMilestone = Number(config.rewards?.amount ?? TOPUP_REWARD_AMOUNT);

  if (!rewardsEnabled || threshold <= 0 || bonusPerMilestone <= 0) {
    return {
      rewarded: false,
      count: 0,
      bonusAmount: 0,
      totalDeposited: 0,
      milestoneAmount: 0,
      newBalance: null,
    };
  }

  const depositRow = await get(
    `SELECT COALESCE(SUM(amount), 0) AS total_deposited
     FROM payment_requests
     WHERE user_id = ? AND status = 'approved'`,
    [numUserId]
  );

  const totalDeposited = Number(depositRow?.total_deposited || 0);
  const targetMilestones = Math.floor((totalDeposited + 1e-6) / threshold);

  if (targetMilestones <= 0) {
    return {
      rewarded: false,
      count: 0,
      bonusAmount: 0,
      totalDeposited,
      milestoneAmount: 0,
      newBalance: null,
    };
  }

  let newlyAwardedCount = 0;
  let bonusAmount = 0;
  let highestMilestoneAmount = 0;

  for (let idx = 1; idx <= targetMilestones; idx++) {
    const thresholdAmount = idx * threshold;
    const insertRes = await run(
      `INSERT OR IGNORE INTO deposit_rewards (user_id, milestone_index, threshold_amount, reward_amount)
       VALUES (?, ?, ?, ?)`,
      [numUserId, idx, thresholdAmount, bonusPerMilestone]
    );
    if (insertRes.changes > 0) {
      newlyAwardedCount += 1;
      bonusAmount = Number((bonusAmount + bonusPerMilestone).toFixed(2));
      highestMilestoneAmount = thresholdAmount;
    }
  }

  if (bonusAmount <= 0) {
    return {
      rewarded: false,
      count: 0,
      bonusAmount: 0,
      totalDeposited,
      milestoneAmount: 0,
      newBalance: null,
    };
  }

  const updatedWallet = await adjustWallet(numUserId, bonusAmount);
  return {
    rewarded: true,
    count: newlyAwardedCount,
    bonusAmount,
    totalDeposited,
    milestoneAmount: highestMilestoneAmount,
    newBalance: Number(updatedWallet?.balance || 0),
  };
}

export async function getUserSpendingSummary(userId) {
  const spendingRow = await get(
    `SELECT 
      COUNT(*) AS total_orders,
      COALESCE(SUM(CAST(price AS REAL)), 0) AS total_spent
     FROM orders 
     WHERE user_id = ?`,
    [userId]
  );
  const depositRow = await get(
    `SELECT 
      COUNT(*) AS total_deposits,
      COALESCE(SUM(amount), 0) AS total_deposited
     FROM payment_requests 
     WHERE user_id = ? AND status = 'approved'`,
    [userId]
  );
  const rewardRow = await get(
    `SELECT 
      COUNT(*) AS total_rewards,
      COALESCE(SUM(reward_amount), 0) AS total_rewarded
     FROM deposit_rewards
     WHERE user_id = ?`,
    [userId]
  );
  const wallet = await getWallet(userId);
  const profile = await getUserProfile(userId);

  return {
    totalOrders: Number(spendingRow?.total_orders || 0),
    totalSpent: Number(spendingRow?.total_spent || 0),
    totalDeposits: Number(depositRow?.total_deposits || 0),
    totalDeposited: Number(depositRow?.total_deposited || 0),
    totalRewards: Number(rewardRow?.total_rewards || 0),
    totalRewarded: Number(rewardRow?.total_rewarded || 0),
    balance: Number(wallet?.balance || 0),
    createdAt: profile?.created_at || null,
  };
}

/**
 * Full admin analytics summary for a single user (orders, spend, profit, deposits, rewards, breakdown, last order)
 */
export async function getAdminUserFullStats(userId) {
  const uid = Number(userId);
  const [orderRow, typeRows, lastOrder, depositRow, pendingDepositRow, rewardRow] = await Promise.all([
    get(
      `SELECT
        COUNT(*) AS total_orders,
        COALESCE(SUM(CAST(price AS REAL)), 0) AS total_spent,
        COALESCE(SUM(CAST(profit AS REAL)), 0) AS total_profit,
        MAX(created_at) AS last_order_at
       FROM orders
       WHERE user_id = ?`,
      [uid]
    ),
    all(
      `SELECT
        COALESCE(NULLIF(delivery_type, ''), 'telegram_account') AS dtype,
        COUNT(*) AS cnt
       FROM orders
       WHERE user_id = ?
       GROUP BY dtype`,
      [uid]
    ),
    get(
      `SELECT id, country_code, country_name, product_name, delivery_type, price, status, created_at
       FROM orders
       WHERE user_id = ?
       ORDER BY id DESC LIMIT 1`,
      [uid]
    ),
    get(
      `SELECT
        COUNT(*) AS approved_count,
        COALESCE(SUM(amount), 0) AS approved_amount
       FROM payment_requests
       WHERE user_id = ? AND status = 'approved'`,
      [uid]
    ),
    get(
      `SELECT
        COUNT(*) AS pending_count,
        COALESCE(SUM(amount), 0) AS pending_amount
       FROM payment_requests
       WHERE user_id = ? AND status = 'pending'`,
      [uid]
    ),
    get(
      `SELECT
        COUNT(*) AS reward_count,
        COALESCE(SUM(reward_amount), 0) AS reward_amount
       FROM deposit_rewards
       WHERE user_id = ?`,
      [uid]
    ).catch(() => null),
  ]);

  const breakdown = { tg: 0, ai: 0, smm: 0 };
  for (const r of typeRows || []) {
    if (r.dtype === 'digital_product') breakdown.ai += Number(r.cnt || 0);
    else if (r.dtype === 'smm_order') breakdown.smm += Number(r.cnt || 0);
    else breakdown.tg += Number(r.cnt || 0);
  }

  return {
    totalOrders: Number(orderRow?.total_orders || 0),
    totalSpent: Number(orderRow?.total_spent || 0),
    totalProfit: Number(orderRow?.total_profit || 0),
    lastOrderAt: orderRow?.last_order_at || null,
    lastOrder: lastOrder || null,
    breakdown,
    totalDeposits: Number(depositRow?.approved_count || 0),
    totalDeposited: Number(depositRow?.approved_amount || 0),
    pendingDeposits: Number(pendingDepositRow?.pending_count || 0),
    pendingAmount: Number(pendingDepositRow?.pending_amount || 0),
    totalRewards: Number(rewardRow?.reward_count || 0),
    totalRewarded: Number(rewardRow?.reward_amount || 0),
  };
}

export async function getOrderSummary() {
  const totalOrders = await get('SELECT COUNT(*) AS total FROM orders');
  const totalRevenue = await get('SELECT COALESCE(SUM(CAST(price AS REAL)), 0) AS total FROM orders WHERE price != ""');
  const totalCost = await get('SELECT COALESCE(SUM(CAST(supplier_cost AS REAL)), 0) AS total FROM orders');
  const totalProfit = await get('SELECT COALESCE(SUM(CAST(profit AS REAL)), 0) AS total FROM orders');
  const recentOrders = await all(
    'SELECT * FROM orders ORDER BY created_at DESC LIMIT 10',
  );
  const totalUsers = await get('SELECT COUNT(*) AS total FROM user_profiles');

  const rev = Number(totalRevenue?.total || 0);
  const prof = Number(totalProfit?.total || 0);
  const cost = Number(totalCost?.total || 0);

  return {
    totalOrders: Number(totalOrders?.total || 0),
    totalRevenue: rev,
    totalCost: cost,
    totalProfit: prof > 0 ? prof : (rev - cost),
    totalUsers: Number(totalUsers?.total || 0),
    recentOrders,
  };
}

export async function getFinancialSummary() {
  const summary = await getOrderSummary();

  // Today's metrics
  const todayStats = await get(`
    SELECT 
      COUNT(*) AS orders,
      COALESCE(SUM(CAST(price AS REAL)), 0) AS revenue,
      COALESCE(SUM(CAST(supplier_cost AS REAL)), 0) AS cost,
      COALESCE(SUM(CAST(profit AS REAL)), 0) AS profit
    FROM orders
    WHERE date(created_at) = date('now')
  `);

  // This Month's metrics
  const monthStats = await get(`
    SELECT 
      COUNT(*) AS orders,
      COALESCE(SUM(CAST(price AS REAL)), 0) AS revenue,
      COALESCE(SUM(CAST(supplier_cost AS REAL)), 0) AS cost,
      COALESCE(SUM(CAST(profit AS REAL)), 0) AS profit
    FROM orders
    WHERE strftime('%Y-%m', created_at) = strftime('%Y-%m', 'now')
  `);

  // Top profitable countries
  const topCountries = await all(`
    SELECT 
      country_code,
      country_name,
      COUNT(*) as order_count,
      COALESCE(SUM(CAST(price AS REAL)), 0) as total_revenue,
      COALESCE(SUM(CAST(profit AS REAL)), 0) as total_profit
    FROM orders
    GROUP BY country_code
    ORDER BY total_profit DESC
    LIMIT 5
  `);

  const todayRev = Number(todayStats?.revenue || 0);
  const todayProf = Number(todayStats?.profit || 0);
  const todayCost = Number(todayStats?.cost || 0);

  const monthRev = Number(monthStats?.revenue || 0);
  const monthProf = Number(monthStats?.profit || 0);
  const monthCost = Number(monthStats?.cost || 0);

  return {
    ...summary,
    todayOrders: Number(todayStats?.orders || 0),
    todayRevenue: todayRev,
    todayCost: todayCost,
    todayProfit: todayProf > 0 ? todayProf : (todayRev - todayCost),
    monthOrders: Number(monthStats?.orders || 0),
    monthRevenue: monthRev,
    monthCost: monthCost,
    monthProfit: monthProf > 0 ? monthProf : (monthRev - monthCost),
    topCountries: topCountries || [],
  };
}

export async function logGroupMessage(entry) {
  const result = await run(
    `
      INSERT INTO group_message_logs (chat_id, message_id, text, trx_id, amount)
      VALUES (?, ?, ?, ?, ?)
    `,
    [
      entry.chatId ?? 0,
      entry.messageId ?? 0,
      entry.text || '',
      entry.trxId || '',
      Number(entry.amount || 0),
    ],
  );

  return get('SELECT * FROM group_message_logs WHERE id = ?', [result.lastID]);
}

export async function createPaymentRequest(request) {
  const result = await run(
    `
      INSERT INTO payment_requests (user_id, username, method, amount, tx_id, proof_file_id, status)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `,
    [
      request.userId,
      request.username || '',
      request.method || 'ABA',
      Number(request.amount || 0),
      request.txId || '',
      request.proofFileId || '',
      request.status || 'pending',
    ],
  );

  return get('SELECT * FROM payment_requests WHERE id = ?', [result.lastID]);
}

export async function getPaymentRequestById(id) {
  return get('SELECT * FROM payment_requests WHERE id = ?', [id]);
}

export async function findPaymentRequestByTxId(txId) {
  const value = String(txId || '').trim();
  if (!value) {
    return null;
  }

  return get(
    `SELECT * FROM payment_requests WHERE LOWER(TRIM(tx_id)) = LOWER(TRIM(?)) ORDER BY created_at DESC LIMIT 1`,
    [value],
  );
}

export async function listPendingPaymentRequests() {
  return all('SELECT * FROM payment_requests WHERE status = ? ORDER BY created_at DESC', ['pending']);
}

export async function countPendingPaymentRequests() {
  const row = await get('SELECT COUNT(*) AS count FROM payment_requests WHERE status = "pending"');
  return Number(row?.count || 0);
}

export async function findUserByQuery(query) {
  const clean = String(query || '').replace(/^@/, '').trim();
  if (!clean) return null;

  if (/^\d+$/.test(clean)) {
    const byId = await getUserProfile(Number(clean));
    if (byId) return byId;
  }

  return get('SELECT * FROM user_profiles WHERE LOWER(username) = LOWER(?) LIMIT 1', [clean]);
}

export async function updatePaymentRequestStatus(id, status) {
  await run(
    'UPDATE payment_requests SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
    [status, id],
  );
  return getPaymentRequestById(id);
}

export async function claimPendingPaymentRequest(id, nextStatus) {
  const result = await run(
    `UPDATE payment_requests
     SET status = ?, updated_at = CURRENT_TIMESTAMP
     WHERE id = ? AND status = 'pending'`,
    [nextStatus, Number(id)],
  );
  const request = await getPaymentRequestById(Number(id));
  return {
    claimed: result.changes > 0,
    request,
  };
}

export async function getPaymentRequestHistory(userId) {
  return all('SELECT * FROM payment_requests WHERE user_id = ? ORDER BY created_at DESC LIMIT 20', [userId]);
}

export async function exportOrdersCsv() {
  const orders = await all('SELECT * FROM orders ORDER BY created_at DESC');
  const rows = [
    ['id', 'user_id', 'username', 'first_name', 'last_name', 'country_code', 'country_name', 'phone_number', 'charged_price', 'supplier_cost', 'net_profit', 'new_balance', 'status', 'created_at'],
    ...orders.map((order) => [
      order.id,
      order.user_id,
      order.username,
      order.first_name,
      order.last_name,
      order.country_code,
      order.country_name,
      order.phone_number,
      order.price,
      order.supplier_cost || '0',
      order.profit || '0',
      order.new_balance,
      order.status,
      order.created_at,
    ]),
  ];

  const csvContent = rows
    .map((row) => row.map((cell) => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(','))
    .join('\n');

  const exportPath = path.join(dbDir, 'orders_export.csv');
  fs.writeFileSync(exportPath, csvContent, 'utf8');
  return exportPath;
}

/**
 * Bank Transactions (ABA PayWay group notifications)
 */
export async function recordBankTransaction(entry) {
  const cleanTrx = String(entry.trxId || '').trim();
  const cleanApv = String(entry.apv || '').trim();

  await run(
    `
      INSERT INTO bank_transactions (
        chat_id, message_id, amount, trx_id, apv, payer_name, status, raw_text
      ) VALUES (?, ?, ?, ?, ?, ?, 'unclaimed', ?)
      ON CONFLICT(trx_id) DO UPDATE SET
        amount = excluded.amount,
        apv = excluded.apv,
        payer_name = excluded.payer_name
    `,
    [
      entry.chatId || 0,
      entry.messageId || 0,
      Number(entry.amount || 0),
      cleanTrx,
      cleanApv,
      entry.payerName || '',
      entry.rawText || '',
    ]
  );
  return get('SELECT * FROM bank_transactions WHERE trx_id = ? OR (apv != "" AND apv = ?)', [cleanTrx, cleanApv]);
}

export async function findBankTransaction(query) {
  const clean = String(query || '').trim();
  if (!clean) return null;
  return get(
    `SELECT * FROM bank_transactions 
     WHERE trx_id = ? OR apv = ? OR LOWER(trx_id) = LOWER(?) OR LOWER(apv) = LOWER(?)
     LIMIT 1`,
    [clean, clean, clean, clean]
  );
}

export async function claimBankTransaction(trxId, userId) {
  const clean = String(trxId || '').trim();
  const update = await run(
    `UPDATE bank_transactions 
     SET status = 'claimed', claimed_by_user_id = ?, claimed_at = CURRENT_TIMESTAMP
     WHERE (trx_id = ? OR apv = ?) AND status = 'unclaimed'`,
    [Number(userId), clean, clean]
  );
  return update.changes > 0;
}

export async function listUnclaimedBankTransactions() {
  return all('SELECT * FROM bank_transactions WHERE status = "unclaimed" ORDER BY created_at DESC LIMIT 50');
}
