import { Markup } from 'telegraf';

export const SUPPORTED_LANGUAGES = ['en', 'km', 'zh'];

export const LANGUAGE_LABELS = {
  en: '🇬🇧 English',
  km: '🇰🇭 ភាសាខ្មែរ',
  zh: '🇨🇳 简体中文',
};

export const MESSAGES = {
  en: {
    // Persistent keyboard buttons
    btn_buy: '🛍️ Buy Account',
    btn_buy_tg: '📱 Telegram Accounts',
    btn_buy_ai: '🤖 AI Tools & Software',
    btn_account: '👤 My Account',
    btn_topup: '💸 Top Up Balance',
    btn_history: '📜 History (Last 5)',
    btn_guide: '📖 How It Works',
    btn_support: '💬 Support & FAQ',
    btn_lang: '🌐 Language / ភាសា / 语言',
    btn_admin: '📊 Admin Console',
    btn_menu: '🏠 Main Menu',
    btn_refresh: '🔄 Refresh',
    btn_cancel: '❌ Cancel',
    btn_change_amount: '🔄 Change Amount',
    btn_choose_another: '🔄 Choose Another Amount',
    btn_custom_amount: '✏️ Custom Amount',
    btn_i_have_paid: '✅ I Have Paid',
    btn_get_code: '🔑 Get Login Code',
    btn_back: '⬅️ Back',
    btn_prev: '◀ Prev',
    btn_next: 'Next ▶',
    btn_find_service: '🔍 Find by Service ID / Name',
    btn_search_country: '🔍 Search Country (Code / Name / Flag)',
    btn_search_country_again: '🔍 Search Again',
    search_country_title: '🔍 <b>Search Country</b>',
    search_country_prompt: 'Send a <b>phone code</b>, <b>country name</b>, <b>ISO code</b>, or <b>flag emoji</b>:\n\n• Phone code: <code>+1</code>, <code>+66</code>, <code>+880</code>, <code>+855</code>\n• Country name: <code>USA</code>, <code>Thailand</code>, <code>Bangladesh</code>\n• ISO code: <code>US</code>, <code>TH</code>, <code>BD</code>, <code>KH</code>\n• Flag emoji: <code>🇺🇸</code>, <code>🇹🇭</code>, <code>🇧🇩</code>, <code>🇰🇭</code>',
    search_country_hint: '👇 <i>Type directly in chat below:</i>',
    btn_view_history: '📜 View Order History',
    btn_continue_shopping: '🛍️ Continue Shopping',
    btn_confirm_account: '✅ Confirm & Get Account',
    btn_back_countries: '⬅️ Back to Countries',

    // Store & Categories
    store_title: '🛍️ DIGITAL MARKETPLACE',
    store_desc_tg: '📱 <b>Telegram Accounts:</b> Instant OTP login, ready to use (US, KH, VN, etc.)',
    store_desc_ai: '🤖 <b>AI Accounts & Social Media:</b> Gemini, ChatGPT, Claude, Canva, TikTok, TG Members & more!',
    store_choose_dept: '👇 <i>Choose a department below:</i>',
    digital_title: '🛒 DIGITAL SERVICES & AI ACCOUNTS',
    digital_ai_btn: '🧠 AI Accounts • {count} Categories',
    digital_smm_btn: '🗳️ Social Media Services • {count} Platforms',
    smm_header_title: '🗳️ Social Media Services',
    smm_header_quote: 'ℹ️ Services differ in price and quality, and any warranty shown is for reference only. Buy a small amount first to check the quality yourself, then order in bulk.\n📈 Followers, members, likes, views... for your channels, pages and posts.\n🪙 Prices shown are per 1,000. Each service shows its ID number.',
    ai_header_title: '🧠 AI Accounts & Tools',
    ai_header_quote: 'ℹ️ Accounts differ in quality, and any warranty in a name is for reference only. Buy one first to check it yourself, then order more.\n👤 Accounts and subscriptions for AI tools and apps.\n📄 Delivered at once, as a file of logins, right after you pay.',
    tap_product_buy: 'Tap a product to see details and buy 👇',
    choose_category_below: 'Choose a category below 👇',
    choose_option_below: 'Choose an option below 👇',
    no_products_stock: '⚠️ <b>No active products currently available in this category.</b>',
    no_products_hint: '<i>Please choose another category or search by Service ID:</i>',
    find_service_title: '🔍 <b>Find by Service Number / Name</b>',
    find_service_prompt: 'Please type the Service ID, Product ID, or keyword (e.g. <code>2422</code>, <code>Canva</code>, <code>Members</code>):',
    find_service_hint: '👇 <i>Type directly in chat below:</i>',
    insufficient_balance_title: '❌ <b>Insufficient Wallet Balance!</b>',
    insufficient_balance_hint: 'Please top up your wallet to complete this purchase.',

    // Welcome & Menu
    nav_ready: '👋 Welcome! Navigation buttons are ready below.',
    welcome_header: 'WELCOME TO',
    welcome_tagline: 'Instant Telegram Accounts & AI Digital Services',
    welcome_hello: 'Hello',
    welcome_balance: 'Your Wallet Balance',
    welcome_stock_status: 'Delivery Status',
    status_active_delivery: 'Instant Automated Delivery (24/7)',
    welcome_features_title: 'Store Features:',
    services_title: 'AVAILABLE SERVICES:',
    feature_1: '• 📱 <b>Telegram Accounts:</b> Global numbers (US, KH, VN, GB...) with instant SMS OTP',
    feature_2: '• 🤖 <b>AI Tools & Software:</b> ChatGPT, Claude, CapCut, Canva, Gemini Plus & more',
    feature_3: '• 💳 <b>Instant Top-Up:</b> Automated ABA Bank KHQR & Binance USDT',
    choose_option: '👇 <i>Choose an option below to get started:</i>',

    // Account / Wallet Dashboard
    account_title: '👤 MY ACCOUNT • VIP PROFILE',
    account_customer: 'Customer',
    account_id: 'Account ID',
    account_joined: 'Member Since',
    account_balance: 'Wallet Balance',
    account_spent: 'Total Spent',
    account_orders: 'Total Orders',
    account_deposits: 'Total Deposited',
    account_activity: 'Spending & Activity',
    account_tier: 'Status',
    account_note: '⚡ <i>Instant 24/7 delivery for Telegram Accounts, AI Tools & Social Media Services.</i>',

    // Top Up Flow
    topup_title: '💸 TOP UP WALLET',
    topup_balance: 'Current Balance',
    topup_choose_amount: '👇 <b>Please choose an amount below:</b>',
    topup_custom_hint: '<i>(or type any custom amount like <code>2.5</code> or <code>15</code>)</i>',
    custom_topup_title: '✏️ ENTER CUSTOM TOP-UP AMOUNT',
    custom_topup_prompt: 'Please type the amount you want to top up (e.g. 0.83, 2.5, 15, or 50):',
    custom_topup_hint: 'Type your amount in the chat below (minimum $0.50):',
    amount_to_pay: 'Amount to Pay',
    account_name: 'Account Name',
    account_no: 'ABA Account No',
    topup_steps_title: '📌 <b>Instructions:</b>',
    topup_step_1: '1️⃣ Scan the KHQR code above with your ABA Mobile app.',
    topup_step_2: '2️⃣ Transfer the exact amount of {amount}.',
    topup_step_3: '3️⃣ After transferring, tap the "✅ I Have Paid" button below!',
    
    // Enter Tax ID
    tax_id_title: '📋 ENTER TRANSACTION ID / SEND RECEIPT PHOTO',
    tax_id_prompt: '1️⃣ <b>Option 1:</b> Copy and send the 15-digit <b>Transaction ID</b> or <b>APV</b> from your ABA receipt:',
    tax_id_example: '   <i>Example:</i> <code>179537123991094</code> or <code>APV: 276829</code>',
    tax_id_photo_hint: '2️⃣ <b>Option 2:</b> 📸 <b>Send a photo screenshot of your ABA receipt directly here!</b>',
    tax_id_auto_scan: '⚡ <i>Our bot will automatically scan and credit your balance immediately!</i>',
    tax_id_not_found_title: '❌ Transaction ID Not Found!',
    tax_id_not_found_desc: 'We could not find any ABA payment with ID: {id}',
    tax_id_check_1: '1️⃣ <b>Just paid?</b> Please wait 10-15 seconds and send the ID again.',
    tax_id_check_2: '2️⃣ <b>Correct Number:</b> Make sure you copied the exact 15-digit Transaction ID.',
    tax_id_check_3: '3️⃣ <b>Receipt Photo:</b> You can also send a photo screenshot of your receipt directly here!',
    tax_id_claimed: '⚠️ <b>Transaction Already Claimed!</b>\nThis transaction was already credited to a wallet. Each payment can only be redeemed once.',
    topup_success_title: '🎉 TOP-UP SUCCESSFUL!',
    topup_success_credited: 'Amount Credited',
    topup_success_balance: 'New Balance',
    topup_success_trx: 'Transaction ID',
    topup_success_payer: 'Payer',
    topup_success_verified: '✅ Verified automatically via PayWay by ABA!',

    // OTP Code
    waiting_otp_title: '⏳ Waiting for Telegram Login Code...',
    account_phone: 'Account Phone',
    otp_time_limit: '⚠️ IMPORTANT — 1-MINUTE TIME LIMIT:',
    otp_limit_desc: '• The login code expires in 1 minute (60 seconds)!\n• Enter the phone number in your Telegram app now.\n• Tap "Refresh" immediately once requested.',
    otp_received_title: '🎉 TELEGRAM LOGIN CODE RECEIVED!',
    otp_code: 'Login Code',

    // Stock Updating
    stock_updating_title: '⚡ System Stock Update',
    stock_updating_desc: 'Our store is currently restocking accounts and optimizing server connections.',
    stock_status_updating: 'Updating Stock...',
    stock_check_back: 'Please check back in a few minutes.',

    // Language Prompt
    select_language_title: '🌐 SELECT YOUR LANGUAGE / សូមជ្រើសរើសភាសា / 请选择语言',
    select_language_prompt: 'Choose your preferred language for the bot:',
    language_switched: '✅ Language changed to English!',
  },

  km: {
    // Persistent keyboard buttons
    btn_buy: '🛍️ ទិញគណនី',
    btn_buy_tg: '📱 គណនី Telegram',
    btn_buy_ai: '🤖 ប្រព័ន្ធ AI & Software',
    btn_account: '👤 គណនីរបស់ខ្ញុំ',
    btn_topup: '💸 បញ្ចូលសមតុល្យ',
    btn_history: '📜 ប្រវត្តិ (៥ លើក)',
    btn_guide: '📖 របៀបប្រើប្រាស់',
    btn_support: '💬 ជំនួយ & Support',
    btn_lang: '🌐 ផ្លាស់ប្តូរភាសា (Language)',
    btn_admin: '📊 ផ្ទាំងគ្រប់គ្រង Admin',
    btn_menu: '🏠 ម៉ឺនុយដើម (Menu)',
    btn_refresh: '🔄 ពិនិត្យឡើងវិញ',
    btn_cancel: '❌ បោះបង់',
    btn_change_amount: '🔄 ប្តូរចំនួនទឹកប្រាក់',
    btn_choose_another: '🔄 ជ្រើសរើសចំនួនផ្សេង',
    btn_custom_amount: '✏️ វាយចំនួនលុយផ្ទាល់ (Custom)',
    btn_i_have_paid: '✅ ខ្ញុំបានបង់រួចរាល់ (I Paid)',
    btn_get_code: '🔑 យកកូដ Login',
    btn_back: '⬅️ ត្រឡប់ក្រោយ',
    btn_prev: '◀ មុន',
    btn_next: 'បន្ទាប់ ▶',
    btn_find_service: '🔍 ស្វែងរកតាមលេខកូដ ឬឈ្មោះ',
    btn_search_country: '🔍 ស្វែងរកប្រទេស (កូដ / ឈ្មោះ / ទង់ជាតិ)',
    btn_search_country_again: '🔍 ស្វែងរកម្តងទៀត',
    search_country_title: '🔍 <b>ស្វែងរកប្រទេស</b>',
    search_country_prompt: 'សូមវាយបញ្ចូល <b>កូដទូរស័ព្ទ</b>, <b>ឈ្មោះប្រទេស</b>, <b>កូដ ISO</b> ឬ <b>រូបទង់ជាតិ</b>៖\n\n• កូដទូរស័ព្ទ៖ <code>+1</code>, <code>+66</code>, <code>+880</code>, <code>+855</code>\n• ឈ្មោះប្រទេស៖ <code>USA</code>, <code>Thailand</code>, <code>Bangladesh</code>\n• កូដ ISO៖ <code>US</code>, <code>TH</code>, <code>BD</code>, <code>KH</code>\n• រូបទង់ជាតិ៖ <code>🇺🇸</code>, <code>🇹🇭</code>, <code>🇧🇩</code>, <code>🇰🇭</code>',
    search_country_hint: '👇 <i>សូមវាយបញ្ចូលក្នុងឆាតខាងក្រោម៖</i>',
    btn_view_history: '📜 មើលប្រវត្តិទិញ',
    btn_continue_shopping: '🛍️ បន្តការទិញទំនិញ',
    btn_confirm_account: '✅ បញ្ជាក់ការទិញ & យកគណនី',
    btn_back_countries: '⬅️ ត្រឡប់ទៅប្រទេស',

    // Store & Categories
    store_title: '🛍️ ផ្សារទំនិញឌីជីថល (DIGITAL MARKET)',
    store_desc_tg: '📱 <b>គណនី Telegram:</b> ទិញភ្លាមប្រើភ្លាម ទទួលកូដ OTP ស្វ័យប្រវត្តិ (US, KH, VN...)',
    store_desc_ai: '🤖 <b>គណនី AI & Social Media:</b> Gemini, ChatGPT, Claude, Canva, TikTok, សមាជិក TG...',
    store_choose_dept: '👇 <i>សូមជ្រើសរើសផ្នែកខាងក្រោម៖</i>',
    digital_title: '🛒 សេវាកម្មឌីជីថល & គណនី AI',
    digital_ai_btn: '🧠 គណនី AI (AI Accounts) • {count} ប្រភេទ',
    digital_smm_btn: '🗳️ សេវាកម្ម Social Media • {count} បណ្តាញ',
    smm_header_title: '🗳️ សេវាកម្ម Social Media (SMM)',
    smm_header_quote: 'ℹ️ សេវាកម្មមានតម្លៃ និងគុណភាពខុសៗគ្នា ហើយការធានាគឺសម្រាប់ជាឯកសារយោង។ សូមទិញសាកល្បងចំនួនតិចជាមុនសិន រួចទើបកម្ម៉ង់ច្រើន។\n📈 Followers, Members, Likes, Views... សម្រាប់ Channel និងផេករបស់អ្នក។\n🪙 តម្លៃបង្ហាញគឺគិតក្នុង ១,០០០ (1K)។',
    ai_header_title: '🧠 គណនី AI & កម្មវិធីផ្សេងៗ',
    ai_header_quote: 'ℹ️ គុណភាពគណនីមានភាពខុសគ្នា ហើយការធានាលើឈ្មោះគឺសម្រាប់ជាឯកសារយោង។ សូមទិញសាកល្បង ១ ជាមុនសិន។\n👤 គណនី និងកញ្ចប់ជាវសម្រាប់ប្រព័ន្ធ AI & កម្មវិធី។\n📄 ដឹកជញ្ជូនភ្លាមៗជា Login/Password បន្ទាប់ពីទូទាត់។',
    tap_product_buy: 'ចុចលើទំនិញខាងក្រោមដើម្បីមើលលម្អិត និងទិញ 👇',
    choose_category_below: 'សូមជ្រើសរើសប្រភេទខាងក្រោម 👇',
    choose_option_below: 'សូមជ្រើសរើសជម្រើសខាងក្រោម 👇',
    no_products_stock: '⚠️ <b>ទំនិញអស់ពីស្តុកបណ្តោះអាសន្នក្នុងប្រភេទនេះ។</b>',
    no_products_hint: '<i>សូមជ្រើសរើសប្រភេទផ្សេងទៀត ឬស្វែងរកតាមលេខកូដសេវា៖</i>',
    find_service_title: '🔍 <b>ស្វែងរកតាមលេខកូដ ឬឈ្មោះសេវា</b>',
    find_service_prompt: 'សូមវាយបញ្ចូលលេខកូដសេវា ឬពាក្យស្វែងរក (ឧ. <code>2422</code>, <code>Canva</code>, <code>Members</code>)៖',
    find_service_hint: '👇 <i>សូមវាយបញ្ចូលក្នុងឆាតខាងក្រោម៖</i>',
    insufficient_balance_title: '❌ <b>សមតុល្យកាបូបមិនគ្រប់គ្រាន់ទេ!</b>',
    insufficient_balance_hint: 'សូមបញ្ចូលសមតុល្យកាបូបរបស់អ្នកជាមុនសិន។',

    // Welcome & Menu
    nav_ready: '👋 សូមស្វាគមន៍! ប៊ូតុងរុករកត្រូវបានបើកដំណើរការខាងក្រោម។',
    welcome_header: 'សូមស្វាគមន៍មកកាន់',
    welcome_tagline: 'គណនី Telegram និងសេវាកម្ម AI & ឌីជីថលស្វ័យប្រវត្ត 24/7',
    welcome_hello: 'សួស្តី',
    welcome_balance: 'សមតុល្យកាបូបរបស់អ្នក',
    welcome_stock_status: 'ស្ថានភាពប្រព័ន្ធ',
    status_active_delivery: 'ផ្ញើទំនិញស្វ័យប្រវត្តភ្លាមៗ (24/7)',
    welcome_features_title: 'លក្ខណៈពិសេសនៃហាង៖',
    services_title: 'សេវាកម្មដែលមានក្នុងហាង៖',
    feature_1: '• 📱 <b>គណនី Telegram រួចជាស្រេច:</b> លេខគ្រប់ប្រទេស (US, KH, VN, GB...) ទទួលកូដ OTP ភ្លាមៗ',
    feature_2: '• 🤖 <b>ប្រព័ន្ធ AI & Software:</b> ChatGPT, Claude, CapCut, Canva, Gemini Plus និងផ្សេងៗ',
    feature_3: '• 💳 <b>បញ្ចូលលុយស្វ័យប្រវត្ត:</b> ស្កេន ABA Bank KHQR & Binance USDT',
    choose_option: '👇 <i>សូមជ្រើសរើសជម្រើសខាងក្រោមដើម្បីចាប់ផ្តើម៖</i>',

    // Account / Wallet Dashboard
    account_title: '👤 គណនីរបស់ខ្ញុំ • ព័ត៌មាន VIP',
    account_customer: 'អតិថិជន',
    account_id: 'លេខសម្គាល់ (ID)',
    account_joined: 'ចុះឈ្មោះថ្ងៃ',
    account_balance: 'សមតុល្យកាបូប',
    account_spent: 'ចំណាយសរុប',
    account_orders: 'ការបញ្ជាទិញសរុប',
    account_deposits: 'បានបញ្ចូលសរុប',
    account_activity: 'ស្ថិតិចំណាយ & សកម្មភាព',
    account_tier: 'កម្រិតសមាជិក',
    account_note: '⚡ <i>ទិញភ្លាមទទួលបានភ្លាម ២៤/៧ សម្រាប់គណនី Telegram, គណនី AI & សេវា Social Media។</i>',

    // Top Up Flow
    topup_title: '💸 បញ្ចូលសមតុល្យកាបូប',
    topup_balance: 'សមតុល្យបច្ចុប្បន្ន',
    topup_choose_amount: '👇 <b>សូមជ្រើសរើសចំនួនទឹកប្រាក់ដែលអ្នកចង់បញ្ចូល៖</b>',
    topup_custom_hint: '<i>(ឬអ្នកអាចវាយចំនួនលុយផ្ទាល់ក្នុងឆាត ឧ. <code>2.5</code> ឬ <code>15</code>)</i>',
    custom_topup_title: '✏️ បញ្ចូលចំនួនទឹកប្រាក់ផ្ទាល់',
    custom_topup_prompt: 'សូមវាយបញ្ចូលចំនួនទឹកប្រាក់ដែលអ្នកចង់បញ្ចូល (ឧ. 0.83, 2.5, 15 ឬ 50)៖',
    custom_topup_hint: 'សូមវាយចំនួនទឹកប្រាក់ផ្ញើក្នុងឆាតនេះ (អប្បបរមា $0.50)៖',
    amount_to_pay: 'ចំនួនត្រូវបង់',
    account_name: 'ឈ្មោះគណនី',
    account_no: 'លេខគណនី ABA',
    topup_steps_title: '📌 <b>របៀបទូទាត់ប្រាក់៖</b>',
    topup_step_1: '1️⃣ ស្កេនរូបភាព KHQR ខាងលើតាមរយៈ App ធនាគារ ABA របស់អ្នក។',
    topup_step_2: '2️⃣ ផ្ទេរប្រាក់ឱ្យបានត្រឹមត្រូវចំនួន {amount}។',
    topup_step_3: '3️⃣ បន្ទាប់ពីផ្ទេររួចរាល់ សូមចុចប៊ូតុង "✅ ខ្ញុំបានបង់រួចរាល់" ខាងក្រោម!',

    // Enter Tax ID
    tax_id_title: '📋 សូមបញ្ចូលលេខប្រតិបត្តិការ ឬផ្ញើរូបថតវិក្កយបត្រ',
    tax_id_prompt: '1️⃣ <b>ជម្រើសទី ១:</b> ចម្លងលេខប្រតិបត្តិការ <b>១៥ ខ្ទង់</b> ឬ <b>APV</b> ពីវិក្កយបត្រ ABA របស់អ្នករួចផ្ញើមកទីនេះ៖',
    tax_id_example: '   <i>ឧទាហរណ៍៖</i> <code>179537123991094</code> ឬ <code>APV: 276829</code>',
    tax_id_photo_hint: '2️⃣ <b>ជម្រើសទី ២:</b> 📸 <b>ផ្ញើរូបភាព Screenshot វិក្កយបត្រ ABA របស់អ្នកមកទីនេះដោយផ្ទាល់!</b>',
    tax_id_auto_scan: '⚡ <i>Bot នឹងស្កេនទិន្នន័យដោយស្វ័យប្រវត្តិ ហើយបញ្ចូលសមតុល្យភ្លាមៗ!</i>',
    tax_id_not_found_title: '❌ រកមិនឃើញលេខប្រតិបត្តិការឡើយ!',
    tax_id_not_found_desc: 'មិនមានទិន្នន័យការទូទាត់ដែលមានលេខ: {id} ឡើយ។',
    tax_id_check_1: '1️⃣ <b>ទើបតែផ្ទេរប្រាក់?</b> សូមរង់ចាំប្រមាណ ១០ ទៅ ១៥ វិនាទី រួចផ្ញើលេខម្តងទៀត។',
    tax_id_check_2: '2️⃣ <b>លេខប្រតិបត្តិការ:</b> សូមប្រាកដថាអ្នកបានចម្លងលេខប្រតិបត្តិការ (15 ខ្ទង់) ត្រឹមត្រូវពីវិក្កយបត្រ ABA។',
    tax_id_check_3: '3️⃣ <b>ផ្ញើរូបភាពវិក្កយបត្រ:</b> អ្នកក៏អាចផ្ញើរូបភាព Screenshot វិក្កយបត្រ ABA មកទីនេះដោយផ្ទាល់បានផងដែរ!',
    tax_id_claimed: '⚠️ <b>លេខប្រតិបត្តិការនេះត្រូវបានប្រើរួចហើយ!</b>\nលេខប្រតិបត្តិការនេះត្រូវបានបញ្ចូលទៅក្នុងគណនីរួចរាល់ហើយ។ រាល់ការទូទាត់អាចបញ្ចូលបានតែម្តងគត់។',
    topup_success_title: '🎉 បញ្ចូលលុយជោគជ័យ!',
    topup_success_credited: 'ចំនួនទឹកប្រាក់ដែលទទួលបាន',
    topup_success_balance: 'សមតុល្យថ្មី',
    topup_success_trx: 'លេខប្រតិបត្តិការ',
    topup_success_payer: 'អ្នកផ្ញើ',
    topup_success_verified: '✅ ផ្ទៀងផ្ទាត់ដោយស្វ័យប្រវត្តិតាមរយៈ PayWay by ABA!',

    // OTP Code
    waiting_otp_title: '⏳ កំពុងរង់ចាំកូដ Login Telegram...',
    account_phone: 'លេខទូរស័ព្ទគណនី',
    otp_time_limit: '⚠️ សំខាន់ — កូដមានកំណត់ត្រឹមតែ ១ នាទី (៦០ វិនាទី)៖',
    otp_limit_desc: '• កូដចូលប្រើមានសុពលភាពត្រឹម ១ នាទីប៉ុណ្ណោះ!\n• សូមបញ្ចូលលេខទូរស័ព្ទក្នុងកម្មវិធី Telegram របស់អ្នកឥឡូវនេះ។\n• ចុច "ពិនិត្យឡើងវិញ" ភ្លាមៗនៅពេល Telegram ទាមទារកូដ។',
    otp_received_title: '🎉 ទទួលបានកូដ LOGIN TELEGRAM រួចរាល់!',
    otp_code: 'កូដ OTP',

    // Stock Updating
    stock_updating_title: '⚡ ប្រព័ន្ធកំពុងអាប់ដេតស្តុក',
    stock_updating_desc: 'ហាងរបស់យើងកំពុងធ្វើបច្ចុប្បន្នភាពស្តុកគណនី (Stock Syncing & Server Optimization)។',
    stock_status_updating: 'កំពុងអាប់ដេតស្តុក...',
    stock_check_back: 'សូមព្យាយាមម្តងទៀតនៅបន្តិចទៀតនេះ។',

    // Language Prompt
    select_language_title: '🌐 សូមជ្រើសរើសភាសា / SELECT YOUR LANGUAGE',
    select_language_prompt: 'សូមជ្រើសរើសភាសាដែលអ្នកចង់ប្រើប្រាស់សម្រាប់ Bot របស់អ្នក៖',
    language_switched: '✅ ភាសាត្រូវបានប្តូរទៅជា ភាសាខ្មែរ រួចរាល់!',
  },

  zh: {
    // Persistent keyboard buttons
    btn_buy: '🛍️ 购买账号',
    btn_buy_tg: '📱 Telegram 账号',
    btn_buy_ai: '🤖 AI工具与数码商品',
    btn_account: '👤 我的账户',
    btn_topup: '💸 充值余额',
    btn_history: '📜 历史记录 (最近5条)',
    btn_guide: '📖 使用教程',
    btn_support: '💬 客服与帮助',
    btn_lang: '🌐 切换语言 (Language)',
    btn_admin: '📊 管理控制台',
    btn_menu: '🏠 返回主页 (Menu)',
    btn_refresh: '🔄 刷新状态',
    btn_cancel: '❌ 取消操作',
    btn_change_amount: '🔄 更换充值金额',
    btn_choose_another: '🔄 选择其他金额',
    btn_custom_amount: '✏️ 自定义金额 (Custom)',
    btn_i_have_paid: '✅ 我已完成支付 (I Have Paid)',
    btn_get_code: '🔑 获取登录验证码',
    btn_back: '⬅️ 返回',
    btn_prev: '◀ 上一页',
    btn_next: '下一页 ▶',
    btn_find_service: '🔍 按编号或名称搜索',
    btn_search_country: '🔍 搜索国家 (区号 / 名称 / 国旗)',
    btn_search_country_again: '🔍 重新搜索',
    search_country_title: '🔍 <b>搜索国家</b>',
    search_country_prompt: '请输入 <b>区号</b>、<b>国家名称</b>、<b>ISO 代码</b> 或 <b>国旗表情</b>：\n\n• 区号：<code>+1</code>、<code>+66</code>、<code>+880</code>、<code>+855</code>\n• 国家名称：<code>USA</code>、<code>Thailand</code>、<code>Bangladesh</code>\n• ISO 代码：<code>US</code>、<code>TH</code>、<code>BD</code>、<code>KH</code>\n• 国旗表情：<code>🇺🇸</code>、<code>🇹🇭</code>、<code>🇧🇩</code>、<code>🇰🇭</code>',
    search_country_hint: '👇 <i>请直接在下方聊天框输入：</i>',
    btn_view_history: '📜 查看订单记录',
    btn_continue_shopping: '🛍️ 继续购物',
    btn_confirm_account: '✅ 确认购买并获取账号',
    btn_back_countries: '⬅️ 返回国家列表',

    // Store & Categories
    store_title: '🛍️ 数字商城 (DIGITAL MARKET)',
    store_desc_tg: '📱 <b>Telegram 账号:</b> 全球号码现号，秒接登录验证码 (US, KH, VN...)',
    store_desc_ai: '🤖 <b>AI 账号与社媒推广:</b> Gemini, ChatGPT, Claude, Canva, TikTok, TG 粉丝...',
    store_choose_dept: '👇 <i>请在下方选择商城分类：</i>',
    digital_title: '🛒 数字服务与 AI 账号商城',
    digital_ai_btn: '🧠 AI 智能账号 • {count} 个分类',
    digital_smm_btn: '🗳️ 社交媒体推广服务 • {count} 个平台',
    smm_header_title: '🗳️ 社交媒体推广服务 (SMM)',
    smm_header_quote: 'ℹ️ 不同服务的价格和质量有所差异，质保说明仅供参考。建议先小额下单测试质量后再批量购买。\n📈 支持 Telegram、TikTok、IG、YouTube 等平台的粉丝、浏览量、点赞。\n🪙 列表价格为每 1,000 次 (1K) 的价格。',
    ai_header_title: '🧠 AI 账号与正版软件',
    ai_header_quote: 'ℹ️ 账号品质各有不同，名称中的质保说明仅供参考。建议先购买一个测试后再批量下单。\n👤 各类 AI 工具及热门软件订阅账号。\n📄 付款后系统将立即自动发送账号密码或兑换链接。',
    tap_product_buy: '点击下方商品查看详情并购买 👇',
    choose_category_below: '请在下方选择分类 👇',
    choose_option_below: '请在下方选择服务 👇',
    no_products_stock: '⚠️ <b>该分类下暂无可用商品。</b>',
    no_products_hint: '<i>请选择其他分类或通过服务编号搜索：</i>',
    find_service_title: '🔍 <b>按服务编号或关键词搜索</b>',
    find_service_prompt: '请输入产品编号、服务编号或关键词（例如：<code>2422</code>、<code>Canva</code>、<code>Members</code>）：',
    find_service_hint: '👇 <i>请直接在下方聊天框输入：</i>',
    insufficient_balance_title: '❌ <b>钱包余额不足！</b>',
    insufficient_balance_hint: '请先充值钱包余额后再完成购买。',

    // Welcome & Menu
    nav_ready: '👋 欢迎！底部导航按钮已就绪。',
    welcome_header: '欢迎来到',
    welcome_tagline: 'Telegram 账号与 AI 智能数码全自动交付平台 (24/7)',
    welcome_hello: '您好',
    welcome_balance: '您的钱包余额',
    welcome_stock_status: '发货运行状态',
    status_active_delivery: '全自动即时发货 (24/7)',
    welcome_features_title: '商城服务特色：',
    services_title: '商城服务项目：',
    feature_1: '• 📱 <b>Telegram 开箱即用账号：</b> 全球多国号码 (美/柬/越/英等) 自动秒接验证码',
    feature_2: '• 🤖 <b>AI 工具与正版数码：</b> ChatGPT、Claude、CapCut 剪映、Canva、Gemini 等',
    feature_3: '• 💳 <b>极速免审核充值：</b> 支持 ABA KHQR 自动扫码与 Binance USDT',
    choose_option: '👇 <i>请在下方选择服务开始使用：</i>',

    // Account / Wallet Dashboard
    account_title: '👤 我的账户 • VIP 会员中心',
    account_customer: '客户名称',
    account_id: '账户 ID',
    account_joined: '加入时间',
    account_balance: '钱包余额',
    account_spent: '累计消费',
    account_orders: '订单总数',
    account_deposits: '累计充值',
    account_activity: '消费与活跃统计',
    account_tier: '会员等级',
    account_note: '⚡ <i>支持 24/7 全自动发货：Telegram 账号、AI 工具账号与社交媒体推广服务。</i>',

    // Top Up Flow
    topup_title: '💸 钱包余额充值',
    topup_balance: '当前余额',
    topup_choose_amount: '👇 <b>请在下方选择充值金额：</b>',
    topup_custom_hint: '<i>(或在聊天框中直接发送任意数字，例如 <code>2.5</code> 或 <code>15</code>)</i>',
    custom_topup_title: '✏️ 输入自定义充值金额',
    custom_topup_prompt: '请输入您要充值的金额（例如：0.83、2.5、15 或 50）：',
    custom_topup_hint: '请在下方聊天框中发送金额数字（最低 $0.50）：',
    amount_to_pay: '应付金额',
    account_name: '收款人姓名',
    account_no: 'ABA 账号',
    topup_steps_title: '📌 <b>充值步骤说明：</b>',
    topup_step_1: '1️⃣ 打开您的 ABA Mobile 银行 App 扫描上方 KHQR 二维码。',
    topup_step_2: '2️⃣ 转账确切金额：<b>{amount}</b>。',
    topup_step_3: '3️⃣ 完成转账后，请点击下方的 "✅ 我已完成支付" 按钮！',

    // Enter Tax ID
    tax_id_title: '📋 请输入交易单号或发送转账截图',
    tax_id_prompt: '1️⃣ <b>方式一：</b> 请复制并发送 ABA 账单上的 15 位<b>交易单号</b>或 <b>APV 码</b>：',
    tax_id_example: '   <i>例如：</i> <code>179537123991094</code> 或 <code>APV: 276829</code>',
    tax_id_photo_hint: '2️⃣ <b>方式二：</b> 📸 <b>直接在此处发送 ABA 付款回执截图照片！</b>',
    tax_id_auto_scan: '⚡ <i>机器人将全自动核对账单并秒级为您入账！</i>',
    tax_id_not_found_title: '❌ 未找到该交易单号！',
    tax_id_not_found_desc: '系统中未查找到编号为 {id} 的 ABA 交易记录。',
    tax_id_check_1: '1️⃣ <b>刚刚付款？</b> 如果刚刚完成转账，请等待 10-15 秒后再次发送单号。',
    tax_id_check_2: '2️⃣ <b>单号核对：</b> 请确认复制的是 ABA 账单上的 15 位数字交易单号。',
    tax_id_check_3: '3️⃣ <b>发送回执截图：</b> 您也可以直接把转账截图发送到此处！',
    tax_id_claimed: '⚠️ <b>该交易单号已被使用！</b>\n该笔交易之前已成功充值到钱包中。每笔转账单号仅能兑换一次。',
    topup_success_title: '🎉 充值成功！',
    topup_success_credited: '入账金额',
    topup_success_balance: '最新余额',
    topup_success_trx: '交易单号',
    topup_success_payer: '付款人',
    topup_success_verified: '✅ 已通过 PayWay by ABA 自动核验入账！',

    // OTP Code
    waiting_otp_title: '⏳ 正在等待 Telegram 登录验证码...',
    account_phone: '账号手机号',
    otp_time_limit: '⚠️ 重要提示 — 1 分钟验证码时效：',
    otp_limit_desc: '• 登录验证码有效期仅为 1 分钟 (60 秒)！\n• 请立即在 Telegram 客户端输入上述手机号。\n• 请求验证码后，请立即点击下方的 "刷新状态" 获取验证码。',
    otp_received_title: '🎉 已收到 TELEGRAM 登录验证码！',
    otp_code: '登录验证码',

    // Stock Updating
    stock_updating_title: '⚡ 系统库存更新中',
    stock_updating_desc: '商城正在同步最新账号库存并优化服务器，请稍后重试。',
    stock_status_updating: '库存同步更新中...',
    stock_check_back: '请在几分钟后重试。',

    // Language Prompt
    select_language_title: '🌐 请选择您的语言 / SELECT LANGUAGE',
    select_language_prompt: '请在下方选择机器人的界面语言：',
    language_switched: '✅ 语言已成功切换为 简体中文！',
  },
};

