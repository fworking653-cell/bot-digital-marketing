import { config } from '../config/config.js';
import { getAitoolifyBalance } from '../services/aitoolify.js';
import { getSupplierBalance } from '../services/tglion.js';

export const LOW_BALANCE_THRESHOLD_USD = 2.0;
const ALERT_COOLDOWN_MS = 6 * 60 * 60 * 1000; // 6 hours per provider

const lastAlertTimestamps = new Map();

/**
 * Checks supplier balances (VersenAuto & TG-Lion) and notifies Admin if either < $2.00.
 * Accepts optional dependency overrides for isolated unit testing.
 */
export async function checkSupplierBalancesAndAlert(telegram, opts = {}) {
  if (!telegram) return { checked: false, alerts: [] };

  const threshold = Number(opts.threshold ?? LOW_BALANCE_THRESHOLD_USD);
  const cooldownMs = Number(opts.cooldownMs ?? ALERT_COOLDOWN_MS);
  const fetchAito = opts.fetchAito || getAitoolifyBalance;
  const fetchTgLion = opts.fetchTgLion || getSupplierBalance;
  const now = Number(opts.now ?? Date.now());
  const alerts = [];

  try {
    const [aitoRes, tgRes] = await Promise.all([
      fetchAito().catch(() => null),
      fetchTgLion().catch(() => null),
    ]);

    // 1. Check VersenAuto (AI Accounts & SMM)
    if (aitoRes && aitoRes.success) {
      const bal = Number(aitoRes.balance);
      if (Number.isFinite(bal) && bal < threshold) {
        const lastSent = lastAlertTimestamps.get('versenauto') || 0;
        if (opts.force || (now - lastSent >= cooldownMs)) {
          lastAlertTimestamps.set('versenauto', now);
          alerts.push({ provider: 'VersenAuto', balance: bal, currency: 'USDT' });
        }
      }
    }

    // 2. Check TG-Lion (Telegram Accounts)
    if (tgRes && tgRes.status === 'ok' && tgRes.balance != null) {
      const parsedBal = parseFloat(String(tgRes.balance).replace(/[^0-9.]/g, ''));
      if (Number.isFinite(parsedBal) && parsedBal < threshold) {
        const lastSent = lastAlertTimestamps.get('tglion') || 0;
        if (opts.force || (now - lastSent >= cooldownMs)) {
          lastAlertTimestamps.set('tglion', now);
          alerts.push({ provider: 'TG-Lion', balance: parsedBal, currency: 'USD' });
        }
      }
    }

    if (alerts.length > 0 && config.adminChatId) {
      const lines = alerts.map((a) =>
        `• <b>${a.provider}:</b> <code>$${a.balance.toFixed(2)} ${a.currency}</code>`
      ).join('\n');

      const msg = [
        `🔔 <b>LOW SUPPLIER BALANCE ALERT!</b>`,
        `━━━━━━━━━━━━━━━━━━━━`,
        `⚠️ The following supplier wallet(s) dropped below <b>$${threshold.toFixed(2)}</b>:`,
        lines,
        ``,
        `📌 <i>Please top up soon so customer orders never fail.</i>`,
        `🇰🇭 <i>សមតុល្យគណនីផ្គត់ផ្គង់ទាបជាង $${threshold.toFixed(2)} — សូមបញ្ចូលលុយបន្ថែមដើម្បីកុំឱ្យភ្ញៀវទិញមិនបាន!</i>`,
      ].join('\n');

      await telegram.sendMessage(config.adminChatId, msg, { parse_mode: 'HTML' }).catch((err) => {
        console.error('Failed to send low-balance alert to admin:', err?.message || err);
      });
    }
  } catch (err) {
    console.error('Supplier balance monitor error:', err?.message || err);
  }

  return { checked: true, alerts };
}

/**
 * Starts periodic background supplier balance check (every 30 minutes).
 */
export function startSupplierBalanceMonitor(telegram) {
  const INTERVAL_MS = 30 * 60 * 1000;
  // Delay initial check by 15s after startup so bot launch settles first
  const initTimer = setTimeout(() => {
    checkSupplierBalancesAndAlert(telegram).catch(() => {});
  }, 15000);
  if (typeof initTimer.unref === 'function') initTimer.unref();

  const interval = setInterval(() => {
    checkSupplierBalancesAndAlert(telegram).catch(() => {});
  }, INTERVAL_MS);
  if (typeof interval.unref === 'function') interval.unref();

  return interval;
}
