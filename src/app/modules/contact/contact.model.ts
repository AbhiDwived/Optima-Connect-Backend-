import mongoose, { Schema, Document } from "mongoose";

/**
 * Interface representing a customer contact form submission or inquiry.
 */
export interface IContact extends Document {
  name: string;
  email: string;
  phone?: string;
  message: string;
  createdAt: Date;
}

/**
 * Mongoose schema for customer contact inquiries.
 * Stores visitor feedback, partnership inquiries, and support messages.
 */
const contactSchema = new Schema<IContact>(
  {
    name: { type: String, required: true },
    email: { type: String, required: true },
    phone: { type: String, required: false },
    message: { type: String, required: true },
  },
  { timestamps: true }
);

export const ContactModel = mongoose.model<IContact>("Contact", contactSchema);

