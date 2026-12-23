/**
 * Shared branded HTML shell for all transactional emails.
 * Uses inline styles because Gmail/Outlook strip <style> blocks and modern CSS.
 */
const baseLayout = ({ title, preheader, bodyHtml }) => `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${title}</title>
</head>
<body style="margin:0; padding:0; background-color:#f4f4f5; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; color:#18181b;">
  <!-- Hidden preview text shown in inbox snippets -->
  <div style="display:none; max-height:0; overflow:hidden; opacity:0;">
    ${preheader}
  </div>

  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f4f4f5; padding:40px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px; background-color:#ffffff; border-radius:12px; border:1px solid #e4e4e7; overflow:hidden;">
          <!-- Header -->
          <tr>
            <td style="background-color:#0f172a; padding:24px 32px; text-align:left;">
              <span style="color:#ffffff; font-size:18px; font-weight:700; letter-spacing:0.3px;">
                CustomAuthSystem
              </span>
            </td>
          </tr>

          <!-- Content -->
          <tr>
            <td style="padding:32px;">
              ${bodyHtml}
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="background-color:#fafafa; padding:20px 32px; border-top:1px solid #e4e4e7; font-size:12px; color:#71717a; line-height:1.5;">
              If you didn't request this email, you can safely ignore it.<br />
              For security, never share this link with anyone.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
`;

/**
 * Reusable primary CTA button + plain fallback link.
 */
const actionBlock = (label, url) => `
  <table role="presentation" cellspacing="0" cellpadding="0" style="margin:24px 0;">
    <tr>
      <td style="border-radius:8px; background-color:#2563eb;">
        <a href="${url}" target="_blank" style="display:inline-block; padding:12px 24px; font-size:15px; font-weight:600; color:#ffffff; text-decoration:none; border-radius:8px;">
          ${label}
        </a>
      </td>
    </tr>
  </table>
  <p style="margin:16px 0 0; font-size:12px; color:#71717a; line-height:1.5; word-break:break-all;">
    Button not working? Copy and paste this link into your browser:<br />
    <a href="${url}" style="color:#2563eb;">${url}</a>
  </p>
`;

export const verificationEmailTemplate = (verifyUrl) => ({
  subject: "Verify your email address",
  text: `Verify your account by opening this link (expires in 24 hours):\n${verifyUrl}`,
  html: baseLayout({
    title: "Verify your email",
    preheader: "Confirm your email address to activate your account.",
    bodyHtml: `
      <h1 style="margin:0 0 12px; font-size:22px; font-weight:700; color:#0f172a;">
        Verify your email address
      </h1>
      <p style="margin:0; font-size:15px; line-height:1.6; color:#3f3f46;">
        Thanks for signing up! Click the button below to confirm your email address. This link expires in <strong>24 hours</strong>.
      </p>
      ${actionBlock("Verify Email", verifyUrl)}
    `,
  }),
});

export const passwordResetEmailTemplate = (resetUrl) => ({
  subject: "Reset your password",
  text: `Reset your password by opening this link (expires in 15 minutes):\n${resetUrl}`,
  html: baseLayout({
    title: "Reset your password",
    preheader: "Use this secure link to reset your password (valid for 15 minutes).",
    bodyHtml: `
      <h1 style="margin:0 0 12px; font-size:22px; font-weight:700; color:#0f172a;">
        Reset your password
      </h1>
      <p style="margin:0; font-size:15px; line-height:1.6; color:#3f3f46;">
        We received a request to reset your password. Click the button below to choose a new one. This link expires in <strong>15 minutes</strong> and can only be used once.
      </p>
      ${actionBlock("Reset Password", resetUrl)}
      <p style="margin:20px 0 0; font-size:13px; color:#52525b; line-height:1.5;">
        After resetting your password, you will be automatically logged out of all active devices.
      </p>
    `,
  }),
});