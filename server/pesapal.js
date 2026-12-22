'use strict';
/**
 * PesaPal API 3.0 client (server-side only; secrets never leave the server).
 * Docs: https://developer.pesapal.com/how-to-integrate/api-30-json/api-reference
 * Flow: OAuth token -> register IPN -> SubmitOrderRequest (redirect_url)
 *       -> IPN/callback -> GetTransactionStatus (verify before unlocking).
 */
const baseUrl = () => (process.env.PESAPAL_BASE_URL || 'https://cybqa.pesapal.com/pesapalv3').replace(/\/$/, '');
const hasCreds = () => !!(process.env.PESAPAL_CONSUMER_KEY && process.env.PESAPAL_CONSUMER_SECRET);

let tokenCache = { token: null, expiresAt: 0 };
async function getToken() {
  if (tokenCache.token && Date.now() < tokenCache.expiresAt) return tokenCache.token;
  const res = await fetch(`${baseUrl()}/api/Auth/RequestToken`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({
      consumer_key: process.env.PESAPAL_CONSUMER_KEY,
      consumer_secret: process.env.PESAPAL_CONSUMER_SECRET,
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.token) throw new Error(`PesaPal auth failed (${res.status}): ${data.error?.message || 'no token'}`);
  tokenCache = { token: data.token, expiresAt: Date.now() + 4 * 60 * 1000 }; // tokens live ~5 min
  return data.token;
}
async function api(path, options = {}) {
  const token = await getToken();
  const res = await fetch(`${baseUrl()}${path}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', Accept: 'application/json', Authorization: `Bearer ${token}`, ...(options.headers || {}) },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`PesaPal ${path} failed (${res.status}): ${data.error?.message || JSON.stringify(data).slice(0, 200)}`);
  return data;
}
let ipnIdCache = null;
async function getIpnId(appBaseUrl) {
  if (process.env.PESAPAL_IPN_ID) return process.env.PESAPAL_IPN_ID;
  if (ipnIdCache) return ipnIdCache;
  const data = await api('/api/URLSetup/RegisterIPN', {
    method: 'POST',
    body: JSON.stringify({ url: `${appBaseUrl}/api/payments/pesapal/ipn`, ipn_notification_type: 'POST' }),
  });
  ipnIdCache = data.ipn_id;
  return ipnIdCache;
}
async function submitOrder({ reference, amount, currency, description, callbackUrl, ipnId, email, name }) {
  const [first, ...rest] = String(name || 'Student').split(' ');
  return api('/api/Transactions/SubmitOrderRequest', {
    method: 'POST',
    body: JSON.stringify({
      id: reference, currency, amount, description,
      callback_url: callbackUrl, notification_id: ipnId,
      billing_address: { email_address: email, first_name: first, last_name: rest.join(' ') || first },
    }),
  }); // -> { order_tracking_id, merchant_reference, redirect_url, error, status }
}
async function getTransactionStatus(orderTrackingId) {
  return api(`/api/Transactions/GetTransactionStatus?orderTrackingId=${encodeURIComponent(orderTrackingId)}`);
  // -> { payment_status_description: 'Completed'|'Failed'|'Invalid'|'Reversed', merchant_reference, amount, ... }
}
module.exports = { hasCreds, getToken, getIpnId, submitOrder, getTransactionStatus };
