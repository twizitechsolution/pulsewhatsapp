import crypto from 'crypto';
import { describe, expect, it, vi } from 'vitest';
import {
  CloudApiProvider,
  EvolutionProvider,
  parseEvolutionWebhook,
  parseMetaWebhook,
  verifyMetaWebhookChallenge,
  verifyMetaWebhookSignature,
} from './index';

describe('Evolution webhook parser', () => {
  it('parses incoming customer text message', () => {
    const payload = {
      event: 'messages.upsert',
      instance: 'pulse-demo',
      data: {
        key: { remoteJid: '919876543210@s.whatsapp.net', fromMe: false, id: 'MSG123' },
        pushName: 'Priya',
        message: { conversation: 'Is COD available?' },
        messageTimestamp: 1700000000,
      },
    };
    const res = parseEvolutionWebhook(payload);
    expect(res.messages).toHaveLength(1);
    expect(res.messages[0].fromPhone).toBe('+919876543210');
    expect(res.messages[0].body).toBe('Is COD available?');
    expect(res.messages[0].senderName).toBe('Priya');
  });

  it('ignores group chats and status broadcasts', () => {
    const res = parseEvolutionWebhook({
      event: 'messages.upsert',
      instance: 'pulse-demo',
      data: [
        { key: { remoteJid: '12345@g.us', fromMe: false, id: 'G1' }, message: { conversation: 'hi' } },
        { key: { remoteJid: 'status@broadcast', fromMe: false, id: 'S1' }, message: { conversation: 'status' } },
      ],
    });
    expect(res.messages).toHaveLength(0);
  });

  it('parses connection.update events', () => {
    const res = parseEvolutionWebhook({
      event: 'connection.update',
      instance: 'pulse-demo',
      data: { state: 'open', ownerJid: '919876543210@s.whatsapp.net' },
    });
    expect(res.connectionEvent?.state).toBe('open');
    expect(res.connectionEvent?.phoneNumber).toBe('+919876543210');
  });

  it('checks whether a phone number exists on WhatsApp', async () => {
    const provider = new EvolutionProvider({
      id: 'evo-1',
      name: 'Demo Evo',
      provider: 'evolution',
      evolutionInstanceName: 'pulse-main',
      evolutionApiUrl: 'http://evolution-api:8080',
      evolutionApiKey: 'test-key',
    });

    const mockFetch = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        text: async () => JSON.stringify([{ exists: true, jid: '919876543210@s.whatsapp.net' }]),
      } as any)
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        text: async () => JSON.stringify([{ exists: false, jid: null }]),
      } as any)
      .mockResolvedValueOnce({
        ok: false,
        status: 500,
        text: async () => JSON.stringify({ error: 'Server error' }),
      } as any);

    const valid = await provider.checkNumberExists('+919876543210');
    expect(valid).toMatchObject({ checked: true, exists: true, jid: '919876543210@s.whatsapp.net' });

    const invalid = await provider.checkNumberExists('919876543211');
    expect(invalid).toMatchObject({ checked: true, exists: false });

    const failedOpen = await provider.checkNumberExists('919876543212');
    expect(failedOpen).toMatchObject({ checked: false, exists: true });

    mockFetch.mockRestore();
  });
});

describe('Meta Cloud API contract tests (not verified live)', () => {
  it('verifies GET webhook challenge handshake', () => {
    expect(verifyMetaWebhookChallenge('subscribe', 'my_token', 'challenge_abc', 'my_token')).toEqual({
      valid: true,
      challenge: 'challenge_abc',
    });
    expect(verifyMetaWebhookChallenge('subscribe', 'wrong', 'challenge_abc', 'my_token').valid).toBe(false);
  });

  it('verifies X-Hub-Signature-256 HMAC header', () => {
    const raw = JSON.stringify({ object: 'whatsapp_business_account' });
    const secret = 'meta_app_secret';
    const sig = 'sha256=' + crypto.createHmac('sha256', secret).update(raw).digest('hex');
    expect(verifyMetaWebhookSignature(raw, sig, secret)).toBe(true);
    expect(verifyMetaWebhookSignature(raw, 'sha256=bad', secret)).toBe(false);
  });

  it('parses incoming Meta webhook message', () => {
    const payload = {
      object: 'whatsapp_business_account',
      entry: [
        {
          changes: [
            {
              value: {
                metadata: { phone_number_id: '100200300' },
                contacts: [{ wa_id: '919876543210', profile: { name: 'Rohan' } }],
                messages: [
                  {
                    id: 'wamid.123',
                    from: '919876543210',
                    timestamp: '1700000000',
                    text: { body: 'When will it deliver?' },
                  },
                ],
              },
            },
          ],
        },
      ],
    };
    const msgs = parseMetaWebhook(payload);
    expect(msgs).toHaveLength(1);
    expect(msgs[0].provider).toBe('cloud_api');
    expect(msgs[0].fromPhone).toBe('+919876543210');
    expect(msgs[0].senderName).toBe('Rohan');
    expect(msgs[0].body).toBe('When will it deliver?');
  });

  it('builds valid template payload when calling Graph API', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({ messages: [{ id: 'wamid.out.1' }] }),
    } as any);

    const provider = new CloudApiProvider({
      id: 'acc-1',
      name: 'Meta Prod',
      provider: 'cloud_api',
      metaPhoneNumberId: '100200300',
      metaAccessToken: 'EAAG_test_token',
      metaGraphVersion: 'v21.0',
    });

    const res = await provider.sendTemplate({
      to: '+919876543210',
      templateName: 'abandoned_cart_reminder_1',
      languageCode: 'en',
      bodyParams: ['Aarav', 'Cotton Kurta', 'https://shop.test/c/1'],
    });

    expect(res.success).toBe(true);
    expect(res.providerMessageId).toBe('wamid.out.1');
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toContain('graph.facebook.com/v21.0/100200300/messages');
    const sentBody = JSON.parse(String(init.body));
    expect(sentBody.type).toBe('template');
    expect(sentBody.template.name).toBe('abandoned_cart_reminder_1');
    fetchMock.mockRestore();
  });
});
