import { config } from '../config/config.js';
import { getUserBanStatus, upsertUserProfile, getOrCreateWallet } from '../db/index.js';

/**
 * Check if the user is an authorized admin
 */
export function isAdminUser(ctx) {
  if (!ctx || !ctx.from) return false;
  const userId = Number(ctx.from.id);
  if (config.adminChatIds && config.adminChatIds.includes(userId)) {
    return true;
  }
  if (config.adminChatId && userId === Number(config.adminChatId)) {
    return true;
  }
  return false;
}

/**
 * Telegraf middleware to track user profiles and block banned users
 */
export async function authMiddleware(ctx, next) {
  if (!ctx.from) {
    return next();
  }

  // Check ban status
  const banStatus = await getUserBanStatus(ctx.from.id);
  if (banStatus.is_banned) {
    if (ctx.callbackQuery) {
      await ctx.answerCbQuery('Your account has been suspended. Please contact support.', { show_alert: true });
    } else if (ctx.message) {
      await ctx.reply('🚫 Your account has been suspended. Please contact support.');
    }
    return;
  }

  // Auto-register / update profile & ensure wallet
  try {
    const rawLang = (ctx.from.language_code || '').toLowerCase();
    let detectedLang = 'en';
    if (rawLang.startsWith('km')) {
      detectedLang = 'km';
    } else if (rawLang.startsWith('zh')) {
      detectedLang = 'zh';
    }

    await upsertUserProfile({
      telegramId: ctx.from.id,
      username: ctx.from.username || '',
      firstName: ctx.from.first_name || '',
      lastName: ctx.from.last_name || '',
      language: detectedLang,
    });
    await getOrCreateWallet(ctx.from.id);
  } catch (err) {
    console.error('Error in auth middleware user sync:', err.message);
  }

  return next();
}
