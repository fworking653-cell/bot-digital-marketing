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
import { formatCurrency, escapeHtml } from '../utils/formatters.js';
import { t, getLanguageKeyboard, getFirstTimeLanguageKeyboard } from '../utils/i18n.js';
import { clearAllUserInteractiveStates } from '../utils/state.js';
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
  if (ctx.from?.id) clearAllUserInteractiveStates(ctx.from.id);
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

  const safeName = escapeHtml(ctx.from.first_name || 'Customer');
  const userGreeting = ctx.from.username
    ? `<b>${safeName}</b> (@${escapeHtml(ctx.from.username)})`
    : `<b>${safeName}</b>`;

  const welcomeText = [
    `⚡ <b>${t(lang, 'welcome_header')} ${config.brand.name.toUpperCase()}</b>`,
    `<i>${t(lang, 'welcome_tagline')}</i>`,
    ``,
    `<blockquote>👋 ${t(lang, 'welcome_hello')}, ${userGreeting}`,
    `🆔 <b>${t(lang, 'account_id')}:</b> <code>${ctx.from.id}</code>`,
    `👛 <b>${t(lang, 'welcome_balance')}:</b> <code>${formatCurrency(wallet?.balance || 0)}</code>`,
    `⚡ <b>${t(lang, 'welcome_stock_status')}:</b> 🟢 <b>${t(lang, 'status_active_delivery')}</b></blockquote>`,
    ``,
    `<blockquote>🛒 <b>${t(lang, 'services_title')}</b>`,
    `${t(lang, 'feature_1')}`,
    `${t(lang, 'feature_2')}`,
    `${t(lang, 'feature_3')}</blockquote>`,
    ``,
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
  clearAllUserInteractiveStates(userId);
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
  clearAllUserInteractiveStates(ctx.from.id);
  return showWelcomeScreen(ctx);
}

/**
 * Handle "How It Works" Interactive Guide (Localized EN / KM / ZH)
 */
