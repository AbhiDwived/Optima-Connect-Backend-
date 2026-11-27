import { EMAIL_FROM } from "../../utils/mailer";
import { emailShell, kvTable, TOKENS } from "../../utils/emailLayout";
import { NotificationDispatcher } from "../../notifications/notificationService";

const escapeHtml = (str: string): string => {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
};

/**
 * Dispatches two transactional emails when a visitor submits the contact form:
 * 1. Admin Alert (`contact.admin-alert`): Forwards visitor name, email, and message to the support/admin team.
 * 2. User Acknowledgment (`contact.user-ack`): Sends an automated confirmation receipt back to the visitor.
 */
export const sendContactEmail = async (name: string, email: string, message: string, phone?: string) => {
  const safeName = escapeHtml(name);
  const safeEmail = escapeHtml(email);
  const safePhone = phone ? escapeHtml(phone) : "Not provided";
  const safeMessage = escapeHtml(message).replace(/\n/g, "<br/>");

  const adminBody = `
    <p style="margin:0 0 16px;">A new message was submitted through the contact form.</p>
    ${kvTable([
      ["Name", safeName],
      ["Email", safeEmail],
      ["Phone", safePhone],
    ])}
    <p style="margin:16px 0 6px;font-size:11px;font-weight:700;letter-spacing:0.5px;text-transform:uppercase;color:${TOKENS.muted};">Message</p>
    <p style="margin:0;line-height:1.5;">${safeMessage}</p>
  `;

  const userBody = `
    <p style="margin:0 0 16px;">Hi ${safeName}, thanks for reaching out — we've received your message and will get back to you shortly.</p>
  `;

  await NotificationDispatcher.notifyEmail({
    event: "contact.admin-alert",
    from: `"Optima Connect" <${EMAIL_FROM}>`,
    to: process.env.ADMIN_EMAIL || EMAIL_FROM,
    subject: `New Contact Message from ${safeName}`,
    html: emailShell(adminBody, { eyebrow: "Contact Form", title: "New contact form submission" }),
  });

  await NotificationDispatcher.notifyEmail({
    event: "contact.user-ack",
    from: `"Optima Connect" <${EMAIL_FROM}>`,
    to: email,
    subject: "We received your message – Optima Connect",
    html: emailShell(userBody, { eyebrow: "Contact Form", title: `Thanks for reaching out, ${safeName}!` }),
  });
};

