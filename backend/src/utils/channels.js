
// TenantOS Email and Web Push Channels
// Brevo API is used in both development and production.
// Web Push uses VAPID keys.
// All notification emails use a branded TenantOS HTML template.

let webpush;
let pushTried = false;

// ------------------------------------------------------
// EMAIL CONFIGURATION
// ------------------------------------------------------

exports.emailEnabled = () =>
  Boolean(
    process.env.BREVO_API_KEY &&
    process.env.BREVO_FROM_EMAIL
  );

// ------------------------------------------------------
// HTML ESCAPING
// ------------------------------------------------------

const escapeHtml = (value = '') =>
  String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');

// ------------------------------------------------------
// TENANTOS EMAIL TEMPLATE
// ------------------------------------------------------

const buildEmailTemplate = (subject, message) => {
  const safeSubject = escapeHtml(subject || 'Notification');
  const safeMessage = escapeHtml(message || 'You have a new notification.');

  const paragraphs = safeMessage
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map(
      (line) => `
        <p style="
          margin: 0 0 12px;
          color: #475569;
          font-size: 15px;
          line-height: 1.8;
          font-family: Arial, Helvetica, sans-serif;
        ">${line}</p>
      `
    )
    .join('');

  const appUrl = process.env.CLIENT_URL
    ? escapeHtml(process.env.CLIENT_URL.replace(/\/+$/, ''))
    : '';

  const logoUrl = process.env.TENANTOS_LOGO_URL
    ? escapeHtml(process.env.TENANTOS_LOGO_URL)
    : '';

  const supportEmail = process.env.SUPPORT_EMAIL
    ? escapeHtml(process.env.SUPPORT_EMAIL)
    : '';

  const logo = logoUrl
    ? `
      <img
        src="${logoUrl}"
        alt="TenantOS"
        width="42"
        height="42"
        style="
          display:block;
          width:42px;
          height:42px;
          object-fit:contain;
          border-radius:12px;
          margin:0 auto 10px;
        "
      />
    `
    : `
      <div style="
        width:46px;
        height:46px;
        line-height:46px;
        margin:0 auto 10px;
        border-radius:14px;
        background:#ffffff;
        color:#4f46e5;
        font-size:22px;
        font-weight:800;
        text-align:center;
        font-family:Arial,Helvetica,sans-serif;
      ">T</div>
    `;

  const button = appUrl
    ? `
      <div style="text-align:center;margin:28px 0 8px;">
        <a
          href="${appUrl}"
          target="_blank"
          style="
            display:inline-block;
            padding:14px 28px;
            background:#4f46e5;
            background-image:linear-gradient(135deg,#4f46e5,#6366f1);
            color:#ffffff;
            text-decoration:none;
            border-radius:12px;
            font-family:Arial,Helvetica,sans-serif;
            font-size:14px;
            font-weight:700;
            letter-spacing:.2px;
          "
        >Open TenantOS &rarr;</a>
      </div>
    `
    : '';

  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="color-scheme" content="light" />
  <title>${safeSubject}</title>
</head>

<body style="
  margin:0;
  padding:0;
  background:#f1f5f9;
  font-family:Arial,Helvetica,sans-serif;
  color:#0f172a;
">

  <div style="
    display:none;
    max-height:0;
    overflow:hidden;
    opacity:0;
    color:transparent;
  ">${safeSubject} - TenantOS notification</div>

  <table
    role="presentation"
    width="100%"
    cellpadding="0"
    cellspacing="0"
    border="0"
    style="background:#f1f5f9;padding:36px 12px;"
  >
    <tr>
      <td align="center">

        <table
          role="presentation"
          width="100%"
          cellpadding="0"
          cellspacing="0"
          border="0"
          style="max-width:600px;"
        >

          <!-- BRAND HEADER -->
          <tr>
            <td
              align="center"
              style="
                padding:32px 20px 30px;
                background:#312e81;
                background-image:linear-gradient(135deg,#312e81,#4338ca,#6366f1);
                border-radius:20px 20px 0 0;
              "
            >
              ${logo}

              <div style="
                color:#ffffff;
                font-size:23px;
                font-weight:800;
                letter-spacing:-.6px;
              ">TenantOS</div>

              <div style="
                color:#e0e7ff;
                font-size:12px;
                margin-top:7px;
                letter-spacing:1.4px;
                text-transform:uppercase;
              ">Smart workspace Management Platform</div>
            </td>
          </tr>

          <!-- MAIN CONTENT -->
          <tr>
            <td style="
              padding:38px 38px 32px;
              background:#ffffff;
              border-left:1px solid #e2e8f0;
              border-right:1px solid #e2e8f0;
            ">

              <div style="
                width:42px;
                height:4px;
                background:#6366f1;
                border-radius:10px;
                margin-bottom:23px;
              "></div>

              <h1 style="
                margin:0 0 22px;
                color:#0f172a;
                font-size:25px;
                line-height:1.35;
                font-weight:800;
                letter-spacing:-.6px;
              ">${safeSubject}</h1>

              <div style="
                color:#475569;
                font-size:15px;
                line-height:1.8;
              ">
                ${paragraphs}
              </div>

              ${button}

              <div style="
                height:1px;
                background:#e2e8f0;
                margin:30px 0 20px;
              "></div>

              <p style="
                margin:0;
                color:#64748b;
                font-size:13px;
                line-height:1.7;
              ">
                This is an automated notification from TenantOS.
                Please do not reply directly to this email.
              </p>

              ${
                supportEmail
                  ? `
                    <p style="
                      margin:12px 0 0;
                      color:#64748b;
                      font-size:13px;
                      line-height:1.7;
                    ">
                      Need help?
                      <a
                        href="mailto:${supportEmail}"
                        style="color:#4f46e5;text-decoration:none;font-weight:700;"
                      >Contact support</a>
                    </p>
                  `
                  : ''
              }

            </td>
          </tr>

          <!-- FOOTER -->
          <tr>
            <td
              align="center"
              style="
                padding:23px 20px;
                background:#f8fafc;
                border:1px solid #e2e8f0;
                border-top:0;
                border-radius:0 0 20px 20px;
              "
            >
              <p style="
                margin:0 0 7px;
                color:#64748b;
                font-size:12px;
                line-height:1.6;
              ">
                Powered by <strong style="color:#4338ca;">TenantOS</strong>
              </p>

              <p style="
                margin:0;
                color:#94a3b8;
                font-size:11px;
              ">
                &copy; ${new Date().getFullYear()} TenantOS. All rights reserved.
              </p>
            </td>
          </tr>

        </table>

      </td>
    </tr>
  </table>

</body>
</html>
  `;
};

// ------------------------------------------------------
// SEND EMAIL THROUGH BREVO
// ------------------------------------------------------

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
    const emailHtml = html || buildEmailTemplate(subject, text);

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
          subject: String(subject || 'TenantOS Notification'),
          textContent: String(text || ''),
          htmlContent: emailHtml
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

// ------------------------------------------------------
// WEB PUSH NOTIFICATIONS
// ------------------------------------------------------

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
