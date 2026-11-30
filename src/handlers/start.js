/**
 * ------------------------------------------------------------------
 * 🏪 ONBOARDING, MENU & SUPPORT HANDLER (src/handlers/start.js)
 * ------------------------------------------------------------------
 * Purpose:
 *  - Handles /start command and welcomes new/returning customers.
 *  - Displays 4-step "How It Works" tutorial for Telegram login.
 *  - Displays FAQ and Support contact information.
 *
 * 👉 Edit this file to customize:
 *  - Welcome message, FAQ questions & answers, tutorial steps.
 * ------------------------------------------------------------------
 */

import { config } from '../config/config.js';
import { getWallet, getUserLanguage, setUserLanguage, hasUserChosenLanguage } from '../db/index.js';
import { isAdminUser } from '../middleware/auth.js';
import { formatCurrency } from '../utils/formatters.js';
import { t, getLanguageKeyboard, getFirstTimeLanguageKeyboard } from '../utils/i18n.js';
import { clearUserDepositState } from '../utils/state.js';
import {
  getMainInlineKeyboard,
  getPersistentReplyKeyboard,
  getHowItWorksKeyboard,
  getSupportKeyboard,
  getBackToMenuKeyboard,
} from '../keyboards/userKeyboards.js';

/**
 * Handle First-Time User Language Selection Screen
 */