export async function showHowItWorks(ctx, step = null) {
  if (ctx.from?.id) clearAllUserInteractiveStates(ctx.from.id);
  const lang = ctx.from?.id ? await getUserLanguage(ctx.from.id) : 'en';
  let title = '';
  let body = '';

  if (lang === 'km') {
    title = '📖 <b>របៀបទិញ និងប្រើប្រាស់សេវាកម្ម (៤ ជំហានងាយៗ)</b>';
    if (!step) {
      body = [
        `<b>ជំហានទី ១: បញ្ចូលសមតុល្យកាបូប 💳</b>`,
        `ដាក់ប្រាក់តាម ABA Bank KHQR ឬ Binance USDT ទៅក្នុងកាបូបរបស់អ្នក។`,
        '',
        `<b>ជំហានទី ២: ជ្រើសរើសផលិតផល 🛍️</b>`,
        `ជ្រើសរើស <b>គណនី Telegram</b>, <b>គណនី AI</b> ឬ <b>សេវា Social Media</b> ដែលអ្នកត្រូវការ។`,
        '',
        `<b>ជំហានទី ៣: បញ្ជាទិញភ្លាមៗ ⚡</b>`,
        `• គណនី Telegram៖ យកលេខដាក់ចូល Telegram App ហើយចុចយកកូដ OTP។`,
        `• គណនី AI៖ ទទួលបាន Login / Password ភ្លាមៗ។`,
        `• Social Media៖ ផ្ញើ Link ផេក/ប៉ុស្តិ៍ រួចវាយចំនួនដែលចង់បាន។`,
        '',
        `💡 <i>ចុចប៊ូតុងខាងក្រោមសម្រាប់ព័ត៌មានលម្អិត៖</i>`,
      ].join('\n');
    } else if (step === '1') {
      title = '1️⃣ <b>ជំហានទី ១: បញ្ចូលសមតុល្យកាបូប</b>';
      body = [
        `1. ចុច <b>💸 បញ្ចូលសមតុល្យ</b> នៅលើម៉ឺនុយ។`,
        `2. ជ្រើសរើសចំនួនទឹកប្រាក់ ឬវាយចំនួនផ្ទាល់ (ឧ. $2.50)។`,
        `3. ស្កេន ABA KHQR ឬផ្ទេរតាម Binance Pay។`,
        `4. ចុច <b>«✅ ខ្ញុំបានបង់រួចរាល់»</b> រួចផ្ញើរូបភាពវិក្កយបត្រ ឬលេខប្រតិបត្តិការ។`,
      ].join('\n');
    } else if (step === '2') {
      title = '2️⃣ <b>ជំហានទី ២: ជ្រើសរើសប្រទេស ឬសេវាកម្ម</b>';
      body = [
        `1. ចុច <b>📱 គណនី Telegram</b> ឬ <b>🤖 ប្រព័ន្ធ AI & Software</b>។`,
        `2. ពិនិត្យតម្លៃ និងព័ត៌មានលម្អិតនៃទំនិញ។`,
        `3. ចុច <b>«✅ បញ្ជាក់ការទិញ»</b> ដើម្បីទូទាត់ប្រាក់ចេញពីកាបូប។`,
      ].join('\n');
    } else if (step === '3') {
      title = '3️⃣ <b>ជំហានទី ៣: បញ្ចូលលេខទូរស័ព្ទក្នុង Telegram App</b>';
      body = [
        `1. ចម្លងលេខទូរស័ព្ទដែល Bot បានផ្ញើឱ្យ (ចុចលើលេខដើម្បី Copy)។`,
        `2. បើកកម្មវិធី Telegram លើទូរស័ព្ទ ឬកុំព្យូទ័រ រួចវាយលេខនោះចូល។`,
        `3. Telegram នឹងផ្ញើកូដ OTP មកកាន់ប្រព័ន្ធ។`,
      ].join('\n');
    } else if (step === '4') {
      title = '4️⃣ <b>ជំហានទី ៤: យកកូដ OTP Login (កំណត់ត្រឹម ១ នាទី)</b>';
      body = [
        `1. ត្រឡប់មក Bot វិញភ្លាមៗ រួចចុច <b>🔑 យកកូដ Login</b>។`,
        `2. កូដ OTP មានសុពលភាព <b>៦០ វិនាទី</b> ប៉ុណ្ណោះ។`,
        `3. វាយកូដចូល Telegram រួចរាល់! គណនីនោះជារបស់អ្នកជាអចិន្ត្រៃយ៍។`,
      ].join('\n');
    }
  } else if (lang === 'zh') {
    title = '📖 <b>购买与使用指南（4个简单步骤）</b>';
    if (!step) {
      body = [
        `<b>步骤 1: 充值钱包余额 💳</b>`,
        `通过 ABA Bank KHQR 或 Binance USDT 为您的钱包充值。`,
        '',
        `<b>步骤 2: 选择需要的商品或服务 🛍️</b>`,
        `选购 <b>Telegram 账号</b>、<b>AI 工具账号</b> 或 <b>社交媒体推广服务</b>。`,
        '',
        `<b>步骤 3: 自动极速发货 ⚡</b>`,
        `• Telegram 账号：复制号码登录并点击获取验证码。`,
        `• AI 工具：付款后立即自动发送账号密码/兑换链接。`,
        `• 社交媒体推广：发送链接并输入数量即可自动运行。`,
        '',
        `💡 <i>点击下方按钮查看分步详细教程：</i>`,
      ].join('\n');
    } else if (step === '1') {
      title = '1️⃣ <b>步骤 1: 为钱包充值</b>';
      body = [
        `1. 点击菜单中的 <b>💸 充值余额</b>。`,
        `2. 选择预设金额或输入自定义金额。`,
        `3. 扫描 ABA KHQR 二维码或向 Binance Pay 转账。`,
        `4. 点击 <b>「✅ 我已完成支付」</b> 并发送付款截图或交易单号。`,
      ].join('\n');
    } else if (step === '2') {
      title = '2️⃣ <b>步骤 2: 选择国家或服务分类</b>';
      body = [
        `1. 进入 <b>📱 Telegram 账号</b> 或 <b>🤖 AI工具与数码商品</b>。`,
        `2. 查看商品价格、质保和详情。`,
        `3. 点击确认下单，系统将从钱包余额中自动扣款。`,
      ].join('\n');
    } else if (step === '3') {
      title = '3️⃣ <b>步骤 3: 在 Telegram 客户端输入号码</b>';
      body = [
        `1. 机器人会发送下单的手机号码，点击即可一键复制。`,
        `2. 打开 Telegram 客户端输入该号码请求登录验证码。`,
      ].join('\n');
    } else if (step === '4') {
      title = '4️⃣ <b>步骤 4: 获取登录验证码（60秒内有效）</b>';
      body = [
        `1. 立即返回机器人点击 <b>🔑 获取登录验证码</b>。`,
        `2. 验证码有效期为 <b>60秒</b>，请尽快在 Telegram 中输入完成登录！`,
      ].join('\n');
    }
  } else {
    title = '📖 <b>How To Use Our Store (4 Simple Steps)</b>';
    if (!step) {
      body = [
        `<b>Step 1: Top Up Balance 💳</b>`,
        `Deposit funds via ABA Bank KHQR or Binance USDT into your wallet.`,
        '',
        `<b>Step 2: Choose Your Product 🛍️</b>`,
        `Select <b>Telegram Accounts</b>, <b>AI Accounts</b>, or <b>Social Media Services</b>.`,
        '',
        `<b>Step 3: Instant Automated Delivery ⚡</b>`,
        `• <b>Telegram Accounts:</b> Enter the delivered phone number & tap Get Login Code.`,
        `• <b>AI Tools:</b> Receive login credentials or redeem links immediately.`,
        `• <b>Social Media:</b> Paste your channel/post link & enter desired quantity.`,
        '',
        `💡 <i>Tap any step button below for details:</i>`,
      ].join('\n');
    } else if (step === '1') {
      title = '1️⃣ <b>Step 1: Top Up Your Wallet</b>';
      body = [
        `1. Tap <b>💸 Top Up Balance</b>.`,
        `2. Choose a preset amount or enter a custom amount.`,
        `3. Scan the ABA KHQR code or transfer via Binance Pay.`,
        `4. Tap <b>"✅ I Have Paid"</b> and send your receipt photo or transaction ID.`,
      ].join('\n');
    } else if (step === '2') {
      title = '2️⃣ <b>Step 2: Select a Country or Service</b>';
      body = [
        `1. Open <b>📱 Telegram Accounts</b> or <b>🤖 AI Tools & Software</b>.`,
        `2. Check prices, details, and tap Confirm to purchase.`,
        `3. The amount is deducted directly from your wallet balance.`,
      ].join('\n');
    } else if (step === '3') {
      title = '3️⃣ <b>Step 3: Enter Phone Number in Telegram App</b>';
      body = [
        `1. Tap the delivered phone number to copy it in 1 tap.`,
        `2. Open your Telegram app and enter the number to log in.`,
        `3. Telegram will send the login OTP code.`,
      ].join('\n');
    } else if (step === '4') {
      title = '4️⃣ <b>Step 4: Retrieve Login Code (1-Minute Limit)</b>';
      body = [
        `1. Return to this bot immediately and tap <b>🔑 Get Login Code</b>.`,
        `2. The login code expires in <b>1 minute (60 seconds)</b>.`,
        `3. Enter the code in Telegram—your account stays permanently on your device!`,
      ].join('\n');
    }
  }

  const message = `${title}\n\n${body}`;

  if (ctx.callbackQuery) {
    try {
      await ctx.editMessageText(message, {
        parse_mode: 'HTML',
        ...getHowItWorksKeyboard(lang),
      });
      await ctx.answerCbQuery();
      return;
    } catch {}
  }

  await ctx.reply(message, {
    parse_mode: 'HTML',
    ...getHowItWorksKeyboard(lang),
  });
}

