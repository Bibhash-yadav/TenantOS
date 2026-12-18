
// TenantOS Email and Web Push Channels
// Brevo API is used in both development and production.
// Web Push uses VAPID keys.

let webpush;
let pushTried = false;

// Brevo email configuration
exports.emailEnabled = () =>
  Boolean(
    process.env.BREVO_API_KEY &&
    process.env.BREVO_FROM_EMAIL
  );

exports.sendEmail = async (to, subject, text, html = undefined) => {
  if (!to) {
    console.error('[email] Missing recipient.');
    return false;
  }

  if (!exports.emailEnabled()) {
    console.error('[email] Brevo configuration is missing.');
    return false;
  }

  try {
    console.log('[email] Sending through Brevo API...');
    console.log('[email] Recipient:', to);

    const response = await fetch(
      'https://api.brevo.com/v3/smtp/email',
      {
        method: 'POST',
        headers: {
          accept: 'application/json',
          'api-key': process.env.BREVO_API_KEY,
          'content-type': 'application/json'
        },
        body: JSON.stringify({
          sender: {
            name: process.env.BREVO_FROM_NAME || 'TenantOS',
            email: process.env.BREVO_FROM_EMAIL
          },
          to: [{ email: to }],
          subject,
          textContent: text || '',
          ...(html ? { htmlContent: html } : {})
        }),
        signal: AbortSignal.timeout(20000)
      }
    );

    const result = await response.json().catch(() => ({}));

    if (!response.ok) {
      console.error('[email] Brevo API failed.');
      console.error('[email] Status:', response.status);
      console.error('[email] Response:', result);
      return false;
    }

    console.log('[email] Brevo accepted the email.');
    console.log('[email] Message ID:', result.messageId || 'N/A');

    return true;
  } catch (error) {
    console.error('[email] Brevo connection failed:', error.message);
    return false;
  }
};

// Web Push Notifications
exports.pushEnabled = () =>
  Boolean(
    process.env.VAPID_PUBLIC_KEY &&
    process.env.VAPID_PRIVATE_KEY
  );

exports.sendPush = async (subscription, payload) => {
  if (!exports.pushEnabled()) {
    return { ok: false };
  }

  try {
    if (!webpush && !pushTried) {
      pushTried = true;
      webpush = require('web-push');

      webpush.setVapidDetails(
        process.env.VAPID_SUBJECT || 'mailto:admin@tenantos.local',
        process.env.VAPID_PUBLIC_KEY,
        process.env.VAPID_PRIVATE_KEY
      );
    }

    if (!webpush) {
      return { ok: false };
    }

    await webpush.sendNotification(
      subscription,
      JSON.stringify(payload)
    );

    return { ok: true };
  } catch (error) {
    console.error('[push] Notification failed:', error.message);

    return {
      ok: false,
      gone: error.statusCode === 404 || error.statusCode === 410
    };
  }
};
