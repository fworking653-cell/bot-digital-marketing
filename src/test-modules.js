import { config, applyPersistedSettings, setProfitMargin, setCustomerPriceLimit, toggleMaintenanceMode } from '../src/config/config.js';
import { initDb, getWallet, getOrCreateWallet, adjustWallet, recordOrder, getOrdersForUser, getFinancialSummary, getUserBanStatus, setUserBanStatus, getSystemSetting } from '../src/db/index.js';
import { authMiddleware } from '../src/middleware/auth.js';
import { getCountryFlag, getCountryShortCode, getCountryFullName, formatCurrency, calculateCustomerPrice, normalizePrice, formatStock } from '../src/utils/formatters.js';
import { getPersistentReplyKeyboard, getMainInlineKeyboard, getCountriesPaginationKeyboard } from '../src/keyboards/userKeyboards.js';
import { getAdminDashboardKeyboard, getProfitReportKeyboard, getAdminProfitKeyboard } from '../src/keyboards/adminKeyboards.js';

async function runTests() {
  console.log('Testing modules...');

  // 1. Test Formatters & Short Codes
  console.log('1. Testing Formatters & Country Short Codes:');
  console.assert(getCountryFlag('US') === '🇺🇸', 'US flag match');
  console.assert(getCountryFlag('KH') === '🇰🇭', 'KH flag match');
  console.assert(getCountryFlag('VN') === '🇻🇳', 'VN flag match');
  console.assert(getCountryFlag('UZ') === '🇺🇿', 'UZ flag match');
  console.assert(getCountryShortCode('us', 'United States') === 'US', 'United States -> US');
  console.assert(getCountryShortCode('uz', 'Uzbekistan') === 'UZ', 'Uzbekistan -> UZ');
  console.assert(getCountryShortCode('kh', 'Cambodia') === 'KH', 'Cambodia -> KH');
  console.assert(getCountryFullName('uz') === 'Uzbekistan', 'Uzbekistan full name match');
  const uzFlag = getCountryFlag('UZ');
  const uzShort = getCountryShortCode('uz');
  const uzFull = getCountryFullName('uz');
  const uzDisplay = `${uzFlag} ${uzShort} (${uzFull} ${uzFlag})`;
  console.assert(uzDisplay === '🇺🇿 UZ (Uzbekistan 🇺🇿)', `UZ display format match: ${uzDisplay}`);
  console.assert(formatCurrency(12.5) === '$12.50', 'Currency format match');
  console.assert(normalizePrice(' $2.50 USD ') === 2.5, 'Normalize price match');
  console.assert(formatStock(55855) === '🟢 Available 55855', `formatStock(55855) match: ${formatStock(55855)}`);
  console.assert(formatStock(200) === '🟢 Available 200', `formatStock(200) match: ${formatStock(200)}`);
  console.assert(formatStock(0) === '🔴 Out of Stock', `formatStock(0) match: ${formatStock(0)}`);
  console.assert(formatStock() === '🟢 Available (Ready to Deliver)', `formatStock() default match`);
  console.log(' -> Formatters & Short Codes OK');

  // 2. Test Config & Pricing
  console.log('2. Testing Config & Pricing:');
  const savedMargin = config.pricing.profitMarginPercent;
  await setProfitMargin(30, false);
  console.assert(config.pricing.profitMarginPercent === 30, 'Profit margin update match');
  const price = calculateCustomerPrice(1.0);
  console.assert(price === 1.3, `Customer price calculated correctly: ${price}`);
  await setProfitMargin(savedMargin, false);
  console.log(' -> Config & Pricing OK');

  // 3. Test Keyboards
  console.log('3. Testing Keyboards & Profit Menu:');
  const userKbd = getMainInlineKeyboard(false);
  console.assert(userKbd.reply_markup.inline_keyboard.length > 0, 'User inline keyboard created');
  const adminKbd = getAdminDashboardKeyboard(2);
  console.assert(adminKbd.reply_markup.inline_keyboard.length > 0, 'Admin dashboard keyboard created');
  const profitKbd = getProfitReportKeyboard();
  console.assert(profitKbd.reply_markup.inline_keyboard.length > 0, 'Profit report keyboard created');
  const profitMenuKbd = getAdminProfitKeyboard(30);
  const hasChecked30 = profitMenuKbd.reply_markup.inline_keyboard.some((row) =>
    row.some((btn) => btn.text === '✅ 30%')
  );
  console.assert(hasChecked30, 'Profit keyboard displays active checkmark ✅ 30%');
  const sampleCountries = [
    ['us', { name: 'United States', price: '0.80', count: 200 }],
    ['kh', { name: 'Cambodia', price: '0.50', stock: 50 }],
  ];
  const pagedKbd = getCountriesPaginationKeyboard(sampleCountries, 1, 2);
  const btn1 = pagedKbd.reply_markup.inline_keyboard[0][0];
  console.assert(btn1.text.includes('US • $'), `Country button formatted cleanly with flag, short code, and price: ${btn1.text}`);
  console.log(` -> Button label generated: "${btn1.text}"`);

  // Test Top-Up amount keyboard presets & payment button
  const { getTopUpAmountKeyboard, getTopUpPaymentKeyboard } = await import('../src/keyboards/userKeyboards.js');
  const amountKbd = getTopUpAmountKeyboard();
  const amountButtons = amountKbd.reply_markup.inline_keyboard.flat().map((b) => b.text);
  console.assert(amountButtons.includes('+$1') && amountButtons.includes('+$5') && amountButtons.includes('+$10') && amountButtons.includes('+$50') && amountButtons.includes('+$100'), 'Top-Up amount keyboard includes presets');
  const paymentKbd = getTopUpPaymentKeyboard('ABA', 5);
  const payBtn = paymentKbd.reply_markup.inline_keyboard[0][0];
  console.assert(payBtn.callback_data === 'topup_paid:ABA:5', 'Payment confirmation button callback matches topup_paid:ABA:5');
  console.log(' -> Keyboards & 10%-100% Profit Menu OK');

  // 4. Test Database operations & Profit Tracking
  console.log('4. Testing SQLite Database & Profit Metrics:');
  await initDb();
  const testUserId = 99999901;
  const initialWallet = await getWallet(testUserId);
  console.assert(Number(initialWallet.balance) >= 0, 'Initial wallet retrieved');

  await adjustWallet(testUserId, 20.0);
  const updatedWallet = await getWallet(testUserId);
  console.assert(Number(updatedWallet.balance) === Number(initialWallet.balance) + 20.0, 'Wallet balance adjusted');

  await setUserBanStatus(testUserId, true, 'Test ban');
  const banCheck = await getUserBanStatus(testUserId);
  console.assert(banCheck.is_banned === true, 'Ban status set and verified');
  await setUserBanStatus(testUserId, false);

  // Record order with base supplier cost $1.00 and price $1.30 -> profit $0.30
  await recordOrder({
    userId: testUserId,
    username: 'testuser',
    countryCode: 'us',
    countryName: 'US',
    phoneNumber: '+12025550199',
    price: '1.30',
    supplierCost: '1.00',
    profit: '0.30',
    newBalance: '18.70',
    status: 'active',
  });

  const orders = await getOrdersForUser(testUserId);
  console.assert(orders.length > 0, 'Order recorded and fetched');
  console.assert(orders[0].phone_number === '+12025550199', 'Order phone number match');

  const finance = await getFinancialSummary();
  console.assert(finance.totalRevenue >= 1.30, 'Total revenue calculated');
  console.assert(finance.totalProfit >= 0.30, 'Total profit calculated');
  console.log(` -> Finance summary verified: Total Profit = +${formatCurrency(finance.totalProfit)}, Revenue = ${formatCurrency(finance.totalRevenue)}`);
  console.log(' -> Database & Profit Tracking OK');

  const concurrentWalletUserId = 99887764;
  const concurrentWallets = await Promise.all(
    Array.from({ length: 10 }, () => getOrCreateWallet(concurrentWalletUserId))
  );
  console.assert(
    concurrentWallets.every((wallet) => Number(wallet?.user_id) === concurrentWalletUserId),
    'Concurrent wallet creation resolves to the same unique wallet'
  );
  console.log(' -> Concurrent Wallet Creation OK');

  // 5. Test ABA PayWay Notification Parser & Auto Top-Up
  console.log('5. Testing ABA PayWay Notification Parser & Instant Top-Up:');
  const { parseAbaPaywayNotification } = await import('../src/handlers/wallet.js');
  const { recordBankTransaction, findBankTransaction, claimBankTransaction } = await import('../src/db/index.js');

  const sample1 = '$7.00 ត្រូវបានបង់ដោយ KEO BONA (*859) នៅថ្ងៃទី 23 ខែវិច្ឆិកា ឆ្នាំ 2026 ម៉ោង 01:13 តាម ABA PAY នៅ VY SOPHAI។ លេខប្រតិបត្តិការ: 179537123991094។ APV: 276829។';
  const parsed1 = parseAbaPaywayNotification(sample1);
  console.assert(parsed1 !== null, 'Sample 1 parsed successfully');
  console.assert(parsed1.amount === 7.0, `Amount matched: ${parsed1.amount}`);
  console.assert(parsed1.trxId === '179537123991094', `Trx ID matched: ${parsed1.trxId}`);
  console.assert(parsed1.apv === '276829', `APV matched: ${parsed1.apv}`);
  console.assert(parsed1.payerName.includes('KEO BONA'), `Payer matched: ${parsed1.payerName}`);

  const sample2 = '$2.00 ត្រូវបានបង់ដោយ BORA POUK (*835) នៅថ្ងៃទី 22 ខែវិច្ឆិកា ឆ្នាំ 2026 ម៉ោង 17:03 តាម ABA KHQR (WINGKHPPXXX) នៅ VY SOPHAI។ លេខប្រតិបត្តិការ: 179534182280984។ APV: 179475។';
  const parsed2 = parseAbaPaywayNotification(sample2);
  console.assert(parsed2.amount === 2.0, `Amount matched: ${parsed2.amount}`);
  console.assert(parsed2.trxId === '179534182280984', `Trx ID matched: ${parsed2.trxId}`);

  // Test recording to database
  const freshTrx = '179' + Date.now();
  const freshApv = String(Math.floor(100000 + Math.random() * 900000));
  await recordBankTransaction({
    chatId: -1002345678,
    messageId: 101,
    amount: parsed1.amount,
    trxId: freshTrx,
    apv: freshApv,
    payerName: parsed1.payerName,
    rawText: sample1,
  });

  // Test finding by exact Trx ID
  const foundByTrx = await findBankTransaction(freshTrx);
  console.assert(foundByTrx !== null, 'Found bank transaction by Trx ID');
  console.assert(foundByTrx.amount === 7.0, 'Amount matches record in DB');
  console.assert(foundByTrx.status === 'unclaimed', 'Initial status is unclaimed');

  // Test finding by APV
  const foundByApv = await findBankTransaction(freshApv);
  console.assert(foundByApv !== null && foundByApv.trx_id === freshTrx, 'Found by APV');

  // Test claim transaction atomically
  const claimResult = await claimBankTransaction(freshTrx, testUserId);
  console.assert(claimResult === true, 'Bank transaction successfully claimed');

  // Verify status is now claimed
  const afterClaim = await findBankTransaction(freshTrx);
  console.assert(afterClaim.status === 'claimed', 'Status changed to claimed');
  console.assert(Number(afterClaim.claimed_by_user_id) === testUserId, 'Claimed by user ID matches');

  // Test duplicate claim prevention (must return false)
  const doubleClaimResult = await claimBankTransaction(freshTrx, testUserId);
  console.assert(doubleClaimResult === false, 'Duplicate claim blocked successfully');
  console.log(' -> ABA PayWay Notification Parser & Duplicate-Protected Claims OK');

  // 6. Test Multi-Language Support (Khmer, English, Chinese)
  console.log('6. Testing Multi-Language Support (KM, EN, ZH):');
  const { t, getLanguageKeyboard, getFirstTimeLanguageKeyboard, getLocalizedPersistentReplyKeyboard } = await import('../src/utils/i18n.js');
  const { getUserLanguage, setUserLanguage, hasUserChosenLanguage } = await import('../src/db/index.js');

  console.assert(t('en', 'welcome_tagline') === 'Instant Telegram Accounts & AI Digital Services', 'EN Tagline translation match');
  console.assert(t('km', 'welcome_tagline') === 'គណនី Telegram និងសេវាកម្ម AI & ឌីជីថលស្វ័យប្រវត្ត 24/7', 'KM Tagline translation match');
  console.assert(t('zh', 'welcome_tagline') === 'Telegram 账号与 AI 智能数码全自动交付平台 (24/7)', 'ZH Tagline translation match');

  console.assert(t('en', 'btn_buy') === '🛍️ Buy Account', 'EN Buy button translation');
  console.assert(t('km', 'btn_buy') === '🛍️ ទិញគណនី', 'KM Buy button translation');
  console.assert(t('zh', 'btn_buy') === '🛍️ 购买账号', 'ZH Buy button translation');

  console.assert(t('en', 'btn_topup') === '💸 Top Up Balance', 'EN Top Up button translation');
  console.assert(t('km', 'btn_topup') === '💸 បញ្ចូលសមតុល្យ', 'KM Top Up button translation');
  console.assert(t('zh', 'btn_topup') === '💸 充值余额', 'ZH Top Up button translation');

  // Test first-time onboarding keyboard
  const firstTimeKbd = getFirstTimeLanguageKeyboard();
  console.assert(firstTimeKbd.reply_markup.inline_keyboard.length === 3, 'First-time onboarding has 3 prominent language buttons');

  // Test language setting persistence & onboarding flag
  await setUserLanguage(testUserId, 'km');
  const langCheckKm = await getUserLanguage(testUserId);
  console.assert(langCheckKm === 'km', 'User language set to Khmer');
  console.assert(await hasUserChosenLanguage(testUserId) === true, 'User marked as having chosen language');

  await setUserLanguage(testUserId, 'zh');
  const langCheckZh = await getUserLanguage(testUserId);
  console.assert(langCheckZh === 'zh', 'User language set to Chinese');

  await setUserLanguage(testUserId, 'en');
  const langCheckEn = await getUserLanguage(testUserId);
  console.assert(langCheckEn === 'en', 'User language set to English');

  const langKbd = getLanguageKeyboard('en');
  console.assert(langKbd.reply_markup.inline_keyboard.length === 4, 'Language keyboard has 3 language buttons + Menu button');

  const kmPersistent = getLocalizedPersistentReplyKeyboard('km');
  const kmButtons = kmPersistent.reply_markup.keyboard.flat();
  console.assert(kmButtons.includes('🛍️ ទិញគណនី'), 'Khmer persistent keyboard contains Khmer labels');

  const zhPersistent = getLocalizedPersistentReplyKeyboard('zh');
  const zhButtons = zhPersistent.reply_markup.keyboard.flat();
  console.assert(zhButtons.includes('🛍️ 购买账号'), 'Chinese persistent keyboard contains Chinese labels');
  console.log(' -> Multi-Language (Khmer, English, Chinese) OK');

  // 7. Test Aitoolify Digital Products API
  console.log('7. Testing Aitoolify Digital Products API:');
  const { getAitoolifyBalance, getAitoolifyProducts, getAitoolifyProductById } = await import('../src/services/aitoolify.js');
  const aitoBal = await getAitoolifyBalance();
  console.assert(aitoBal.success === true, 'Aitoolify balance API connection succeeded');
  console.assert(Number(aitoBal.balance) >= 0, `Aitoolify balance: $${aitoBal.balance}`);
  const aitoProducts = await getAitoolifyProducts();
  console.assert(aitoProducts.length > 0, `Aitoolify products fetched: ${aitoProducts.length}`);
  const sampleProd = await getAitoolifyProductById(aitoProducts[0].id);
  console.assert(sampleProd && sampleProd.id === aitoProducts[0].id, `Fetched product by ID (${sampleProd?.name})`);
  console.log(` -> Aitoolify Digital Products API OK (Balance: $${aitoBal.balance} ${aitoBal.currency}, Products: ${aitoProducts.length})`);

  // 8. Test AI Tools Admin Controls, Margins & Price Limits
  console.log('8. Testing AI Tools Admin Controls & Price Caps:');
  const { setAiProfitMargin, setAiCustomerPriceLimit } = await import('../src/config/config.js');
  const { calculateAiCustomerPrice, isAiCustomerAllowed } = await import('../src/utils/formatters.js');
  const { getAdminAiControlKeyboard, getAdminAiProfitKeyboard, getAdminAiLimitKeyboard } = await import('../src/keyboards/adminKeyboards.js');

  const oldAiMargin = config.pricing.aiProfitMarginPercent;
  const oldAiLimit = config.pricing.aiCustomerMaxPrice;

  await setAiProfitMargin(50, false);
  console.assert(config.pricing.aiProfitMarginPercent === 50, 'AI profit margin set to 50%');
  // Cost $1.00 + 50% = $1.50
  const aiCustPrice = calculateAiCustomerPrice(1.0);
  console.assert(aiCustPrice === 1.5, `AI customer price calculated: ${aiCustPrice} (expected 1.5)`);

  // Cap at $10
  await setAiCustomerPriceLimit(10, false);
  console.assert(config.pricing.aiCustomerMaxPrice === 10, 'AI price limit set to $10');
  console.assert(isAiCustomerAllowed(5.0) === true, 'Price $5 is allowed under $10 cap');
  console.assert(isAiCustomerAllowed(12.0) === false, 'Price $12 is blocked above $10 cap');

  // Verify AI Keyboards
  const aiControlKbd = getAdminAiControlKeyboard(50, 10);
  console.assert(aiControlKbd.reply_markup.inline_keyboard.length >= 3, 'AI Control keyboard generated');
  const aiProfitKbd = getAdminAiProfitKeyboard(50);
  const has50Checked = aiProfitKbd.reply_markup.inline_keyboard.some((r) => r.some((b) => b.text === '✅ 50%'));
  console.assert(has50Checked, 'AI profit keyboard marks ✅ 50%');
  const aiLimitKbd = getAdminAiLimitKeyboard(10);
  const has10Checked = aiLimitKbd.reply_markup.inline_keyboard.some((r) => r.some((b) => b.text === '✅ Max $10.00'));
  console.assert(has10Checked, 'AI limit keyboard marks ✅ Max $10.00');

  // Restore
  await setAiProfitMargin(oldAiMargin, false);
  await setAiCustomerPriceLimit(oldAiLimit, false);
  console.log(' -> AI Tools Admin Controls & Price Caps OK');

  // 9. Test Receipt Photo & Deposit Paid Protection
  console.log('9. Testing Receipt Photo & Deposit Paid Protection:');
  const { handleMediaMessage } = await import('../src/handlers/message.js');
  const { submitPendingDeposit } = await import('../src/handlers/wallet.js');
  const { pendingDepositByUser, clearUserDepositState } = await import('../src/utils/state.js');
  const { listPendingPaymentRequests, countPendingPaymentRequests } = await import('../src/db/index.js');

  const testPhotoUser = 99887766;
  clearUserDepositState(testPhotoUser);

  let repliedMessages = [];
  const mockCtx = {
    from: { id: testPhotoUser, username: 'tester' },
    chat: { id: testPhotoUser },
    message: {
      photo: [{ file_id: 'photo_test_123' }],
      caption: '',
    },
    reply: async (text, extra) => {
      repliedMessages.push({ text, extra });
    },
    telegram: {
      sendPhoto: async () => {},
      sendMessage: async () => {},
    },
  };

  // Subtest 9.1: Unsolicited photo without active top-up MUST NOT create payment request
  const countBefore = await countPendingPaymentRequests();
  await handleMediaMessage(mockCtx);
  const countAfter = await countPendingPaymentRequests();
  console.assert(countBefore === countAfter, 'Unsolicited photo did NOT create a payment request');
  console.assert(repliedMessages.length === 1 && repliedMessages[0].text.includes('Top Up Balance'), 'Bot guided user to tap Top Up Balance');

  // Subtest 9.2: Direct submitPendingDeposit with amount <= 0 MUST be blocked
  await submitPendingDeposit(mockCtx, 0, 'ABA', '', 'photo_fake');
  const countAfterZero = await countPendingPaymentRequests();
  console.assert(countAfterZero === countBefore, 'submitPendingDeposit with $0 is blocked');

  // Subtest 9.3: Photo sent when in awaiting_tax_id (user tapped "I Have Paid") with $5.00 MUST succeed
  pendingDepositByUser.set(String(testPhotoUser), {
    amount: 5,
    method: 'ABA',
    step: 'awaiting_tax_id',
    txId: '',
    proofFileId: '',
  });

  await handleMediaMessage(mockCtx);
  const countAfterSuccess = await countPendingPaymentRequests();
  console.assert(countAfterSuccess === countBefore + 1, 'Payment request created when user clicked I Have Paid ($5.00)');
  console.assert(!pendingDepositByUser.has(String(testPhotoUser)), 'Pending deposit state cleared after receipt submission');

  console.log(' -> Receipt Photo & Deposit Paid Protection OK');

  // 10. Test Channel Routing & Custom Amount Top-Up
  console.log('10. Testing Order Channel Routing & Manual Custom Amount Top-Up:');
  const { handleTextMessage } = await import('../src/handlers/message.js');
  const { promptCustomTopUpAmount } = await import('../src/handlers/wallet.js');
  const { sendOrderNotification } = await import('../src/utils/notifications.js');

  console.assert(config.orderChannelId === '-1003810203175', `Order channel ID configured: ${config.orderChannelId}`);

  // Test custom amount button in keyboard
  const amountKbdUpdated = getTopUpAmountKeyboard();
  const hasCustomBtn = amountKbdUpdated.reply_markup.inline_keyboard.some((r) =>
    r.some((b) => b.callback_data === 'topup_custom')
  );
  console.assert(hasCustomBtn, 'Top-Up keyboard includes "topup_custom" button');

  // Test custom amount prompt
  let customPromptReplied = null;
  await promptCustomTopUpAmount({
    from: { id: testPhotoUser },
    reply: async (txt, extra) => { customPromptReplied = txt; },
  });
  console.assert(customPromptReplied && customPromptReplied.includes('CUSTOM TOP-UP AMOUNT'), 'promptCustomTopUpAmount displayed properly');
  console.assert(pendingDepositByUser.get(String(testPhotoUser))?.step === 'awaiting_custom_amount', 'State set to awaiting_custom_amount');

  // Test typing manual amount e.g. "$15" or "15" into chat
  let paymentInstructionShown = null;
  const mockAmountCtx = {
    from: { id: testPhotoUser },
    chat: { id: testPhotoUser, type: 'private' },
    message: { text: '$15' },
    reply: async (txt) => { paymentInstructionShown = txt; },
    replyWithPhoto: async (photo, extra) => { paymentInstructionShown = extra.caption; },
  };
  await handleTextMessage(mockAmountCtx);
  const updatedPending = pendingDepositByUser.get(String(testPhotoUser));
  console.assert(updatedPending && updatedPending.amount === 15, `Manual amount $15 successfully registered: amount = ${updatedPending?.amount}`);
  console.assert(updatedPending.step === 'awaiting_payment', 'Step updated to awaiting_payment');

  // Test order notification sender
  let capturedChannelMessage = null;
  let capturedChannelTarget = null;
  const mockTelegram = {
    sendMessage: async (chatId, text) => {
      capturedChannelTarget = chatId;
      capturedChannelMessage = text;
    },
  };
  await sendOrderNotification(mockTelegram, '🛒 Test Order Sold');
  console.assert(capturedChannelTarget === '-1003810203175', `Order notification correctly routed to channel -1003810203175 (got: ${capturedChannelTarget})`);
  console.assert(capturedChannelMessage === '🛒 Test Order Sold', 'Order notification text matched');

  console.log(' -> Order Channel Routing & Manual Custom Amount Top-Up OK');

  // 11. Test Social Media Services (SMM) Pricing, Full-Width Folders, Admin Controls & EN/KM/ZH
  console.log('11. Testing Social Media Services (SMM), Button Layout & Admin Controls:');
  const { setSmmProfitMargin, setSmmCustomerPriceLimit } = await import('../src/config/config.js');
  const {
    calculateSmmPricePer1000,
    calculateSmmOrderTotal,
    formatSmmRate,
    isSmmCustomerAllowed,
  } = await import('../src/utils/formatters.js');
  const { getAdminSmmControlKeyboard, getAdminSmmProfitKeyboard } = await import('../src/keyboards/adminKeyboards.js');
  const { showDigitalFolder } = await import('../src/handlers/catalog.js');

  const oldSmmMargin = config.pricing.smmProfitMarginPercent;
  const oldSmmLimit = config.pricing.smmCustomerMaxPrice;

  await setSmmProfitMargin(100, false);
  const sampleSmmProd = {
    id: 2422,
    kind: 'SMM',
    price: 0.0004,
    smm: { price_per_1000: '0.400000' },
  };
  const smmPer1k = calculateSmmPricePer1000(sampleSmmProd);
  console.assert(smmPer1k === 0.8, `SMM price per 1K calculated: ${smmPer1k} (expected 0.8)`);
  const smmTotal100 = calculateSmmOrderTotal(sampleSmmProd, 100);
  console.assert(smmTotal100 === 0.08, `SMM order total for 100 qty: ${smmTotal100} (expected 0.08, NOT $0.00)`);
  console.assert(formatSmmRate(0.022) === '$0.022', `Tiny SMM rate keeps 3 decimals: ${formatSmmRate(0.022)}`);

  await setSmmCustomerPriceLimit(1.0, false);
  console.assert(isSmmCustomerAllowed(sampleSmmProd) === true, '$0.80/1K allowed under $1/1K cap');
  console.assert(isSmmCustomerAllowed(0.8) === false, '$1.60/1K blocked above $1/1K cap');

  const smmCtrlKbd = getAdminSmmControlKeyboard(100, 1.0);
  console.assert(smmCtrlKbd.reply_markup.inline_keyboard.length >= 3, 'SMM Control keyboard created');
  const smmProfitKbd = getAdminSmmProfitKeyboard(100);
  console.assert(smmProfitKbd.reply_markup.inline_keyboard.some((r) => r.some((b) => b.text === '✅ 100%')), 'SMM profit keyboard marks ✅ 100%');

  // Verify Telegram SMM Folder (49) uses full-width 1-column readable labels without "::" or "• 0"
  let renderedButtons = [];
  await showDigitalFolder({
    from: { id: testPhotoUser },
    callbackQuery: null,
    reply: async (_txt, extra) => {
      renderedButtons = extra.reply_markup.inline_keyboard;
    },
  }, 49, 1);
  console.assert(renderedButtons.length > 0 && renderedButtons[0].length === 1, 'Telegram SMM subfolders render in 1 full-width column so text is never clipped!');
  console.assert(!renderedButtons[0][0].text.includes('• 0'), `Subfolder button hides zero count: ${renderedButtons[0][0].text}`);

  await setSmmProfitMargin(oldSmmMargin, false);
  await setSmmCustomerPriceLimit(oldSmmLimit, false);
  console.log(' -> Social Media Services (SMM), Full-Width Layout & Admin Controls OK');

  // 12. Test VersenAuto ApiPurchase Unwrapping & Delivered Content Extraction
  console.log('12. Testing VersenAuto Order Unwrapping & Delivery Extraction:');
  const { parseOrderPayload, extractDeliveredFromOrder } = await import('../src/services/aitoolify.js');
  const wrappedApiPurchase = {
    order: {
      id: 3700,
      code: 'ORD-1QM8FBC1',
      product_id: 7409,
      qty: 1,
      total: '1.080000',
      status: 'COMPLETED',
      resale: {
        lines: ['https://one.google.com/offer/SEQMA7EJ7YHKPDU6FXAZ'],
        status: 'DONE',
      },
    },
    balance: '1.815',
    created: true,
  };
  const { order: parsedOrder, balanceRemaining } = parseOrderPayload(wrappedApiPurchase);
  console.assert(parsedOrder.code === 'ORD-1QM8FBC1', `Unwrapped order code correctly: ${parsedOrder.code}`);
  console.assert(parsedOrder.status === 'COMPLETED', `Unwrapped status correctly: ${parsedOrder.status}`);
  console.assert(balanceRemaining === 1.815, `Extracted remaining balance: ${balanceRemaining}`);
  const extractedLines = await extractDeliveredFromOrder(parsedOrder, false);
  console.assert(
    extractedLines.length === 1 && extractedLines[0].includes('https://one.google.com/offer/'),
    `Extracted delivered link cleanly: ${extractedLines[0]}`
  );
  console.log(' -> VersenAuto Order Unwrapping & Delivery Extraction OK');

  // 13. Test SMS Waiting Screen Keyboard & Post-OTP Buy Again Button
  console.log('13. Testing SMS Waiting Screen & Post-OTP Buy Again Button:');
  const { fetchSmsCode, buildBuyAgainButton } = await import('../src/handlers/sms.js');
  const { activeNumbers } = await import('../src/utils/state.js');
  activeNumbers.set(String(testPhotoUser), '+10000000000');
  let smsReplyExtra = null;
  await fetchSmsCode({
    from: { id: testPhotoUser, username: 'tester' },
    callbackQuery: null,
    reply: async (_txt, extra) => { smsReplyExtra = extra; },
  });
  const smsRows = smsReplyExtra?.reply_markup?.inline_keyboard || [];
  const allSmsCallbacks = smsRows.flat().map((b) => b.callback_data);
  console.assert(allSmsCallbacks.includes('get_code'), 'Waiting screen has Refresh (get_code) button');
  console.assert(!allSmsCallbacks.includes('countries') && !allSmsCallbacks.includes('menu'), 'Waiting screen does NOT include Buy Account or Main Menu buttons');
  const buyAgainBtnEn = buildBuyAgainButton({ country_code: 'us', country_name: 'US' }, 'en');
  console.assert(buyAgainBtnEn.callback_data === 'country:us' && buyAgainBtnEn.text.includes('Buy Again (🇺🇸 US)'), `Buy Again EN button links straight to country:us (${buyAgainBtnEn.text})`);
  const buyAgainBtnKm = buildBuyAgainButton({ country_code: 'kh', country_name: 'KH' }, 'km');
  console.assert(buyAgainBtnKm.callback_data === 'country:kh' && buyAgainBtnKm.text.includes('ទិញម្តងទៀត (🇰🇭 KH)'), `Buy Again KM button links straight to country:kh (${buyAgainBtnKm.text})`);
  activeNumbers.delete(String(testPhotoUser));
  console.log(' -> SMS Waiting Screen & Post-OTP Buy Again Button OK');

  // 14. Test Guaranteed Customer OTP Delivery, HTML Escaping & No-Overwrite Cache
  console.log('14. Testing Guaranteed OTP Delivery & Anti-Overwrite Cache:');
  const { deliveredOtpCache } = await import('../src/handlers/sms.js');
  const testPhone = '+855885016352';
  activeNumbers.set(String(testPhotoUser), testPhone);
  deliveredOtpCache.delete(testPhone);

  let editedToUser = null;
  let repliedToUser = null;
  let channelLogged = null;
  let answeredCount = 0;

  // Case A: editMessageText throws error (e.g. message deleted), pass has '<' & '>' HTML chars
  await fetchSmsCode({
    from: { id: testPhotoUser, username: 'tester_otp' },
    callbackQuery: { id: 'cb1' },
    answerCbQuery: async () => { answeredCount++; throw new Error('already answered'); },
    editMessageText: async () => { throw new Error('message to edit not found'); },
    reply: async (txt) => { repliedToUser = txt; },
    telegram: { sendMessage: async (_cid, txt) => { channelLogged = txt; } },
  }, { fetcher: async () => ({ status: 'ok', code: '85912', pass: 'p<ss>&123' }) });

  console.assert(repliedToUser && repliedToUser.includes('85912'), 'Customer received OTP via reply fallback when editMessageText failed');
  console.assert(repliedToUser.includes('p&lt;ss&gt;&amp;123'), '2FA password with < & > safely HTML escaped');
  console.assert(channelLogged && channelLogged.includes('85912'), 'Order channel also received notification');

  // Case B: Subsequent Refresh tap returns "No code" from supplier -> MUST NOT overwrite delivered OTP 85912!
  editedToUser = null;
  await fetchSmsCode({
    from: { id: testPhotoUser, username: 'tester_otp' },
    callbackQuery: { id: 'cb2' },
    answerCbQuery: async () => {},
    editMessageText: async (txt) => { editedToUser = txt; },
    reply: async () => {},
    telegram: { sendMessage: async () => {} },
  }, { fetcher: async () => ({ status: 'error', message: 'No code' }) });

  console.assert(editedToUser && editedToUser.includes('85912'), 'Subsequent Refresh keeps delivered OTP 85912 instead of overwriting with No code!');

  const waitingFallbackPhone = '+855885016353';
  activeNumbers.set(String(testPhotoUser), waitingFallbackPhone);
  let waitingFallbackReply = null;
  await fetchSmsCode({
    from: { id: testPhotoUser, username: 'tester_otp' },
    callbackQuery: { id: 'cb3' },
    answerCbQuery: async () => {},
    editMessageText: async () => { throw new Error('message to edit not found'); },
    reply: async (txt) => { waitingFallbackReply = txt; },
  }, { fetcher: async () => ({ status: 'error', message: 'No code yet' }) });

  console.assert(
    waitingFallbackReply && waitingFallbackReply.includes('No code yet'),
    'Customer receives waiting status by reply when editing the callback message fails'
  );
  activeNumbers.delete(String(testPhotoUser));
  deliveredOtpCache.delete(testPhone);
  console.log(' -> Guaranteed OTP Delivery & Anti-Overwrite Cache OK');

  // 15. Test Auto Low-Balance Alert (< $2.00) & Admin Backup Button
  console.log('15. Testing Auto Low-Balance Alert & Database Backup Controls:');
  const { checkSupplierBalancesAndAlert } = await import('../src/utils/monitor.js');
  let lowBalAlertsSent = [];
  const mockAlertTg = {
    sendMessage: async (chatId, text) => { lowBalAlertsSent.push({ chatId, text }); },
  };
  const monitorRes = await checkSupplierBalancesAndAlert(mockAlertTg, {
    force: true,
    fetchAito: async () => ({ success: true, balance: 1.25 }),
    fetchTgLion: async () => ({ status: 'ok', balance: '0.90 USD' }),
  });
  console.assert(monitorRes.alerts.length === 2, `Detected both low-balance suppliers (< $2.00): ${monitorRes.alerts.length}`);
  console.assert(lowBalAlertsSent.length === 1 && lowBalAlertsSent[0].text.includes('VersenAuto') && lowBalAlertsSent[0].text.includes('TG-Lion'), 'Sent bilingual low-balance alert to owner');

  const dashKbd = getAdminDashboardKeyboard(0);
  const hasBackupBtn = dashKbd.reply_markup.inline_keyboard.some((r) => r.some((b) => b.callback_data === 'admin_backup_db'));
  console.assert(hasBackupBtn, 'Admin Dashboard includes Backup Database (.db) button');
  const hasMaintenanceBtn = dashKbd.reply_markup.inline_keyboard.some((r) =>
    r.some((b) => b.callback_data === 'admin_toggle_maintenance' && b.text.includes('Maintenance:'))
  );
  console.assert(hasMaintenanceBtn, 'Admin Dashboard includes Maintenance toggle');
  console.log(' -> Auto Low-Balance Alert & Database Backup Controls OK');

  // 16. Test persisted maintenance mode and customer blocking
  console.log('16. Testing Maintenance Mode Persistence & Customer Blocking:');
  const originalMaintenanceMode = config.maintenanceMode;
  const enabledMaintenanceMode = await toggleMaintenanceMode();
  console.assert(
    enabledMaintenanceMode === !originalMaintenanceMode
      && (await getSystemSetting('maintenance_mode')) === String(!originalMaintenanceMode),
    'Maintenance mode changes are persisted'
  );
  const restoredMaintenanceMode = await toggleMaintenanceMode();
  console.assert(restoredMaintenanceMode === originalMaintenanceMode, 'Toggling maintenance mode restores its previous state');

  applyPersistedSettings([{ key: 'maintenance_mode', value: 'true' }]);
  console.assert(config.maintenanceMode, 'Persisted maintenance setting is restored during startup');
  let maintenanceNotice = '';
  let maintenanceNextCalled = false;
  await authMiddleware({
    from: { id: 123456789, language_code: 'km' },
    chat: { type: 'private' },
    message: { text: '/start' },
    reply: async (text) => { maintenanceNotice = text; },
  }, async () => { maintenanceNextCalled = true; });
  console.assert(!maintenanceNextCalled && maintenanceNotice.includes('ថែទាំ'), 'Maintenance mode blocks customer messages with a notice');

  const savedAdminChatIds = [...config.adminChatIds];
  const maintenanceAdminId = 99880011;
  config.adminChatIds.push(maintenanceAdminId);
  let adminNextCalled = false;
  await authMiddleware({
    from: { id: maintenanceAdminId },
    chat: { type: 'private' },
    message: { text: '/admin' },
    reply: async () => {},
  }, async () => { adminNextCalled = true; });
  console.assert(adminNextCalled, 'Admins can still use the bot during maintenance');
  config.adminChatIds.splice(0, config.adminChatIds.length, ...savedAdminChatIds);

  config.maintenanceMode = originalMaintenanceMode;
  console.log(' -> Maintenance Mode Persistence & Customer Blocking OK');

  // 17. Test Telegraf next() OTP freeze prevention, stale state clearing & atomic top-up approve lock
  console.log('17. Testing OTP Telegraf next() Guard, Stale State Clearing & Atomic Top-Up Lock:');
  let telegrafNextWasCalled = false;
  let otpGuardMsg = null;
  activeNumbers.set(String(testPhotoUser), '+10000000001');
  await fetchSmsCode({
    from: { id: testPhotoUser, username: 'tester_guard' },
    callbackQuery: { id: 'cb_guard' },
    answerCbQuery: async () => {},
    editMessageText: async (txt) => { otpGuardMsg = txt; },
    reply: async (txt) => { otpGuardMsg = txt; },
  }, async () => {
    telegrafNextWasCalled = true;
    return undefined;
  });
  console.assert(!telegrafNextWasCalled, 'Telegraf next() middleware callback is NEVER mistakenly called as OTP fetcher');
  console.assert(otpGuardMsg && otpGuardMsg.includes('+10000000001'), 'OTP status message rendered instead of freezing on toast');
  activeNumbers.delete(String(testPhotoUser));

  // Verify stale input states clear when user navigates away
  const { pendingServiceSearchByUser, pendingSmmOrderByUser, clearAllUserInteractiveStates } = await import('../src/utils/state.js');
  pendingServiceSearchByUser.set(String(testPhotoUser), true);
  pendingSmmOrderByUser.set(String(testPhotoUser), { productId: 1, step: 'awaiting_link' });
  pendingDepositByUser.set(String(testPhotoUser), { amount: 5, step: 'awaiting_custom_amount' });
  clearAllUserInteractiveStates(testPhotoUser);
  console.assert(
    !pendingServiceSearchByUser.has(String(testPhotoUser))
      && !pendingSmmOrderByUser.has(String(testPhotoUser))
      && !pendingDepositByUser.has(String(testPhotoUser)),
    'clearAllUserInteractiveStates wipes search, SMM, and deposit states cleanly'
  );

  // Verify concurrent approveTopUp only credits balance ONCE
  const { createPaymentRequest } = await import('../src/db/index.js');
  const { approveTopUp } = await import('../src/handlers/admin.js');
  const raceUserId = 99887755;
  const raceBalBefore = Number((await getWallet(raceUserId)).balance);
  const req = await createPaymentRequest({ userId: raceUserId, username: 'race', method: 'ABA', amount: 3.0, status: 'pending' });
  const savedAdmins = [...config.adminChatIds];
  config.adminChatIds.push(testPhotoUser);
  const raceCtx = {
    from: { id: testPhotoUser },
    callbackQuery: { id: 'cb_race', message: { text: 'Topup' } },
    answerCbQuery: async () => {},
    editMessageText: async () => {},
    reply: async () => {},
    telegram: { sendMessage: async () => {} },
  };
  await Promise.all([approveTopUp(raceCtx, req.id), approveTopUp(raceCtx, req.id)]);
  config.adminChatIds.splice(0, config.adminChatIds.length, ...savedAdmins);
  const raceBalAfter = Number((await getWallet(raceUserId)).balance);
  console.assert(Math.abs((raceBalAfter - raceBalBefore) - 3.0) < 0.001, `Double approveTopUp credited exactly +$3.00 once (got +$${(raceBalAfter - raceBalBefore).toFixed(2)})`);
  console.log(' -> OTP Guard, State Clearing & Atomic Top-Up Lock OK');

  // 18. Test $50 Top-Up Milestone +$1.00 Automatic Reward & VIP Progress UI
  console.log('18. Testing $50 Cumulative Top-Up +$1.00 Bonus & VIP Profile Progress Bar:');
  const { showWallet, processDepositMilestoneReward, buildDepositRewardProgressCard } = await import('../src/handlers/wallet.js');
  const rewardUserId = 99887740 + Math.floor(Math.random() * 10000);
  const startBal = Number((await getWallet(rewardUserId)).balance);
  const r1 = await createPaymentRequest({ userId: rewardUserId, username: 'vip_reward', method: 'ABA', amount: 30.0, status: 'pending' });
  const r2 = await createPaymentRequest({ userId: rewardUserId, username: 'vip_reward', method: 'ABA', amount: 20.0, status: 'pending' });
  const r3 = await createPaymentRequest({ userId: rewardUserId, username: 'vip_reward', method: 'ABA', amount: 50.0, status: 'pending' });

  const rewardMessages = [];
  const rewardMockTg = {
    sendMessage: async (chatId, text) => { rewardMessages.push({ chatId, text }); },
  };
  const savedRewardAdmins = [...config.adminChatIds];
  config.adminChatIds.push(testPhotoUser);
  const rewardApproveCtx = {
    from: { id: testPhotoUser },
    callbackQuery: { id: 'cb_rw', message: { text: 'Topup' } },
    answerCbQuery: async () => {},
    editMessageText: async () => {},
    reply: async () => {},
    telegram: rewardMockTg,
  };

  // First deposit $30 -> below $50, no milestone reward yet
  await approveTopUp(rewardApproveCtx, r1.id);
  const balAfter30 = Number((await getWallet(rewardUserId)).balance);
  console.assert(Math.abs((balAfter30 - startBal) - 30.0) < 0.001, `After $30 deposit, no bonus yet (+$${(balAfter30 - startBal).toFixed(2)})`);

  // Second deposit $20 -> hits $50.00! Expect automatic +$1.00 bonus (total +$51.00)
  await approveTopUp(rewardApproveCtx, r2.id);
  const balAfter50 = Number((await getWallet(rewardUserId)).balance);
  console.assert(Math.abs((balAfter50 - startBal) - 51.0) < 0.001, `Hitting $50.00 triggered automatic +$1.00 reward (+$${(balAfter50 - startBal).toFixed(2)})`);
  const vipCustomerNotice = rewardMessages.find((m) => Number(m.chatId) === rewardUserId && m.text.includes('MILESTONE REWARD'));
  console.assert(Boolean(vipCustomerNotice), 'Customer received sleek VIP $50 milestone celebration message');

  // Re-running milestone check must NEVER double-reward the $50 milestone
  const dupCheck = await processDepositMilestoneReward(rewardMockTg, rewardUserId);
  console.assert(dupCheck.rewarded === false, 'Duplicate milestone reward blocked');

  // Third deposit $50 -> hits $100.00! Expect another automatic +$1.00 bonus (total +$102.00)
  await approveTopUp(rewardApproveCtx, r3.id);
  config.adminChatIds.splice(0, config.adminChatIds.length, ...savedRewardAdmins);
  const balAfter100 = Number((await getWallet(rewardUserId)).balance);
  console.assert(Math.abs((balAfter100 - startBal) - 102.0) < 0.001, `Hitting $100.00 triggered 2nd +$1.00 reward (+$${(balAfter100 - startBal).toFixed(2)})`);

  // Verify sleek VIP Wallet Profile shows Progress Bar & Earned Rewards
  let walletCardHtml = '';
  await showWallet({
    from: { id: rewardUserId, first_name: 'VIP Tester', username: 'viptest' },
    callbackQuery: null,
    reply: async (txt) => { walletCardHtml = txt; },
  });
  console.assert(walletCardHtml.includes('TOP-UP REWARD') && walletCardHtml.includes('$2.00') && walletCardHtml.includes('2x'), 'My Account VIP Profile renders $50 Reward Progress & total rewards earned');
  const kmCard = buildDepositRewardProgressCard(17, 0, 0, 'km');
  console.assert(kmCard.includes('រង្វាន់បញ្ចូលលុយគ្រប់ $50') && kmCard.includes('$33.00'), 'Khmer reward progress card shows $17 / $50 and $33.00 remaining');
  console.log(' -> $50 Top-Up Milestone +$1.00 Reward & VIP Progress Bar OK');

  console.log('\nAll module & profit tests passed successfully! ✅');
}

runTests().catch((err) => {
  console.error('Test failed:', err);
  process.exit(1);
});
