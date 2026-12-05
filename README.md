# 🤖 TG Digital Market - Telegram Store Bot

A high-performance, modular Telegram Store Bot for selling ready-to-use **Telegram Accounts** by country (via TG-Lion API) and **Premium AI Accounts & Digital Services** (ChatGPT, Claude, Gemini, Cursor, Canva, CapCut, VPNs, SMM via VersenAuto Partner API). Built with Node.js, Telegraf, SQLite, integrated wallet balance management, automated ABA Bank KHQR deposits, order routing channel, and an HTTP health-check server for 24/7 cloud hosting.

---

## ✨ Features

- **📱 Ready-to-Use Telegram Accounts:** Global numbers (US, KH, VN, CA, GB & 50+ countries) with instant automated SMS OTP code delivery in chat.
- **🧠 21 AI Tools & Accounts:** Gemini Plus, ChatGPT Plus, Claude, Cursor, Canva Pro, CapCut Pro, Notion, Adobe, VPNs & more with real-time stock sync.
- **🗳️ Social Media Services:** Followers, members, likes, and views across Telegram, TikTok, Instagram, YouTube, Facebook, and 9 more platforms.
- **💳 Multi-Currency Wallet & Custom Top-up:** Automated ABA Bank KHQR code, Binance USDT, custom top-up amounts, receipt photo upload, and instant admin verification.
- **📣 Order Channel Notifications:** Automatically broadcasts real-time sales, buyer info, delivery codes, and net profit margins to your private Telegram order channel.
- **🛡️ Anti-Spam Protection:** 350ms button debounce, rapid-burst suppression, and concurrency purchase lock.
- **🌐 24/7 Cloud Hosting Ready:** Native built-in HTTP health-check server listening on `PORT` for 100% uptime on Render, Railway, Koyeb, or Docker.

---

## 🏗️ Project Architecture

```
Bot Digital Marketing/
├── .env.example               # Template with all environment variables
├── .gitignore                 # Protects .env, database & credentials
├── package.json               # Node.js dependencies & run scripts
├── README.md                  # Comprehensive setup & deployment documentation
├── tg_welcome_banner.jpg      # Store welcome banner
├── data/
│   ├── aba_qr.png             # Store ABA KHQR payment code
│   └── aitoolify_folders_cache.json # Catalog disk cache
└── src/
    ├── bot.js                 # Main entry point & Telegraf runner with HTTP server
    ├── config/
    │   └── config.js          # Centralized configuration & dynamic setters
    ├── db/
    │   └── index.js           # SQLite persistent storage (WAL mode)
    ├── handlers/
    │   ├── admin.js           # Admin dashboard, financial reports, user manager
    │   ├── catalog.js         # Country numbers & AI catalog browsing and purchase
    │   ├── message.js         # Text dispatcher, persistent buttons, receipt uploads
    │   ├── orders.js          # Purchase history & credentials display
    │   ├── sms.js             # Telegram login OTP code retrieval
    │   ├── start.js           # /start, /menu, guides, FAQs, language switcher
    │   └── wallet.js          # Balance check, ABA KHQR generation, top-ups
    ├── keyboards/
    │   ├── adminKeyboards.js  # Admin navigation & markup buttons
    │   └── userKeyboards.js   # Customer menus, persistent reply keyboards
    ├── middleware/
    │   └── auth.js            # User registration & ban protection
    ├── services/
    │   ├── aitoolify.js       # VersenAuto API client (AI tools, categories, orders)
    │   ├── payway.js          # ABA PayWay integration
    │   └── tglion.js          # TG-Lion virtual number API client
    ├── utils/
    │   ├── formatters.js      # Flags, currency ($X.XX), and stock badges
    │   ├── i18n.js            # Multi-language translations (EN, KM, ZH)
    │   ├── notifications.js   # Order channel alert dispatcher
    │   └── state.js           # In-memory shopping carts & locks
    └── test-modules.js        # Automated 10-point test suite
```

---

## 🚀 How to Host on GitHub & Deploy 24/7 (Step-by-Step)

### Step 1: Upload Your Code to GitHub

1. Open your terminal in this project folder (`c:\Users\MY PC\Desktop\Bot Digital Marketing`).
2. Run the following commands to initialize Git and commit your code:

```bash
# 1. Initialize Git repository
git init -b main

# 2. Add all files (secrets in .env are automatically protected by .gitignore)
git add .

# 3. Commit your files
git commit -m "feat: initial release of TG Digital Market Bot"
```