/**
 * Translation function
 */
export function t(lang, key, params = {}) {
  const selectedLang = SUPPORTED_LANGUAGES.includes(lang) ? lang : 'en';
  const dict = MESSAGES[selectedLang] || MESSAGES.en;
  let text = dict[key] || MESSAGES.en[key] || key;

  for (const [paramKey, paramVal] of Object.entries(params)) {
    text = text.replace(new RegExp(`\\{${paramKey}\\}`, 'g'), String(paramVal));
  }
  return text;
}

/**
 * Localized Persistent Reply Keyboard
 * Automatically adds the "📊 Admin Console" button for authorized store admins
 */
export function getLocalizedPersistentReplyKeyboard(lang = 'en', isAdmin = false) {
  const rows = [
    [t(lang, 'btn_buy'), t(lang, 'btn_account')],
    [t(lang, 'btn_topup'), t(lang, 'btn_history')],
    [t(lang, 'btn_guide'), t(lang, 'btn_support')],
    [t(lang, 'btn_lang')],
  ];
  if (isAdmin) {
    rows.push([t(lang, 'btn_admin')]);
  }
  return Markup.keyboard(rows).resize();
}

/**
 * Localized Main Store Inline Keyboard
 */
export function getLocalizedMainInlineKeyboard(lang = 'en', isAdmin = false) {
  const rows = [
    [
      Markup.button.callback(t(lang, 'btn_buy_tg'), 'countries'),
      Markup.button.callback(t(lang, 'btn_buy_ai'), 'digital_categories'),
    ],
    [
      Markup.button.callback(t(lang, 'btn_account'), 'wallet'),
      Markup.button.callback(t(lang, 'btn_topup'), 'topup'),
    ],
    [
      Markup.button.callback(t(lang, 'btn_history'), 'my_orders'),
      Markup.button.callback(t(lang, 'btn_support'), 'support'),
    ],
    [
      Markup.button.callback(t(lang, 'btn_guide'), 'how_it_works'),
      Markup.button.callback(t(lang, 'btn_lang'), 'change_language'),
    ],
  ];

  if (isAdmin) {
    rows.push([Markup.button.callback(t(lang, 'btn_admin'), 'admin_dashboard')]);
  }

  return Markup.inlineKeyboard(rows);
}

