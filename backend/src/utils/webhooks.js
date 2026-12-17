// Outbound integrations: Slack / Microsoft Teams incoming webhooks and generic HMAC-signed webhooks.
const crypto = require('crypto');
const { als } = require('../context');
const Webhook = require('../models/Webhook');
exports.emit = (tenantId, event, payload) => {
  if (!tenantId || typeof fetch !== 'function') return;
  als.run({ tenantId: String(tenantId) }, async () => {
    const hooks = await Webhook.find({ active: true }).select('+secret').catch(() => []);
    for (const h of hooks) {
      if (h.events?.length && !h.events.includes(event) && !h.events.includes('*')) continue;
      const text = `[TenantOS] ${event}: ${payload.title || payload.message || ''}`.trim();
      let body, headers = { 'Content-Type': 'application/json' };
      if (h.kind === 'slack') body = { text };
      else if (h.kind === 'teams') body = { '@type': 'MessageCard', '@context': 'https://schema.org/extensions', summary: text, text };
      else {
        body = { event, data: payload, at: new Date().toISOString() };
        if (h.secret) headers['X-TenantOS-Signature'] = crypto.createHmac('sha256', h.secret).update(JSON.stringify(body)).digest('hex');
      }
      try {
        const r = await fetch(h.url, { method: 'POST', headers, body: JSON.stringify(body), signal: AbortSignal.timeout(8000) });
        await Webhook.updateOne({ _id: h._id }, { lastStatus: String(r.status), lastAt: new Date() });
      } catch (e) { await Webhook.updateOne({ _id: h._id }, { lastStatus: 'error: ' + e.message.slice(0, 80), lastAt: new Date() }).catch(() => {}); }
    }
  }).catch(() => {});
};