/**
 * Handle Support & FAQ display (Localized EN / KM / ZH)
 */
export async function showSupport(ctx) {
  if (ctx.from?.id) clearAllUserInteractiveStates(ctx.from.id);
  const lang = ctx.from?.id ? await getUserLanguage(ctx.from.id) : 'en';
  const contact = config.brand.supportContact || '@a_tao_16';

  const text = lang === 'km'
    ? [
        `🛠 <b>ផ្នែកជំនួយអតិថិជន & សំណួរដែលសួរញឹកញាប់ (FAQ)</b>`,
        `━━━━━━━━━━━━━━━━━━━━`,
        `ត្រូវការជំនួយអំពីការទិញគណនី ការបញ្ចូលលុយ ឬសេវា Social Media មែនទេ? ក្រុមការងារយើងរង់ចាំជួយបង ២៤/៧។`,
        '',
        `📞 <b>ទំនាក់ទំនង Admin ផ្ទាល់៖</b> ${contact}`,
        `🏪 <b>ហាង៖</b> ${config.brand.name}`,
        '',
        `💡 <i>ចុចលើសំណួរខាងក្រោមដើម្បីមើលចម្លើយរហ័ស៖</i>`,
      ].join('\n')
    : (lang === 'zh'
      ? [
          `🛠 <b>客户支持与常见问题解答 (FAQ)</b>`,
          `━━━━━━━━━━━━━━━━━━━━`,
          `如您在购买账号、钱包充值或下单社交媒体服务时遇到任何问题，我们的客服团队 24/7 全天候为您服务。`,
          '',
          `📞 <b>官方客服联系：</b> ${contact}`,
          `🏪 <b>店铺名称：</b> ${config.brand.name}`,
          '',
          `💡 <i>点击下方常见问题按钮即可查看快速解答：</i>`,
        ].join('\n')
      : [
          `🛠 <b>Customer Support & FAQ</b>`,
          `━━━━━━━━━━━━━━━━━━━━`,
          `${config.brand.supportMessageText}`,
          '',
          `📞 <b>Official Support Contact:</b> ${contact}`,
          `🏪 <b>Brand:</b> ${config.brand.name}`,
          '',
          `💡 <i>Click any frequently asked question below for quick answers:</i>`,
        ].join('\n'));

  if (ctx.callbackQuery) {
    try {
      await ctx.editMessageText(text, {
        parse_mode: 'HTML',
        ...getSupportKeyboard(lang),
      });
      await ctx.answerCbQuery();
      return;
    } catch {}
  }

  await ctx.reply(text, {
    parse_mode: 'HTML',
    ...getSupportKeyboard(lang),
  });
}