/**
 * Language Selection Keyboard
 */
export function getLanguageKeyboard(currentLang = 'en') {
  return Markup.inlineKeyboard([
    [
      Markup.button.callback(
        currentLang === 'km' ? '✅ 🇰🇭 ភាសាខ្មែរ' : '🇰🇭 ភាសាខ្មែរ',
        'set_lang:km'
      ),
    ],
    [
      Markup.button.callback(
        currentLang === 'en' ? '✅ 🇬🇧 English' : '🇬🇧 English',
        'set_lang:en'
      ),
    ],
    [
      Markup.button.callback(
        currentLang === 'zh' ? '✅ 🇨🇳 简体中文' : '🇨🇳 简体中文',
        'set_lang:zh'
      ),
    ],
    [
      Markup.button.callback(t(currentLang, 'btn_menu'), 'menu'),
    ],
  ]);
}

/**
 * First-Time Onboarding Language Selection Keyboard (Clean & Large)
 */
export function getFirstTimeLanguageKeyboard() {
  return Markup.inlineKeyboard([
    [Markup.button.callback('🇰🇭 ភាសាខ្មែរ (Khmer)', 'set_lang:km')],
    [Markup.button.callback('🇬🇧 English', 'set_lang:en')],
    [Markup.button.callback('🇨🇳 简体中文 (Chinese)', 'set_lang:zh')],
  ]);
}

