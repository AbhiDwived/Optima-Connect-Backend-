import config from '../config';

export const TOKENS = {
	brand: '#F85606',
	brandTint: '#FFF1E8',
	ink: '#221D19',
	muted: '#7A7168',
	pageBg: '#F7F4F1',
	card: '#FFFFFF',
	hairline: '#EAE3DC',
	success: '#2E7D4F',
	successTint: '#EAF5EE',
	danger: '#C4432B',
	dangerTint: '#FBEAE6',
	pending: '#B8873A',
	pendingTint: '#FBF2E3',
};

const FONT_STACK = "Segoe UI, 'Helvetica Neue', Arial, sans-serif";

type EmailShellOptions = {
	eyebrow?: string;
	title?: string;
};

export const emailShell = (bodyHtml: string, { eyebrow, title }: EmailShellOptions = {}): string => `
<!doctype html>
<html>
  <body style="margin:0;padding:0;background:${TOKENS.pageBg};font-family:${FONT_STACK};">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${TOKENS.pageBg};padding:40px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:${TOKENS.card};border-radius:10px;overflow:hidden;border:1px solid ${TOKENS.hairline};">
            <tr>
              <td style="background:${TOKENS.brand};padding:22px 32px;">
                <img src="${config.domain_url}/logo.png" alt="Optima Connect" height="26" style="display:block;border:0;" />
              </td>
            </tr>
            <tr>
              <td style="padding:36px 32px 4px;">
                ${eyebrow ? `<p style="margin:0 0 10px;font-size:11px;font-weight:700;letter-spacing:1.5px;text-transform:uppercase;color:${TOKENS.brand};">${eyebrow}</p>` : ''}
                ${title ? `<h1 style="margin:0 0 18px;font-size:21px;line-height:1.3;color:${TOKENS.ink};">${title}</h1>` : ''}
              </td>
            </tr>
            <tr>
              <td style="padding:0 32px 36px;color:${TOKENS.ink};font-size:14px;line-height:1.65;">
                ${bodyHtml}
              </td>
            </tr>
            <tr>
              <td style="padding:20px 32px;background:${TOKENS.pageBg};border-top:1px solid ${TOKENS.hairline};text-align:center;">
                <p style="margin:0;font-size:12px;color:${TOKENS.muted};">&copy; ${new Date().getFullYear()} Optima Connect. All rights reserved.</p>
                <p style="margin:4px 0 0;font-size:12px;color:${TOKENS.muted};">This is an automated message &mdash; please do not reply directly to this email.</p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>
`;

export const emailButton = (href: string, label: string): string => `
  <table role="presentation" cellpadding="0" cellspacing="0" style="margin:12px 0 4px;">
    <tr>
      <td style="border-radius:6px;background:${TOKENS.brand};">
        <a href="${href}" style="display:inline-block;padding:12px 24px;font-size:14px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:6px;">${label}</a>
      </td>
    </tr>
  </table>
`;

type PillTone = 'success' | 'danger' | 'pending' | 'brand';

const PILL_TONES: Record<PillTone, { bg: string; fg: string }> = {
	success: { bg: TOKENS.successTint, fg: TOKENS.success },
	danger: { bg: TOKENS.dangerTint, fg: TOKENS.danger },
	pending: { bg: TOKENS.pendingTint, fg: TOKENS.pending },
	brand: { bg: TOKENS.brandTint, fg: TOKENS.brand },
};

export const statusPill = (text: string, tone: PillTone = 'brand'): string => {
	const c = PILL_TONES[tone];
	return `<span style="display:inline-block;padding:4px 11px;border-radius:999px;font-size:12px;font-weight:600;background:${c.bg};color:${c.fg};">${text}</span>`;
};

export const kvTable = (rows: [string, string][]): string => `
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:16px 0;border-top:1px solid ${TOKENS.hairline};">
    ${rows
			.map(
				([k, v]) => `
      <tr>
        <td style="padding:10px 0;border-bottom:1px solid ${TOKENS.hairline};font-size:13px;color:${TOKENS.muted};">${k}</td>
        <td style="padding:10px 0;border-bottom:1px solid ${TOKENS.hairline};font-size:13px;color:${TOKENS.ink};text-align:right;font-variant-numeric:tabular-nums;">${v}</td>
      </tr>`
			)
			.join('')}
  </table>
`;

type LineItem = { name: string; meta?: string; qty: number; price: number };

export const itemsTable = (items: LineItem[]): string => `
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:16px 0;border-collapse:collapse;">
    <thead>
      <tr>
        <td style="padding:0 0 8px;font-size:11px;font-weight:700;letter-spacing:0.5px;text-transform:uppercase;color:${TOKENS.muted};border-bottom:1px solid ${TOKENS.hairline};">Item</td>
        <td style="padding:0 0 8px;font-size:11px;font-weight:700;letter-spacing:0.5px;text-transform:uppercase;color:${TOKENS.muted};border-bottom:1px solid ${TOKENS.hairline};text-align:center;">Qty</td>
        <td style="padding:0 0 8px;font-size:11px;font-weight:700;letter-spacing:0.5px;text-transform:uppercase;color:${TOKENS.muted};border-bottom:1px solid ${TOKENS.hairline};text-align:right;">Price</td>
      </tr>
    </thead>
    <tbody>
      ${items
				.map(
					(item) => `
      <tr>
        <td style="padding:10px 0;border-bottom:1px solid ${TOKENS.hairline};font-size:13px;color:${TOKENS.ink};">
          ${item.name}${item.meta ? `<br/><span style="font-size:12px;color:${TOKENS.muted};">${item.meta}</span>` : ''}
        </td>
        <td style="padding:10px 0;border-bottom:1px solid ${TOKENS.hairline};font-size:13px;color:${TOKENS.ink};text-align:center;font-variant-numeric:tabular-nums;">${item.qty}</td>
        <td style="padding:10px 0;border-bottom:1px solid ${TOKENS.hairline};font-size:13px;color:${TOKENS.ink};text-align:right;font-variant-numeric:tabular-nums;">&#8377;${item.price.toFixed(2)}</td>
      </tr>`
				)
				.join('')}
    </tbody>
  </table>
`;