3. Go to [GitHub.com](https://github.com) and create a **New Repository**:
   - Repository name: `bot-digital-marketing` (or any name you like)
   - Set it to **Private** (recommended) or Public.
   - Do **NOT** check "Add a README file" (we already have one).
   - Click **Create repository**.

4. Copy the repository URL from GitHub and push your code:

```bash
# Replace YOUR_USERNAME with your real GitHub username:
git remote add origin https://github.com/YOUR_USERNAME/bot-digital-marketing.git
git push -u origin main
```

---

### Step 2: Deploy Free on Render.com (Recommended for 24/7 Hosting)

[Render.com](https://render.com) provides free cloud hosting that automatically rebuilds and restarts your bot whenever you push new updates to GitHub.

1. Sign up or log in at **[render.com](https://render.com)** (sign in with your GitHub account).
2. Click **New +** in the top navigation bar and select **Web Service**.
3. Under **Connect a repository**, select your `bot-digital-marketing` repository.
4. Fill in the settings:
   - **Name:** `tg-digital-market-bot`
   - **Region:** Singapore or Oregon (closest to your users)
   - **Branch:** `main`
   - **Runtime:** `Node`
   - **Build Command:** `npm install`
   - **Start Command:** `npm start`
   - **Instance Type:** `Free`
5. Scroll down to **Environment Variables** and click **Add Environment Variable**. Add the keys from your `.env` file:
   - `TELEGRAM_BOT_TOKEN` = `your_bot_token`
   - `ADMIN_CHAT_ID` = `8325031590`
   - `ORDER_CHANNEL_ID` = `-1003810203175`
   - `TG_LION_API_KEY` = `your_tglion_api_key`
   - `TG_LION_YOUR_ID` = `your_tglion_user_id`
   - `AITOOLIFY_API_KEY` = `your_versenauto_api_key`
   - `BRAND_NAME` = `TG Digital Market`
   - `PROFIT_MARGIN_PERCENT` = `150`
   - `AI_PROFIT_MARGIN_PERCENT` = `75`
   - `BANK_ACCOUNT_NAME` = `VY SOPHAI`
   - `ABA_ACCOUNT_ID` = `016 159 237`
6. Click **Create Web Service**.
   - Render will automatically clone your GitHub repository, install packages, and launch `src/bot.js`.
   - The built-in health-check server will open port `3000` and respond to `https://your-bot.onrender.com/health` with `{"status":"online"}`.

> **💡 Free Tier 24/7 Tip:** To prevent Render's free tier from sleeping after 15 minutes of inactivity, create a free account at [cron-job.org](https://cron-job.org) or [uptimerobot.com](https://uptimerobot.com) and add your Render URL (`https://your-app-name.onrender.com/health`) with a 5-minute ping interval.

---

### Step 3: Alternative Cloud Hosting Options

If you prefer other platforms, this bot works out of the box on:
- **[Railway.app](https://railway.app):** Click "New Project" ➜ "Deploy from GitHub repo" ➜ Add Variables.
- **[Koyeb.com](https://koyeb.com):** Create App ➜ GitHub ➜ Build `npm install`, Run `npm start`.
- **VPS / Ubuntu (DigitalOcean, Hetzner, AWS):**
  ```bash
  git clone https://github.com/YOUR_USERNAME/bot-digital-marketing.git
  cd bot-digital-marketing
  npm install
  cp .env.example .env && nano .env
  npm install -g pm2
  pm2 start src/bot.js --name tg-bot
  pm2 save
  pm2 startup
  ```

---

## 🔄 How to Update Your Code in the Future

Whenever you edit files or add new features, updating your live hosted bot takes just 3 simple Git commands:

```bash
# 1. Stage all your changed files
git add .

# 2. Commit the changes with a short note
git commit -m "Update products and pricing"

# 3. Push to GitHub
git push origin main
```

**What happens next?**
- GitHub receives your new code.
- Render / Railway automatically detects the push, runs `npm install`, and deploys the new version within 60 seconds.
- **Zero manual restarts needed!**

To pause customer interactions before an update, open `/admin` and turn **Maintenance** ON. Non-admin users in private chats will see a temporary maintenance notice while admins can still use the bot controls. Turn it OFF after the deployment is ready. This setting is stored in SQLite, so on Railway it survives redeploys only when `data/bot.db` is on a persistent volume.

---

## 🧪 Testing

To run the automated 10-point test suite locally:
```bash
npm test
```

## 📜 License
MIT License