/**
 * Localized Top Up Amount Keyboard
 */
export function getLocalizedTopUpAmountKeyboard(lang = 'en') {
  return Markup.inlineKeyboard([
    [
      Markup.button.callback('+$1', 'topup_amount:1'),
      Markup.button.callback('+$5', 'topup_amount:5'),
      Markup.button.callback('+$10', 'topup_amount:10'),
    ],
    [
      Markup.button.callback('+$20', 'topup_amount:20'),
      Markup.button.callback('+$50', 'topup_amount:50'),
      Markup.button.callback('+$100', 'topup_amount:100'),
    ],
    [
      Markup.button.callback(t(lang, 'btn_custom_amount') || '✏️ Custom Amount', 'topup_custom'),
      Markup.button.callback('🪙 Binance USDT', 'topup_method:Binance'),
    ],
    [
      Markup.button.callback(t(lang, 'btn_account'), 'wallet'),
      Markup.button.callback(t(lang, 'btn_menu'), 'menu'),
    ],
  ]);
}

/**
 * Localized Top Up Payment Screen Keyboard
 */
export function getLocalizedTopUpPaymentKeyboard(lang = 'en', method = 'ABA', amount = 0) {
  return Markup.inlineKeyboard([
    [
      Markup.button.callback(t(lang, 'btn_i_have_paid'), `topup_paid:${method}:${amount}`),
    ],
    [
      Markup.button.callback(t(lang, 'btn_change_amount'), 'topup'),
      Markup.button.callback(t(lang, 'btn_menu'), 'menu'),
    ],
  ]);
}

/**
 * Localized Awaiting Tax ID Keyboard
 */
export function getLocalizedAwaitingTaxIdKeyboard(lang = 'en') {
  return Markup.inlineKeyboard([
    [
      Markup.button.callback(t(lang, 'btn_choose_another'), 'topup'),
      Markup.button.callback(t(lang, 'btn_menu'), 'menu'),
    ],
  ]);
}