/**
 * Handle FAQ Responses (Localized EN / KM / ZH)
 */
export async function handleFaq(ctx, type) {
  const lang = ctx.from?.id ? await getUserLanguage(ctx.from.id) : 'en';
  let answer = '';

  if (lang === 'km') {
    if (type === 'duration') {
      answer = '⏱️ កូដ OTP Telegram មានសុពលភាព ១ នាទី (៦០ វិនាទី)។ សូមបញ្ចូលលេខទូរស័ព្ទក្នុង Telegram ភ្លាមៗ រួចចុច "យកកូដ Login"! ពេល Login រួច គណនីនឹងនៅលើទូរស័ព្ទអ្នកជារៀងរហូត។';
    } else if (type === 'nosms') {
      answer = '❓ ប្រសិនបើកូដ OTP មិនទាន់មក៖ សូមពិនិត្យលេខទូរស័ព្ទឡើងវិញ រួចរង់ចាំ ៣០ វិនាទី ហើយចុច "ពិនិត្យឡើងវិញ" ឬទាក់ទង Admin។';
    } else {
      answer = '💳 របៀបបញ្ចូលលុយ៖ ចុច "បញ្ចូលសមតុល្យ" រើសចំនួនលុយ ស្កេន ABA QR រួចចុច "ខ្ញុំបានបង់រួចរាល់" និងផ្ញើរូបភាពវិក្កយបត្រ!';
    }
  } else if (lang === 'zh') {
    if (type === 'duration') {
      answer = '⏱️ Telegram 验证码有效期为 1 分钟 (60秒)。请立即在 Telegram 客户端输入号码并点击“获取登录验证码”，登录成功后账号即永久属于您。';
    } else if (type === 'nosms') {
      answer = '❓ 如果验证码未到达：请确保在官方 Telegram 中输入了准确号码，等待 30 秒后点击刷新重试或联系客服。';
    } else {
      answer = '💳 如何充值：点击“充值余额”，选择金额并通过 ABA QR 或 Binance USDT 转账后发送回执截图即可快速到账！';
    }
  } else {
    if (type === 'duration') {
      answer = '⏱️ Telegram OTP codes expire in 1 minute (60s). Enter the phone number in Telegram immediately, then tap "Get Login Code"! Once logged in, the account stays permanently yours.';
    } else if (type === 'nosms') {
      answer = '❓ What if login code doesn\'t arrive? Ensure you entered the exact number in official Telegram, wait 30s and tap Refresh, or contact support.';
    } else {
      answer = '💳 How to top up: Tap "Top Up Balance", choose an amount, pay via ABA Bank QR or Binance USDT, and send your receipt photo!';
    }
  }

  if (ctx.callbackQuery) {
    await ctx.answerCbQuery(answer, { show_alert: true });
    return;
  }

  await ctx.reply(answer, {
    parse_mode: 'HTML',
    ...getSupportKeyboard(lang),
  });
}
