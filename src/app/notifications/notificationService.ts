import { NotificationLog, TNotificationChannel } from '../modules/notificationLog/notificationLog.model';
import { renderSmsTemplate } from './smsTemplates';
import { renderEmailTemplate } from './emailTemplates';
import { renderWhatsappTemplate } from './whatsappTemplates';
import { sendSMS } from '../utils/otp';
import { sendMail, EMAIL_FROM } from '../utils/mailer';
import { sendWhatsAppTemplate } from '../utils/whatsapp';

type DispatchParams = {
  event: string;
  channel: TNotificationChannel;
  recipientId?: string;
  recipientContact: string;
  templateId: string;
  variables: Record<string, string>;
};

type DispatchResult = { success: boolean; error?: string };

type LogParams = {
  event: string;
  channel: TNotificationChannel;
  recipientId?: string;
  recipientContact: string;
  templateId: string;
  status: 'sent' | 'failed';
  providerResponse?: string;
};

const logResult = async ({ event, channel, recipientId, recipientContact, templateId, status, providerResponse }: LogParams) => {
  try {
    await NotificationLog.create({
      event,
      channel,
      recipientId,
      recipientContact,
      templateId,
      status,
      providerResponse: providerResponse?.slice(0, 500),
      retryCount: 0,
    });
  } catch {
    // Logging failure must never mask the original send result.
  }
};

const dispatch = async (params: DispatchParams): Promise<DispatchResult> => {
  const { event, channel, recipientId, recipientContact, templateId, variables } = params;

  try {
    if (channel === 'sms') {
      const message = renderSmsTemplate(templateId, variables);
      await sendSMS(recipientContact, message);
      await logResult({ event, channel, recipientId, recipientContact, templateId, status: 'sent' });
      return { success: true };
    }

    if (channel === 'email') {
      const { subject, html } = renderEmailTemplate(templateId, variables);
      const info = await sendMail({ from: EMAIL_FROM, to: recipientContact, subject, html });
      await logResult({ event, channel, recipientId, recipientContact, templateId, status: 'sent', providerResponse: info.response });
      return { success: true };
    }

    if (channel === 'whatsapp') {
      const { templateName, bodyParams, buttonParams, imageUrl } = renderWhatsappTemplate(templateId, variables);
      const response = await sendWhatsAppTemplate({ to: recipientContact, templateName, bodyParams, buttonParams, imageUrl });
      await logResult({ event, channel, recipientId, recipientContact, templateId, status: 'sent', providerResponse: JSON.stringify(response) });
      return { success: true };
    }

    throw new Error(`Channel "${channel}" is not implemented yet`);
  } catch (error: unknown) {
    await logResult({ event, channel, recipientId, recipientContact, templateId, status: 'failed', providerResponse: (error as Error | undefined)?.message });
    return { success: false, error: (error as Error | undefined)?.message };
  }
};

type NotifyEmailParams = {
  event: string;
  recipientId?: string;
  to: string;
  subject: string;
  html: string;
  from?: string;
};

const notifyEmail = async ({ event, recipientId, to, subject, html, from }: NotifyEmailParams): Promise<DispatchResult> => {
  try {
    const info = await sendMail({ from: from || EMAIL_FROM, to, subject, html });
    await logResult({ event, channel: 'email', recipientId, recipientContact: to, templateId: event, status: 'sent', providerResponse: info.response });
    return { success: true };
  } catch (error: unknown) {
    await logResult({ event, channel: 'email', recipientId, recipientContact: to, templateId: event, status: 'failed', providerResponse: (error as Error | undefined)?.message });
    return { success: false, error: (error as Error | undefined)?.message };
  }
};

export const NotificationDispatcher = { dispatch, notifyEmail };