export async function showFirstTimeLanguageSelection(ctx) {
  const text = [
    `🌐 <b>WELCOME / សូមស្វាគមន៍ / 欢迎光临</b>`,
    `━━━━━━━━━━━━━━━━━━━━`,
    `Welcome to <b>${config.brand.name.toUpperCase()}</b>!`,
    `Please select your preferred language to get started:`,
    ``,
    `សូមស្វាគមន៍មកកាន់ <b>${config.brand.name.toUpperCase()}</b>!`,
    `សូមជ្រើសរើសភាសារបស់អ្នកដើម្បីចាប់ផ្តើម៖`,
    ``,
    `欢迎来到 <b>${config.brand.name.toUpperCase()}</b>！`,
    `请在下方选择您的首选语言以开始使用：`,
    `━━━━━━━━━━━━━━━━━━━━`,
    `👇 <i>Please choose below / សូមជ្រើសរើសខាងក្រោម / 请在下方选择:</i>`,
  ].join('\n');

  const keyboard = getFirstTimeLanguageKeyboard();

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
 * Handle Language Selection Screen (for returning users changing language)
 */
export async function showLanguageSelection(ctx) {
  const currentLang = await getUserLanguage(ctx.from.id);
  const text = [
    `🌐 <b>CHOOSE YOUR LANGUAGE / សូមជ្រើសរើសភាសា / 请选择语言</b>`,
    `━━━━━━━━━━━━━━━━━━━━`,
    `Please select your preferred language below:`,
    `សូមជ្រើសរើសភាសាដែលអ្នកចង់ប្រើប្រាស់៖`,
    `请在下方选择您的首选语言：`,
  ].join('\n');

  const keyboard = getLanguageKeyboard(currentLang);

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
 * Handle Language Switch
 */
export async function setLanguage(ctx, langCode) {
  const cleanLang = ['km', 'en', 'zh'].includes(langCode) ? langCode : 'en';
  await setUserLanguage(ctx.from.id, cleanLang);

  if (ctx.callbackQuery) {
    await ctx.answerCbQuery(t(cleanLang, 'language_switched'), { show_alert: false });
  }

  // Silently activate persistent keyboard at bottom in user's chosen language (auto-deletes helper message so chat is 100% clean)
  try {
    const isAdmin = isAdminUser(ctx);
    const navMsg = await ctx.reply('⚙️', getPersistentReplyKeyboard(cleanLang, isAdmin));
    if (navMsg && navMsg.message_id) {
      await ctx.telegram.deleteMessage(ctx.chat.id, navMsg.message_id).catch(() => {});
    }
  } catch {}

  return showWelcomeScreen(ctx);
}

/**
 * Standard High-Quality Store Welcome Screen
 */
export async function showWelcomeScreen(ctx) {
  const wallet = await getWallet(ctx.from.id);
  const isAdmin = isAdminUser(ctx);
  const lang = await getUserLanguage(ctx.from.id);

  const userGreeting = ctx.from.username
    ? `<b>${ctx.from.first_name || 'Customer'}</b> (@${ctx.from.username})`
    : `<b>${ctx.from.first_name || 'Customer'}</b>`;

  const welcomeText = [
    `⚡ <b>${t(lang, 'welcome_header')} ${config.brand.name.toUpperCase()}</b> ⚡`,
    `<i>${t(lang, 'welcome_tagline')}</i>`,
    `━━━━━━━━━━━━━━━━━━━━`,
    `👋 ${t(lang, 'welcome_hello')} ${userGreeting}`,
    `🆔 <b>${t(lang, 'account_id')}:</b> <code>${ctx.from.id}</code>`,
    `💰 <b>${t(lang, 'welcome_balance')}:</b> <code>${formatCurrency(wallet?.balance || 0)}</code>`,
    `⚡ <b>${t(lang, 'welcome_stock_status')}:</b> 🟢 <b>${t(lang, 'status_active_delivery')}</b>`,
    `━━━━━━━━━━━━━━━━━━━━`,
    `🛒 <b>${t(lang, 'services_title')}</b>`,
    `${t(lang, 'feature_1')}`,
    `${t(lang, 'feature_2')}`,
    `${t(lang, 'feature_3')}`,
    `━━━━━━━━━━━━━━━━━━━━`,
    `${t(lang, 'choose_option')}`,
  ].join('\n');

  if (ctx.callbackQuery) {
    try {
      await ctx.editMessageText(welcomeText, {
        parse_mode: 'HTML',
        ...getMainInlineKeyboard(isAdmin, lang),
      });
      await ctx.answerCbQuery();
      return;
    } catch {}
  }

  await ctx.reply(welcomeText, {
    parse_mode: 'HTML',
    ...getMainInlineKeyboard(isAdmin, lang),
  });
}

/**
 * Handle /start command
 */
export async function handleStart(ctx) {
  const userId = ctx.from.id;
  clearUserDepositState(userId);
  const hasChosen = await hasUserChosenLanguage(userId);

  // New first-time users must choose language first
  if (!hasChosen) {
    return showFirstTimeLanguageSelection(ctx);
  }

  // Returning users: display the clean welcome card directly without extra bubbles
  return showWelcomeScreen(ctx);
}

/**
 * Handle Main Menu display
 */
export async function showMainMenu(ctx) {
  clearUserDepositState(ctx.from.id);
  return showWelcomeScreen(ctx);
}

/**
 * Handle "How It Works" Interactive Guide
 */
export async function showHowItWorks(ctx, step = null) {
  let title = '📖 <b>How To Get Your Telegram Account (4 Simple Steps)</b>';
  let body = '';

  if (!step) {
    body = [
      `<b>Step 1: Top Up Balance 💳</b>`,
      `Deposit funds via ABA Bank QR or Binance USDT into your wallet.`,
      '',
      `<b>Step 2: Choose Country 🌍</b>`,
      `Select your target country for your Telegram Account (e.g. 🇺🇸 US, 🇰🇭 KH, 🇻🇳 VN).`,
      '',
      `<b>Step 3: Log In on Telegram 📱</b>`,
      `Open your Telegram app, enter the phone number provided by the bot.`,
      '',
      `<b>Step 4: Receive Login Code 🔑</b>`,
      `Tap <b>"Get Login Code"</b> to receive your Telegram login OTP code instantly!`,
      '',
      `💡 <i>Tap any step button below for details or start shopping!</i>`,
    ].join('\n');
  } else if (step === '1') {
    title = '1️⃣ <b>Step 1: Top Up Your Wallet</b>';
    body = [
      `1. Open <b>💳 My Wallet</b> or tap <b>💸 Top Up</b>.`,
      `2. Choose a preset amount (e.g. $1, $5, $10, $20).`,
      `3. Scan the ABA QR code or copy the Binance USDT address.`,
      `4. Tap <b>"I Have Paid"</b> and submit your transaction ID / receipt.`,
      `5. Your wallet is credited instantly or upon quick admin confirmation.`,
    ].join('\n');
  } else if (step === '2') {
    title = '2️⃣ <b>Step 2: Select a Country for Your Telegram Account</b>';
    body = [
      `1. Open <b>📱 Buy Telegram Account</b> in the menu.`,
      `2. Choose your desired country (e.g. US 🇺🇸, Cambodia 🇰🇭, Vietnam 🇻🇳).`,
      `3. Check the price and click <b>"Confirm & Get Account"</b>.`,
      `4. The cost is deducted directly from your wallet balance.`,
    ].join('\n');
  } else if (step === '3') {
    title = '3️⃣ <b>Step 3: Enter Phone Number in Telegram App</b>';
    body = [
      `1. The bot will deliver your Telegram Account phone number in monospaced format.`,
      `2. Tap on the number to <b>copy it in 1 tap</b>.`,
      `3. Open your Telegram app on mobile or desktop and enter the number to log in.`,
      `4. Telegram will send the login OTP code.`,
    ].join('\n');
  } else if (step === '4') {
    title = '4️⃣ <b>Step 4: Retrieve Telegram Login Code (1-Minute Limit)</b>';
    body = [
      `1. Once Telegram sends the code, return to this bot immediately.`,
      `2. Tap <b>🔑 Get Login Code</b>.`,
      `3. The login code expires in <b>1 minute (60 seconds)</b>, so retrieve it quickly!`,
      `4. Enter the code in your Telegram app to complete login. Your account is permanently active on your device!`,
    ].join('\n');
  }

  const message = `${title}\n\n${body}`;

  if (ctx.callbackQuery) {
    try {
      await ctx.editMessageText(message, {
        parse_mode: 'HTML',
        ...getHowItWorksKeyboard(),
      });
      await ctx.answerCbQuery();
      return;
    } catch {
      // Fallback
    }
  }

  await ctx.reply(message, {
    parse_mode: 'HTML',
    ...getHowItWorksKeyboard(),
  });
}

/**
 * Handle Support & FAQ display
 */
export async function showSupport(ctx) {
  const text = [
    `🛠 <b>Customer Support & FAQ</b>`,
    '',
    `${config.brand.supportMessageText}`,
    '',
    `📞 <b>Official Support Contact:</b> ${config.brand.supportContact}`,
    `🏪 <b>Brand:</b> ${config.brand.name}`,
    '',
    `💡 <i>Click on any frequently asked question below for quick answers:</i>`,
  ].join('\n');

  if (ctx.callbackQuery) {
    try {
      await ctx.editMessageText(text, {
        parse_mode: 'HTML',
        ...getSupportKeyboard(),
      });
      await ctx.answerCbQuery();
      return;
    } catch {}
  }

  await ctx.reply(text, {
    parse_mode: 'HTML',
    ...getSupportKeyboard(),
  });
}

/**
 * Handle FAQ Responses
 */
export async function handleFaq(ctx, type) {
  let answer = '';
  switch (type) {
    case 'duration':
      answer = '⏱️ Telegram OTP codes expire in 1 minute (60s) from the provider.\n\nEnter the phone number in Telegram immediately, then tap "Get Login Code"! Once logged in, the account is permanently yours.';
      break;
    case 'nosms':
      answer = '❓ What if login code doesn\'t arrive?\n\nMake sure you entered the exact number in official Telegram. If it doesn\'t appear after 30-60s, tap "Refresh / Check Again" or contact our support team.';
      break;
    case 'topup':
      answer = '💳 How to top up your balance:\n\nTap "Top Up Balance", pick an amount, and transfer via ABA Bank QR or Binance USDT. Send the receipt photo in chat for instant credit!';
      break;
  }

  if (ctx.callbackQuery) {
    // Show sleek native Telegram alert popup — 0 spam messages in chat!
    await ctx.answerCbQuery(answer, { show_alert: true });
    return;
  }

  await ctx.reply(answer, {
    parse_mode: 'HTML',
    ...getSupportKeyboard(),
  });
}
