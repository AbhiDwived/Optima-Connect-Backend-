import { Schema, model } from 'mongoose';
import { IBanner } from './banner.interface';

// Mongoose schema defining marketing banners, hero carousels, and popup configurations
const bannerSchema = new Schema<IBanner>(
  {
    title: { type: String, required: false, default: '' },
    subtitle: { type: String, trim: true },
    imageUrl: { type: String, required: false, default: '' },
    buttonText: { type: String, trim: true },
    buttonLink: { type: String, trim: true },
    titleColor: { type: String, default: '#000000' },
    subtitleColor: { type: String, default: '#666666' },
    isActive: { type: Boolean, default: true },
    type: {
      type: String,
      required: true,
      enum: ['homepage_hero','category','brand','subcategory','seller_store','promotional','sidebar','small_grid','deal_offer','popup','announcement_bar','product_page','checkout','app_download','footer','email_template'],
    },
    position: { type: String, enum: ['left','right','top','bottom','center'] },
    size: { type: String, enum: ['small','medium','large','full'] },
    priority: { type: Number, default: 1 },
    startDate: { type: Date },
    endDate: { type: Date },
    displayDuration: { type: Number, default: 5 },
    targetAudience: { type: String, enum: ['new_visitors','returning_customers','cart_abandoners','all'] },
    categoryId: { type: String },
    brandId: { type: String },
    brandSlug: { type: String },
    sellerId: { type: String },
    triggerType: { type: String, enum: ['time_delay','scroll_percentage','exit_intent','page_load'] },
    triggerValue: { type: Number },
    dismissible: { type: Boolean, default: false },
    autoHide: { type: Boolean, default: false },
    gridPosition: { type: Number },
    clickCount: { type: Number, default: 0 },
    impressionCount: { type: Number, default: 0 },
  },
  { timestamps: true }
);

// Compound index for fast storefront queries: loads active banners of a specific type sorted by highest priority
bannerSchema.index({ isActive: 1, type: 1, priority: -1, createdAt: -1 });

// Index for admin dashboard listing: filters by banner type sorted by priority and recency
bannerSchema.index({ type: 1, priority: -1, createdAt: -1 });

export const Banner = model<IBanner>('Banner', bannerSchema);
