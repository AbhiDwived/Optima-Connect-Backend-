import { IInquiry } from './inquiry.interface';
import { Inquiry } from './inquiry.model';
import { LeadService } from '../marketing/lead/lead.service';
import { EventLogService } from '../marketing/eventLog/eventLog.service';
import { emailShell, kvTable, statusPill } from '../../utils/emailLayout';
import { NotificationDispatcher } from '../../notifications/notificationService';
import config from '../../config';
import logger from '../../utils/logger';

/**
 * Helper utility to format and dispatch transactional inquiry emails.
 * Suppresses uncaught errors to prevent background notification failures from breaking API responses.
 */
const notifyInquiryEmail = (event: string, to: string, subject: string, title: string, bodyHtml: string) => {
  NotificationDispatcher.notifyEmail({
    event,
    to,
    subject,
    html: emailShell(bodyHtml, { eyebrow: 'Inquiry', title }),
  }).catch((err) => logger.error(`Inquiry email (${event}) failed:`, err?.message));
};

/**
 * Creates a new customer inquiry or bulk RFQ.
 * 1. Persists the inquiry into the database.
 * 2. Extracts UTM attribution parameters and creates a marketing lead.
 * 3. Logs an audit event for analytics tracking.
 * 4. Sends a receipt confirmation email to the buyer (excluding placeholder emails).
 * 5. Sends a structured notification alert email to administrators.
 */
const createInquiry = async (payload: IInquiry) => {
  const result = await Inquiry.create(payload);

  const { utmSource, utmMedium, utmCampaign, referrer } = payload as IInquiry &
    Partial<{ utmSource: string; utmMedium: string; utmCampaign: string; referrer: string }>;
  LeadService.createFromInquiry(result, { utmSource, utmMedium, utmCampaign, referrer }).catch((err) =>
    logger.error('Lead creation from inquiry failed:', err?.message)
  );
  EventLogService.logEvent({
    eventType: 'inquiry',
    metadata: { inquiryId: result._id, productId: result.productId },
  }).catch((err) => logger.error('Event log for inquiry failed:', err?.message));

  if (payload.source !== 'whatsapp' && payload.email && !payload.email.includes('@placeholder') && !payload.email.includes('@visitor.optimaconnect.in')) {
    notifyInquiryEmail(
      'inquiry.created-ack',
      payload.email,
      'We Received Your Inquiry',
      'Inquiry received',
      `
        <p style="margin:0 0 16px;">Hi ${payload.name}, thanks for your inquiry${payload.productName ? ` about ${payload.productName}` : ''}. Our team will get back to you shortly.</p>
        ${statusPill('Pending', 'pending')}
      `
    );
  }

  notifyInquiryEmail(
    'inquiry.created-admin-alert',
    config.admin_email,
    payload.source === 'whatsapp' ? `WhatsApp Inquiry: ${payload.productName || 'General Lead'}` : 'New Inquiry Received',
    payload.source === 'whatsapp' ? 'WhatsApp Lead Captured' : 'New inquiry received',
    `
      <p style="margin:0 0 16px;">A new ${payload.source === 'whatsapp' ? 'WhatsApp inquiry lead' : payload.source === 'general' ? 'bulk quote request' : 'product inquiry'} has been submitted.</p>
      ${kvTable([
        ['Source', payload.source === 'whatsapp' ? 'WhatsApp Click' : payload.source === 'general' ? 'General RFQ' : 'Product Form'],
        ['Name', payload.name],
        ['Email', payload.email],
        ['Phone', payload.phone],
        ['Quantity', String(payload.quantity || 1)],
        ...(payload.companyName ? ([['Company', payload.companyName]] as [string, string][]) : []),
        ...(payload.gstin ? ([['GSTIN', payload.gstin]] as [string, string][]) : []),
        ...(payload.productName ? ([['Product', payload.productName]] as [string, string][]) : []),
      ])}
      ${payload.message ? `<p style="margin:16px 0 0;">${payload.message}</p>` : ''}
    `
  );

  try {
    let adminPhone = process.env.ADMIN_WHATSAPP || process.env.ADMIN_PHONE;
    if (!adminPhone) {
      const { User } = await import('../user/user.model');
      const adminUserWithPhone = await User.findOne({ role: 'admin', phone: { $exists: true, $ne: '' } });
      adminPhone = adminUserWithPhone?.phone;
    }

    if (adminPhone) {
      const shortId = `RFQ-${result._id.toString().slice(-6)}`;
      const reqSummary = payload.message
        ? payload.message.slice(0, 100)
        : (payload.productName || 'Bulk RFQ Inquiry');

      // Dispatch using dedicated bulk_order_rfq template with automatic fallback
      NotificationDispatcher.dispatch({
        event: 'inquiry.admin-alert-whatsapp',
        channel: 'whatsapp',
        recipientContact: adminPhone,
        templateId: 'bulk_order_rfq',
        variables: {
          customerName: payload.name || 'Customer',
          phone: payload.phone || 'N/A',
          email: payload.email || 'N/A',
          quantity: String(payload.quantity || 1),
          requirement: `${payload.productName ? `[${payload.productName}] ` : ''}${reqSummary}`,
        },
      }).then((dispatchRes) => {
        if (!dispatchRes.success) {
          logger.warn('bulk_order_rfq pending/failed, attempting seller_new_order fallback:', dispatchRes.error);
          return NotificationDispatcher.dispatch({
            event: 'inquiry.admin-alert-whatsapp-fallback',
            channel: 'whatsapp',
            recipientContact: adminPhone,
            templateId: 'seller_new_order',
            variables: {
              sellerName: 'Admin',
              orderId: shortId,
              productName: `${payload.source === 'general' ? 'General RFQ' : 'Product Inquiry'}: ${reqSummary}`,
              quantity: String(payload.quantity || 1),
              orderAmount: 'Bulk Quote',
              customerName: `${payload.name} (${payload.phone})`,
              orderDate: new Date().toLocaleDateString('en-GB', { timeZone: 'Asia/Kolkata' }),
              orderMongoId: String(result._id),
              imageUrl: '',
            },
          });
        }
      }).catch((err) => logger.error('Admin inquiry WhatsApp notification failed:', err?.message));
    }
  } catch (error) {
    logger.error('Failed to dispatch admin WhatsApp inquiry notification:', error);
  }

  return result;
};

