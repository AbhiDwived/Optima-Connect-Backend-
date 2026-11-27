import { Schema, model } from 'mongoose';
import { TSellerProfile } from './seller.interface';
import { indexSeller, removeSellerFromIndex, SellerIndexSource } from '../../elasticsearch/seller.search';
import logger from '../../utils/logger';

/**
 * sanitizeSlug: Normalizes string into a clean, URL-safe slug.
 * Transforms to lowercase, converts non-alphanumeric characters to hyphens,
 * and strips leading or trailing hyphens.
 */
function sanitizeSlug(value: string): string {
	return value
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '');
}

/**
 * sellerSchema: Mongoose schema defining vendor merchant profiles.
 * Features automatic 7-day trial validity initialization, URL slug uniqueness,
 * commission history tracking, and automated Elasticsearch search indexing hooks.
 */
const sellerSchema = new Schema<TSellerProfile>(
	{
		// Unique user account email binding this seller profile to their auth identity
		userEmail: { type: String, required: true, unique: true },

		// Expiration date for active membership; defaults to 7 days from creation for onboarding trial
		validTill: {
			type: Date,
			required: false,
			default: () => {
				const now = new Date();
				now.setDate(now.getDate() + 7); 
				return now;
			},
		},
		// Administrative kill-switch flag
		isBlocked: { type: Boolean, default: false },
		// Storefront operational state
		status: { type: String, enum: ['active', 'blocked', 'inactive'], default: 'active' },
		// Records when the latest subscription expiry alert was sent
		validityWarningSentAt: { type: Date, required: false },

		// Monetization model: fixed recurring subscription vs marketplace commission per order
		sellerModel: {
			type: String,
			enum: ['subscription', 'commission'],
			default: 'subscription'
		},
		// Current commission percentage rate if on commission model
		commissionPercentage: {
			type: Number,
			required: false,
			min: 0,
			max: 100
		},

		// Complete audit log tracking commission adjustments over time
		commissionHistory: [{
			percentage: { type: Number, required: true, min: 0, max: 100 },
			effectiveDate: { type: Date, required: true },
			changedBy: { type: String },
			reason: { type: String }
		}],

		// Registered Shiprocket pickup location nickname for reverse and forward courier dispatches
		shiprocketPickupLocation: { type: String, required: false },

		// Store branding, public contact details, physical address, and tax credentials
		brand: {
			name: { type: String, required: true },
			slug: { type: String, required: true, unique: true },
			logo: { type: String, required: true },         // required
			banner: { type: String, required: true },       // required
			tagline: { type: String, default: '' },         // optional
			description: { type: String, required: true },  // required
			phone: { type: String, required: true },        // required
			whatsapp: { type: String, required: true },     // required
			address: {
				companyName: { type: String, required: true },
				contactPerson: { type: String, required: true },
				streetAddress: { type: String, required: true },
				city: { type: String, required: true },
				state: { type: String, required: true },
				postalCode: { type: String, required: true },
			},
			socialLinks: {
				facebook: { type: String, required: false },
				instagram: { type: String, required: false },
			},

			gstin: { type: String, required: false },
			pan: { type: String, required: false },
			cin: { type: String, required: false },
			verified: { type: Boolean, default: false },
			joinedAt: { type: Date, default: Date.now },
		},
	},
	{ timestamps: true }
);

/**
 * Pre-save middleware hook:
 * Automatically normalizes brand slug into URL-safe format before saving to database.
 */
sellerSchema.pre('save', function (next) {
	if (this.brand?.slug) {
		this.brand.slug = sanitizeSlug(this.brand.slug);
	}
	next();
});

type SellerSlugUpdate = {
	brand?: { slug?: string };
	'brand.slug'?: string;
	$set?: { brand?: { slug?: string }; 'brand.slug'?: string };
};

/**
 * Pre-findOneAndUpdate middleware hook:
 * Intercepts update operations to ensure any modified brand slug is normalized into a URL-safe format.
 */
sellerSchema.pre('findOneAndUpdate', function (next) {
	const update = this.getUpdate() as SellerSlugUpdate | null;
	if (!update) return next();

	if (update.brand?.slug) {
		update.brand.slug = sanitizeSlug(update.brand.slug);
	}
	if (update.$set?.brand?.slug) {
		update.$set.brand.slug = sanitizeSlug(update.$set.brand.slug);
	}
	if (update['brand.slug']) {
		update['brand.slug'] = sanitizeSlug(update['brand.slug']);
	}
	if (update.$set?.['brand.slug']) {
		update.$set['brand.slug'] = sanitizeSlug(update.$set['brand.slug']);
	}
	next();
});

/**
 * Post-save lifecycle hook:
 * Automatically syncs the newly created or updated seller document to the Elasticsearch cluster.
 */
sellerSchema.post('save', function (doc) {
	indexSeller(doc.toObject ? doc.toObject() : doc).catch((err) =>
		logger.warn('⚠️  Elasticsearch: failed to index seller', doc._id, err instanceof Error ? err.message : err)
	);
});

/**
 * Post-findOneAndUpdate lifecycle hook:
 * Fetches the modified seller document and synchronizes updated fields to Elasticsearch in the background.
 */
sellerSchema.post('findOneAndUpdate', async function () {
	try {
		const updated = await this.model.findOne(this.getQuery()).lean<SellerIndexSource>();
		if (updated) {
			await indexSeller(updated);
		}
	} catch (err) {
		logger.warn('⚠️  Elasticsearch: failed to sync seller update', err instanceof Error ? err.message : err);
	}
});

/**
 * Post-findOneAndDelete lifecycle hook:
 * Immediately removes the deleted seller document from the Elasticsearch search cluster.
 */
sellerSchema.post('findOneAndDelete', function (doc) {
	if (!doc) return;
	removeSellerFromIndex(String(doc._id)).catch((err) =>
		logger.warn('⚠️  Elasticsearch: failed to remove seller from index', doc._id, err instanceof Error ? err.message : err)
	);
});

export const Seller = model<TSellerProfile>('Seller', sellerSchema);

