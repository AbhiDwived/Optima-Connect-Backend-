import { Schema, model, Document } from "mongoose";

/**
 * Interface representing an atomic sequential counter for a specific invoice prefix and financial year.
 */
export interface IInvoiceSequence extends Document {
  /** Composite key representing prefix and financial year (e.g. 'OCPL/ONLINE/2026-27') */
  key: string;

  /** Invoice prefix identifier (e.g. 'OCPL/ONLINE') */
  prefix: string;

  /** Indian Financial Year string (e.g. '2026-27') */
  financialYear: string;

  /** Current numeric sequence counter value */
  seq: number;

  /** Timestamp when the sequence counter was created */
  createdAt: Date;

  /** Timestamp when the sequence counter was last incremented */
  updatedAt: Date;
}

/**
 * Mongoose Schema definition for Invoice Sequence counters.
 * The `key` field has a unique constraint to ensure atomic increments via `findOneAndUpdate`.
 */
const invoiceSequenceSchema = new Schema<IInvoiceSequence>(
  {
    key: { type: String, required: true, unique: true },
    prefix: { type: String, required: true },
    financialYear: { type: String, required: true },
    seq: { type: Number, required: true, default: 0 },
  },
  { timestamps: true }
);

export const InvoiceSequence = model<IInvoiceSequence>(
  "InvoiceSequence",
  invoiceSequenceSchema
);

/**
 * Calculate the Indian Financial Year (FY) string for a given date.
 * Under Indian statutory regulations, the Financial Year begins on April 1st and ends on March 31st.
 * - Dates from April 1, 2026 to Dec 31, 2026 -> '2026-27'
 * - Dates from Jan 1, 2027 to March 31, 2027 -> '2026-27'
 * - Dates from April 1, 2027 to March 31, 2028 -> '2027-28'
 *
 * @param date Reference date (defaults to current system time)
 * @returns Formatted FY string (e.g. '2026-27')
 */
export function getIndianFinancialYear(date: Date = new Date()): string {
  const d = new Date(date);
  const month = d.getMonth(); // 0-indexed: 0 = Jan, 3 = April
  const fullYear = d.getFullYear();

  if (month >= 3) {
    // April to December
    const startYear = fullYear;
    const endYear = (fullYear + 1).toString().slice(-2);
    return `${startYear}-${endYear}`;
  } else {
    // January to March
    const startYear = fullYear - 1;
    const endYear = fullYear.toString().slice(-2);
    return `${startYear}-${endYear}`;
  }
}

/**
 * Format a sequence integer into a minimum 2-digit zero-padded string.
 * Example: 1 -> '01', 9 -> '09', 10 -> '10', 105 -> '105'
 *
 * @param seq Positive integer sequence value
 * @returns Zero-padded numeric string
 */
export function formatInvoiceSequenceNumber(seq: number): string {
  return seq < 10 ? `0${seq}` : String(seq);
}

/**
 * Atomically generate the next unique tax invoice number in the series for a financial year.
 * Employs MongoDB's atomic `findOneAndUpdate` with `$inc` and `upsert` to eliminate race conditions
 * during concurrent invoice generation across multi-process clusters.
 *
 * Format: `<prefix>/<zero-padded-sequence>/<financial-year>`
 * Example: `OCPL/ONLINE/01/2026-27`
 *
 * @param prefix Series prefix (defaults to 'OCPL/ONLINE')
 * @param date Reference date to determine financial year
 * @returns Object containing formatted invoiceNumber, raw sequence integer, and financialYear string
 */
export async function getNextInvoiceSequence(
  prefix = "OCPL/ONLINE",
  date: Date = new Date()
): Promise<{ invoiceNumber: string; seq: number; financialYear: string }> {
  const financialYear = getIndianFinancialYear(date);
  const key = `${prefix}/${financialYear}`;

  const counter = await InvoiceSequence.findOneAndUpdate(
    { key },
    {
      $inc: { seq: 1 },
      $setOnInsert: { prefix, financialYear },
    },
    {
      new: true,
      upsert: true,
      setDefaultsOnInsert: true,
    }
  ).exec();

  const formattedSeq = formatInvoiceSequenceNumber(counter.seq);
  const invoiceNumber = `${prefix}/${formattedSeq}/${financialYear}`;

  return {
    invoiceNumber,
    seq: counter.seq,
    financialYear,
  };
}