/**
 * Retrieves all inquiries sorted newest first for administrator review.
 */
const getAllInquiries = async () => {
  const result = await Inquiry.find({}).sort({ createdAt: -1 });
  return result;
};

/**
 * Updates the resolution status of an inquiry ('pending', 'contacted', 'resolved')
 * and dispatches a status update notification email to the customer.
 */
const updateInquiryStatus = async (id: string, status: string) => {
  const result = await Inquiry.findByIdAndUpdate(
    id,
    { status },
    { new: true }
  );

  if (result) {
    const tone = status === 'resolved' ? 'success' : status === 'contacted' ? 'brand' : 'pending';
    notifyInquiryEmail(
      'inquiry.status-updated',
      result.email,
      'Your Inquiry Status Was Updated',
      'Inquiry status updated',
      `
        <p style="margin:0 0 16px;">Hi ${result.name}, the status of your inquiry has been updated.</p>
        ${statusPill(status.charAt(0).toUpperCase() + status.slice(1), tone)}
      `
    );
  }

  return result;
};

/**
 * Retrieves all inquiries submitted by a specific customer email.
 */
const getUserInquiries = async (email: string) => {
  const result = await Inquiry.find({ email }).sort({ createdAt: -1 });
  return result;
};

/**
 * Deletes an inquiry record by its ID.
 */
const deleteInquiry = async (id: string) => {
  const result = await Inquiry.findByIdAndDelete(id);
  return result;
};

export const InquiryService = {
  createInquiry,
  getAllInquiries,
  updateInquiryStatus,
  getUserInquiries,
  deleteInquiry,
};
