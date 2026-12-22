/**
 * Live End-to-End QA Suite for Pulse WhatsApp
 * Runs against the live Docker Compose stack (API on :4000, Evolution on :8080, Web on :5173).
 */
import crypto from 'crypto';

const API = process.env.API_URL || 'http://localhost:4000';
const WEB = process.env.WEB_URL || 'http://localhost:5173';
const EVO = process.env.EVO_URL || 'http://localhost:8080';
const ADMIN_EMAIL = process.env.SEED_ADMIN_EMAIL || 'admin@pulsewhatsapp.local';
const ADMIN_PASSWORD = process.env.SEED_ADMIN_PASSWORD || 'ChangeMe123!';

const results = [];
let token = '';

function record(name, pass, detail = '') {
  results.push({ name, pass, detail });
  console.log(`${pass ? '✅ PASS' : '❌ FAIL'} | ${name}${detail ? ` — ${detail}` : ''}`);
  if (!pass) process.exitCode = 1;
}

async function req(path, opts = {}) {
  const headers = { 'Content-Type': 'application/json', ...(opts.headers || {}) };
  if (token && !opts.noAuth) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${API}${path}`, { ...opts, headers });
  const text = await res.text();
  let data = null;
  try { data = JSON.parse(text); } catch { data = text; }
  return { status: res.status, data, ok: res.ok };
}

function sign(secret, bodyObj, timestampOverride) {
  const rawBody = JSON.stringify(bodyObj);
  const timestamp = String(timestampOverride ?? Math.floor(Date.now() / 1000));
  const signature = crypto.createHmac('sha256', secret).update(`${timestamp}.${rawBody}`).digest('hex');
  return { rawBody, timestamp, signature };
}

async function main() {
  console.log('\n=== Pulse WhatsApp Live E2E QA ===\n');

  // 1. Health check
  const health = await req('/api/v1/health', { noAuth: true });
  record('Health check (DB + Redis + API)', health.status === 200 && health.data?.status === 'ok', JSON.stringify(health.data?.checks));

  // 2. Web dashboard reachable
  const webRes = await fetch(WEB);
  const webHtml = await webRes.text();
  record('Web dashboard serves SPA on :5173', webRes.status === 200 && webHtml.includes('Pulse WhatsApp'), `HTTP ${webRes.status}`);

  // 3. Evolution API reachable
  const evoRes = await fetch(EVO);
  record('Evolution API reachable on :8080', evoRes.status < 500, `HTTP ${evoRes.status}`);

  // 4. Auth checks (bad password rejected, valid login succeeds)
  const badLogin = await req('/api/v1/auth/login', {
    method: 'POST', noAuth: true, body: JSON.stringify({ email: ADMIN_EMAIL, password: 'wrongpassword' }),
  });
  record('Auth rejects wrong password (401)', badLogin.status === 401);

  const login = await req('/api/v1/auth/login', {
    method: 'POST', noAuth: true, body: JSON.stringify({ email: ADMIN_EMAIL, password: ADMIN_PASSWORD }),
  });
  record('Admin login succeeds (JWT returned)', login.status === 200 && Boolean(login.data?.token));
  token = login.data.token;

  const me = await req('/api/v1/auth/me');
  record('/auth/me returns authenticated admin', me.status === 200 && me.data?.user?.role === 'admin', me.data?.user?.email);

  // 5. Create a fresh sandbox QA site with generated API key & HMAC secret
  const qaDomain = `qa-sandbox-${Date.now()}.local`;
  const siteCreate = await req('/api/v1/sites', {
    method: 'POST',
    body: JSON.stringify({
      name: 'QA Sandbox Store',
      domain: qaDomain,
      integrationMode: 'push',
      abandonmentMinutes: 1,
      allowedStartHour: 0,
      allowedEndHour: 24,
      timezone: 'Asia/Kolkata',
      maxDiscountPercent: 10,
      sandboxMode: true,
      brandVoice: 'Friendly D2C test store',
      productSummary: 'Cotton Kurtas priced ₹1,499',
      deliveryPolicy: '3-5 business days across India',
      returnPolicy: '7-day easy returns',
      paymentPolicy: 'UPI, Cards, and COD available',
    }),
  });
  record('Create QA sandbox site', siteCreate.status === 201 && Boolean(siteCreate.data?.credentials?.apiKey), qaDomain);
  const site = siteCreate.data.site;
  const { apiKey, webhookSecret } = siteCreate.data.credentials;

  // Link demo WhatsApp account to QA site
  const accs = await req('/api/v1/accounts');
  const demoAcc = accs.data.accounts[0];
  record('Seeded WhatsApp account exists', Boolean(demoAcc), demoAcc?.name);
  await req(`/api/v1/sites/${site.id}`, {
    method: 'PATCH',
    body: JSON.stringify({ whatsappAccountId: demoAcc.id }),
  });

  // 6. Security failure checks: bad signature, expired timestamp (replay), invalid phone
  const sampleCart = {
    externalCartId: 'qa-cart-001',
    customerName: 'Aarav QA',
    phone: '9876543210',
    items: [{ name: 'Organic Cotton Kurta', quantity: 1, price: 1499 }],
    cartTotal: 1499,
    currency: 'INR',
    recoveryUrl: 'https://qa.example.com/cart/qa-cart-001',
    whatsappConsent: true,
  };

  const badSig = sign(webhookSecret, sampleCart);
  const badSigRes = await fetch(`${API}/api/v1/ingest/cart`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-API-Key': apiKey, 'X-Timestamp': badSig.timestamp, 'X-Signature': 'deadbeef0000' },
    body: badSig.rawBody,
  });
  record('Push API rejects bad HMAC signature (401)', badSigRes.status === 401);

  const replaySig = sign(webhookSecret, sampleCart, Math.floor(Date.now() / 1000) - 600);
  const replayRes = await fetch(`${API}/api/v1/ingest/cart`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-API-Key': apiKey, 'X-Timestamp': replaySig.timestamp, 'X-Signature': replaySig.signature },
    body: replaySig.rawBody,
  });
  record('Push API rejects replayed timestamp >5m (401)', replayRes.status === 401);

  const invalidPhoneCart = { ...sampleCart, externalCartId: 'qa-cart-badphone', phone: '12345' };
  const badPhoneSig = sign(webhookSecret, invalidPhoneCart);
  const badPhoneRes = await fetch(`${API}/api/v1/ingest/cart`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-API-Key': apiKey, 'X-Timestamp': badPhoneSig.timestamp, 'X-Signature': badPhoneSig.signature },
    body: badPhoneSig.rawBody,
  });
  record('Push API rejects invalid phone number (400)', badPhoneRes.status === 400);

  // 7. Happy path: valid signed cart arrives
  const validSig = sign(webhookSecret, sampleCart);
  const ingestRes = await fetch(`${API}/api/v1/ingest/cart`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-API-Key': apiKey, 'X-Timestamp': validSig.timestamp, 'X-Signature': validSig.signature },
    body: validSig.rawBody,
  });
  const ingestData = await ingestRes.json();
  record('Valid signed cart ingested (201)', ingestRes.status === 201 && ingestData.status === 'active', ingestData.cartId);

  // 8. Inbound webhook + duplicate webhook deduplication
  const evoMsg = {
    event: 'messages.upsert',
    instance: demoAcc.evolutionInstanceName,
    data: {
      key: { remoteJid: '919876543210@s.whatsapp.net', fromMe: false, id: `QA_MSG_${Date.now()}` },
      pushName: 'Aarav QA',
      message: { conversation: 'Hi, is COD available?' },
      messageTimestamp: Math.floor(Date.now() / 1000),
    },
  };
  const wh1 = await req('/api/v1/webhooks/evolution', { method: 'POST', noAuth: true, body: JSON.stringify(evoMsg) });
  const wh2 = await req('/api/v1/webhooks/evolution', { method: 'POST', noAuth: true, body: JSON.stringify(evoMsg) });
  record('Evolution webhook processed inbound message', wh1.status === 200 && wh1.data?.results?.[0]?.handled === true);
  record('Duplicate Evolution webhook safely ignored', wh2.status === 200 && wh2.data?.results?.[0]?.duplicate === true);

  // 9. Human handoff trigger (fresh phone so it tests explicit keyword rule independently)
  const handoffPhone = '919876543212';
  const handoffMsg = {
    event: 'messages.upsert',
    instance: demoAcc.evolutionInstanceName,
    data: {
      key: { remoteJid: `${handoffPhone}@s.whatsapp.net`, fromMe: false, id: `QA_HANDOFF_${Date.now()}` },
      pushName: 'Handoff QA',
      message: { conversation: 'Can I talk to a human please?' },
      messageTimestamp: Math.floor(Date.now() / 1000),
    },
  };
  const whHandoff = await req('/api/v1/webhooks/evolution', { method: 'POST', noAuth: true, body: JSON.stringify(handoffMsg) });
  record('Human handoff triggered on customer request', whHandoff.status === 200 && whHandoff.data?.results?.[0]?.action === 'handoff');

  // Verify conversation in inbox shows owner=human
  const convs = await req('/api/v1/conversations');
  const qaConv = (convs.data?.conversations || []).find((c) => c.phone === `+${handoffPhone}`);
  record('Inbox shows handed-off conversation owner=human', Boolean(qaConv) && qaConv.owner === 'human');

  // Human reply from inbox
  if (qaConv) {
    const hReply = await req(`/api/v1/conversations/${qaConv.id}/reply`, {
      method: 'POST',
      body: JSON.stringify({ body: 'Hi Aarav, human agent here — COD is available!' }),
    });
    record('Human agent reply stored in inbox (sandbox)', hReply.status === 201 && hReply.data?.message?.senderType === 'human');

    // Hand back to AI
    const hb = await req(`/api/v1/conversations/${qaConv.id}/handback`, { method: 'POST' });
    record('Hand back conversation to AI works', hb.status === 200 && hb.data?.conversation?.owner === 'ai');
  }

  // 10. Order completion stops recovery
  const orderBody = { externalCartId: 'qa-cart-001', externalOrderId: 'QA-ORD-001', orderTotal: 1499 };
  const orderSig = sign(webhookSecret, orderBody);
  const orderRes = await fetch(`${API}/api/v1/ingest/order-complete`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-API-Key': apiKey, 'X-Timestamp': orderSig.timestamp, 'X-Signature': orderSig.signature },
    body: orderSig.rawBody,
  });
  const orderData = await orderRes.json();
  record('Order complete marks cart recovered', orderRes.status === 200 && orderData.recoveredCarts === 1);

  // 11. Opt-out stops future messaging permanently for that site
  const optOutMsg = {
    event: 'messages.upsert',
    instance: demoAcc.evolutionInstanceName,
    data: {
      key: { remoteJid: '919876543211@s.whatsapp.net', fromMe: false, id: `QA_OPTOUT_${Date.now()}` },
      pushName: 'Opt Out User',
      message: { conversation: 'STOP' },
      messageTimestamp: Math.floor(Date.now() / 1000),
    },
  };
  const whOpt = await req('/api/v1/webhooks/evolution', { method: 'POST', noAuth: true, body: JSON.stringify(optOutMsg) });
  record('Opt-out keyword recorded instantly', whOpt.status === 200 && whOpt.data?.results?.[0]?.action === 'opt_out');

  // 12. Analytics endpoint returns real aggregated metrics
  const analytics = await req('/api/v1/analytics');
  record('Analytics returns real recovered revenue', analytics.status === 200 && analytics.data?.summary?.cartsRecovered >= 1, `recovered=${analytics.data?.summary?.cartsRecovered}, rev=₹${analytics.data?.summary?.recoveredRevenue}`);

  // 13. Privacy: delete customer data per site
  const delCust = await req(`/api/v1/sites/${site.id}/customers/9876543210`, { method: 'DELETE' });
  record('Customer data deletion per site works', delCust.status === 200 && delCust.data?.deleted === true);

  // 14. Clean up QA site
  const delSite = await req(`/api/v1/sites/${site.id}`, { method: 'DELETE' });
  record('Cleanup QA sandbox site', delSite.status === 200 && delSite.data?.deleted === true);

  // 15. Clean up opt-out test record on demo site if any
  await req(`/api/v1/sites/${(await req('/api/v1/sites')).data.sites[0].id}/customers/9876543211`, { method: 'DELETE' }).catch(() => {});

  const passed = results.filter((r) => r.pass).length;
  console.log(`\n=== SUMMARY: ${passed} / ${results.length} passed ===\n`);
}

main().catch((err) => {
  console.error('QA script crashed:', err);
  process.exit(1);
});
