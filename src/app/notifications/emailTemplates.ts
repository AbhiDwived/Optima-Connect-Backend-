import { emailShell, TOKENS } from '../utils/emailLayout';

type EmailTemplate = { subject: string; html: string };

const otpBody = (otp: string): string => `
  <p style="margin:0 0 22px;">Use the One-Time Password below to complete your verification on Optima Connect.</p>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
    <tr>
      <td align="center" style="padding:0 0 22px;">
        <span style="display:inline-block;font-size:32px;font-weight:700;letter-spacing:10px;color:${TOKENS.brand};background:${TOKENS.brandTint};padding:16px 20px;border-radius:8px;">${otp}</span>
      </td>
    </tr>
  </table>
  <p style="margin:0 0 4px;font-size:13px;color:${TOKENS.muted};">This code is valid for <strong>30 minutes</strong>.</p>
  <p style="margin:0;font-size:13px;color:${TOKENS.muted};">If you didn't request this, you can safely ignore this email.</p>
`;

const renderEmailTemplate = (templateId: string, variables: Record<string, string>): EmailTemplate => {
  switch (templateId) {
    case 'auth.signup-otp':
    case 'auth.resend-otp':
      return {
        subject: 'Your Optima Connect verification OTP',
        html: emailShell(otpBody(variables.otp), { eyebrow: 'Account Security', title: 'Verify your account' }),
      };
    default:
      throw new Error(`No email template registered for "${templateId}"`);
  }
};

export { renderEmailTemplate };
