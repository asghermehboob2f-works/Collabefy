function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function buildPasswordResetEmail(params: {
  creatorName: string;
  resetUrl: string;
  expiresMinutes?: number;
}): { subject: string; text: string; html: string } {
  const name = escapeHtml(params.creatorName || "Creator");
  const safeUrl = escapeHtml(params.resetUrl);
  const expires = params.expiresMinutes ?? 60;

  const subject = "Reset your Collabefy password";

  const text = [
    `Hi ${params.creatorName || "Creator"},`,
    "",
    "We received a request to reset the password for your Collabefy account.",
    "",
    `Reset your password using the link below (valid for ${expires} minutes):`,
    params.resetUrl,
    "",
    "If you did not request a password reset, you can safely ignore this email—your password will remain unchanged.",
    "",
    "— The Collabefy Security Team",
  ].join("\n");

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${subject}</title>
</head>
<body style="margin:0;padding:0;background-color:#09090b;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#f4f4f5;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#09090b;padding:36px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background-color:#111114;border:1px solid #27272a;border-radius:16px;overflow:hidden;">
          <tr>
            <td style="padding:28px 32px 20px;border-bottom:1px solid #27272a;">
              <span style="display:inline-block;font-size:18px;font-weight:700;letter-spacing:-0.02em;color:#ffffff;">Collabefy</span>
              <span style="display:inline-block;margin-left:8px;padding:2px 8px;border-radius:999px;background-color:rgba(190,242,100,0.12);border:1px solid rgba(190,242,100,0.3);color:#bef264;font-size:11px;font-family:monospace;text-transform:uppercase;letter-spacing:0.06em;">Account Security</span>
            </td>
          </tr>
          <tr>
            <td style="padding:32px;">
              <h1 style="margin:0 0 12px;font-size:22px;font-weight:700;color:#ffffff;line-height:1.3;">
                Password Reset Request
              </h1>
              <p style="margin:0 0 18px;font-size:14px;line-height:1.6;color:#a1a1aa;">
                Hi <strong style="color:#f4f4f5;">${name}</strong>,
              </p>
              <p style="margin:0 0 24px;font-size:14px;line-height:1.6;color:#a1a1aa;">
                We received a request to reset the password for your Collabefy account. Click the button below to choose a new password. This link expires in <strong style="color:#f4f4f5;">${expires} minutes</strong>.
              </p>

              <table role="presentation" cellspacing="0" cellpadding="0" style="margin:0 0 26px;">
                <tr>
                  <td align="center" style="border-radius:10px;background-color:#bef264;">
                    <a href="${safeUrl}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:13px 26px;font-size:14px;font-weight:700;color:#09090b;text-decoration:none;border-radius:10px;">
                      Reset Your Password
                    </a>
                  </td>
                </tr>
              </table>

              <p style="margin:0 0 8px;font-size:12px;color:#71717a;">
                If the button doesn&apos;t work, copy and paste this link into your browser:
              </p>
              <p style="margin:0 0 24px;padding:10px 12px;background-color:#18181b;border:1px solid #27272a;border-radius:8px;font-size:12px;font-family:monospace;color:#bef264;word-break:break-all;">
                ${safeUrl}
              </p>

              <div style="padding-top:20px;border-top:1px solid #27272a;font-size:12px;line-height:1.6;color:#71717a;">
                If you didn&apos;t request a password reset, you can safely ignore this email. Your password will remain unchanged.
              </div>
            </td>
          </tr>
          <tr>
            <td style="padding:18px 32px;background-color:#0d0d10;border-top:1px solid #27272a;font-size:11px;color:#52525b;text-align:center;">
              &copy; ${new Date().getFullYear()} Collabefy. Automated security notification — please do not reply directly.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  return { subject, text, html };
}

export function buildPasswordChangedEmail(params: {
  creatorName: string;
}): { subject: string; text: string; html: string } {
  const name = escapeHtml(params.creatorName || "Creator");
  const subject = "Your Collabefy password was changed";

  const text = [
    `Hi ${params.creatorName || "Creator"},`,
    "",
    "This is a confirmation that your Collabefy account password was just updated.",
    "All previous active sessions have been signed out for your security.",
    "",
    "If you did not make this change, please contact Collabefy Support immediately.",
    "",
    "— The Collabefy Security Team",
  ].join("\n");

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${subject}</title>
</head>
<body style="margin:0;padding:0;background-color:#09090b;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#f4f4f5;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#09090b;padding:36px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background-color:#111114;border:1px solid #27272a;border-radius:16px;overflow:hidden;">
          <tr>
            <td style="padding:28px 32px 20px;border-bottom:1px solid #27272a;">
              <span style="display:inline-block;font-size:18px;font-weight:700;color:#ffffff;">Collabefy</span>
              <span style="display:inline-block;margin-left:8px;padding:2px 8px;border-radius:999px;background-color:rgba(16,185,129,0.12);border:1px solid rgba(16,185,129,0.3);color:#34d399;font-size:11px;font-family:monospace;text-transform:uppercase;">Security Alert</span>
            </td>
          </tr>
          <tr>
            <td style="padding:32px;">
              <h1 style="margin:0 0 12px;font-size:20px;font-weight:700;color:#ffffff;">
                Password Successfully Updated
              </h1>
              <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#a1a1aa;">
                Hi <strong style="color:#f4f4f5;">${name}</strong>, your Collabefy password was just changed and previous active sessions were revoked.
              </p>
              <p style="margin:0;font-size:13px;line-height:1.6;color:#71717a;">
                If you did not perform this change, please contact our support team immediately.
              </p>
            </td>
          </tr>
          <tr>
            <td style="padding:18px 32px;background-color:#0d0d10;border-top:1px solid #27272a;font-size:11px;color:#52525b;text-align:center;">
              &copy; ${new Date().getFullYear()} Collabefy. Automated security notification.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  return { subject, text, html };
}
