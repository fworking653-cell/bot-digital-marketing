import { config } from '../config/config.js';

/**
 * Send sales, orders, and OTP delivery logs to the dedicated Order Channel
 * (e.g. -1003810203175 "Order from customer")
 * This keeps the owner's personal chat completely free from spam while logging all customer orders in the channel.
 */
export async function sendOrderNotification(telegram, text) {
  const channelId = config.orderChannelId || config.adminChatId;
  if (!channelId) return;

  try {
    await telegram.sendMessage(channelId, text, { parse_mode: 'HTML' });
  } catch (err) {
    console.error(`Failed to send order notification to channel (${channelId}):`, err.message);
    // Safe fallback: if channel delivery fails, deliver to owner's private chat
    if (config.adminChatId && String(config.adminChatId) !== String(channelId)) {
      await telegram.sendMessage(config.adminChatId, text, { parse_mode: 'HTML' }).catch(() => {});
    }
  }
}
