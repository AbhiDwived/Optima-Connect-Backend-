import IntegrationAlert from './integrationAlert.model';
import { TIntegrationAlertType } from './integrationAlert.interface';
import logger from '../../utils/logger';

/**
 * 15-minute throttle window for admin alert emails.
 * Prevents inbox saturation during systemic third-party logistics API outages
 * while continuing to record all occurrences in the database.
 */
const ALERT_EMAIL_THROTTLE_WINDOW_MS = 15 * 60 * 1000;

/**
 * Records an integration failure and notifies system administrators.
 * 1. Persists the alert document into MongoDB for audit and dashboard review.
 * 2. Checks if an identical alert type occurred within the 15-minute throttle window.
 * 3. Dispatches an urgent email to the administrator if not throttled.
 */
export const recordIntegrationAlert = async (params: {
  type: TIntegrationAlertType;
  orderId?: string;
  fulfillmentId?: string;
  sellerEmail?: string;
  message: string;
  emailSubject: string;
}): Promise<void> => {
  let createdId: string | undefined;
  try {
    const created = await IntegrationAlert.create({
      type: params.type,
      orderId: params.orderId,
      fulfillmentId: params.fulfillmentId,
      sellerEmail: params.sellerEmail,
      message: params.message,
      resolved: false,
    });
    createdId = String(created._id);
  } catch (error) {
    logger.error('⚠️ Failed to persist integration alert record:', error);
  }

  try {
    const since = new Date(Date.now() - ALERT_EMAIL_THROTTLE_WINDOW_MS);
    const recentSameTypeCount = await IntegrationAlert.countDocuments({
      type: params.type,
      createdAt: { $gte: since },
      ...(createdId ? { _id: { $ne: createdId } } : {}),
    });
    if (recentSameTypeCount > 0) {
      logger.warn(
        `⚠️ Suppressing admin email for integration alert type=${params.type} - ${recentSameTypeCount} other alert(s) of this type already fired in the last ${ALERT_EMAIL_THROTTLE_WINDOW_MS / 60000}min. Record still persisted; see admin control tower → Alerts.`
      );
      return;
    }
  } catch (error) {

    logger.error('⚠️ Failed to check integration alert throttle window - sending email anyway:', error);
  }

  try {
    const { emailShell } = await import('../../utils/emailLayout');
    const { NotificationDispatcher } = await import('../../notifications/notificationService');
    const { default: appConfig } = await import('../../config');
    await NotificationDispatcher.notifyEmail({
      event: 'system.integration-alert',
      to: appConfig.admin_email,
      subject: params.emailSubject,
      html: emailShell(`<p style="margin:0;">${params.message}</p>`, {
        eyebrow: 'System Alert',
        title: params.emailSubject,
      }),
    });
  } catch (error) {
    logger.error('⚠️ Failed to send integration alert admin email:', error);
  }
};
