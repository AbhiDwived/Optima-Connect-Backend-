import { Schema, model, Types } from 'mongoose';

/**
 * Stores admin actions for security audit.
 * Tracks who changed what (e.g. approving sellers, issuing refunds, changing settings).
 */
export interface TAdminAuditLog {
  adminId: Types.ObjectId;
  adminEmail: string;
  action: string;
  targetType: string;
  targetId: string;
  details?: Record<string, unknown>;
  createdAt: Date;
}

const adminAuditLogSchema = new Schema<TAdminAuditLog>(
  {
    // Indexed for fast filtering by admin
    adminId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    adminEmail: { type: String, required: true },
    // Indexed for fast filtering by action type (e.g. APPROVE_SELLER, REFUND_ORDER)
    action: { type: String, required: true, index: true },
    targetType: { type: String, required: true },
    targetId: { type: String, required: true },
    details: { type: Schema.Types.Mixed },
  },
  // updatedAt is false because audit logs are permanent records that should never be edited
  { timestamps: { createdAt: true, updatedAt: false } },
);

export const AdminAuditLog = model<TAdminAuditLog>('AdminAuditLog', adminAuditLogSchema);
