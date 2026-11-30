import crypto from 'crypto';
import { config } from '../config/config.js';

function normalizePaywayKey(value) {
  if (!value) {
    return null;
  }

  return value
    .replace(/-----BEGIN [A-Z ]+-----/g, '-----BEGIN PUBLIC KEY-----')
    .replace(/-----END [A-Z ]+-----/g, '-----END PUBLIC KEY-----')
    .replace(/\\n/g, '\n')
    .trim();
}

export function getPaywayConfig() {
  return {
    merchantId: process.env.PAYWAY_MERCHANT_ID || '',
    apiKey: process.env.PAYWAY_API_KEY || '',
    publicKey: normalizePaywayKey(process.env.PAYWAY_PUBLIC_KEY || process.env.PAYWAY_RSA_PUBLIC_KEY || ''),
    privateKey: normalizePaywayKey(process.env.PAYWAY_PRIVATE_KEY || process.env.PAYWAY_RSA_PRIVATE_KEY || ''),
    apiUrl: process.env.PAYWAY_API_URL || 'https://checkout-sandbox.payway.com.kh/api/payment-gateway/v1/payments/purchase',
  };
}

export function signPaywayPayload(payload) {
  const { privateKey } = getPaywayConfig();
  if (!privateKey) {
    throw new Error('Missing PAYWAY_PRIVATE_KEY in .env');
  }

  const raw = typeof payload === 'string' ? payload : JSON.stringify(payload, Object.keys(payload).sort());
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(raw);
  return signer.sign(privateKey, 'base64');
}

export function verifyPaywaySignature(payload, signature) {
  const { publicKey } = getPaywayConfig();
  if (!publicKey) {
    throw new Error('Missing PAYWAY_PUBLIC_KEY in .env');
  }

  const raw = typeof payload === 'string' ? payload : JSON.stringify(payload, Object.keys(payload).sort());
  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(raw);
  return verifier.verify(publicKey, signature, 'base64');
}

export function generateTransferQrLink({
  accountName,
  accountNumber,
  amount,
  note,
  size = '300x300',
}) {
  const finalAccountName = accountName || config.payment.bankAccountName;
  const finalAccountNumber = accountNumber || config.payment.abaAccountId;
  
  const payload = [
    'ABA',
    finalAccountName,
    finalAccountNumber,
    Number(amount || 0).toFixed(2),
    note || 'Top-up',
  ].join('|');

  return `https://api.qrserver.com/v1/create-qr-code/?size=${encodeURIComponent(size)}&data=${encodeURIComponent(payload)}`;
}

export function buildPaywayPaymentData({
  merchantId,
  amount,
  ref,
  note,
  redirectUrl,
}) {
  const paywayConfig = getPaywayConfig();
  const finalMerchantId = merchantId || paywayConfig.merchantId;
  const finalAmount = Number(amount || 0).toFixed(2);
  const finalRef = ref || `TOPUP-${Date.now()}`;
  const finalNote = note || 'Wallet Top-up';

  if (!finalMerchantId) {
    throw new Error('Missing PAYWAY_MERCHANT_ID in .env');
  }

  const params = new URLSearchParams({
    merchant_id: finalMerchantId,
    amount: finalAmount,
    ref: finalRef,
    note: finalNote,
    type: 'wallet_topup',
  });

  if (redirectUrl) {
    params.set('redirect_url', redirectUrl);
  }

  return `payway://payment?${params.toString()}`;
}

export function generatePaywayQrLink({
  merchantId,
  amount,
  ref,
  note,
  redirectUrl,
  size = '300x300',
}) {
  const data = buildPaywayPaymentData({ merchantId, amount, ref, note, redirectUrl });
  return `https://api.qrserver.com/v1/create-qr-code/?size=${encodeURIComponent(size)}&data=${encodeURIComponent(data)}`;
}

export async function createPaywayTransaction({
  reqId,
  amount,
  customerName,
  email,
  phone,
  merchantId,
  apiUrl,
  extraFields = {},
}) {
  const paywayConfig = getPaywayConfig();
  const finalMerchantId = merchantId || paywayConfig.merchantId;
  const finalApiUrl = apiUrl || paywayConfig.apiUrl;

  if (!finalMerchantId) {
    throw new Error('Missing PAYWAY_MERCHANT_ID in .env');
  }

  const payload = {
    merchant_id: finalMerchantId,
    req_time: reqId,
    tran_id: reqId,
    amount: Number(amount).toFixed(2),
    customer_name: customerName || 'Customer',
    email: email || 'customer@example.com',
    phone: phone || '010000000',
    ...extraFields,
  };

  const signature = signPaywayPayload(payload);
  const formData = new URLSearchParams();
  for (const [key, value] of Object.entries({ ...payload, signature })) {
    if (value !== undefined && value !== null && value !== '') {
      formData.append(key, String(value));
    }
  }

  try {
    const response = await fetch(finalApiUrl, {
      method: 'POST',
      body: formData,
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
    });

    const text = await response.text();
    try {
      return JSON.parse(text);
    } catch {
      return { raw: text, status: response.status };
    }
  } catch (error) {
    console.error('PayWay API Error:', error);
    return { status: 'error', message: error.message };
  }
}
