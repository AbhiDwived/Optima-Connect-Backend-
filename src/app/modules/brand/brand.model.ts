import { Schema, model } from 'mongoose';
import { TBrand } from './brand.interface';
import slugify from 'slugify';
import { indexBrand, deleteBrandFromIndex, BrandIndexSource } from '../../elasticsearch/brand.search';
import logger from '../../utils/logger';

// Mongoose schema for industrial brands and product manufacturers
const brandSchema = new Schema<TBrand>(
	{
		name: { type: String, required: true, unique: true, trim: true },
		slug: { type: String, required: true, unique: true, lowercase: true },
		logo: { type: String },
		description: { type: String },
		status: { type: String, enum: ['active', 'inactive'], default: 'active' },
		createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
		updatedBy: { type: Schema.Types.ObjectId, ref: 'User' }
	},
	{ timestamps: true }
);

// Auto-generates a clean URL slug from the brand name before validation
brandSchema.pre('validate', function (next) {
	if (this.name) {
		const slugifiedName = slugify(this.name, { lower: true, remove: /[^\w\s-]/g });
		this.slug = slugifiedName.slice(0, 60);
	}
	next();
});

// Synchronizes the newly created brand with Elasticsearch search index
brandSchema.post('save', function (doc) {
	indexBrand(doc.toObject ? doc.toObject() : doc).catch((err) =>
		logger.warn('⚠️  Elasticsearch: failed to index brand', doc._id, err instanceof Error ? err.message : err)
	);
});

// Synchronizes brand updates with Elasticsearch search index
brandSchema.post('findOneAndUpdate', async function () {
	try {
		const updated = await this.model.findOne(this.getQuery()).lean<BrandIndexSource>();
		if (updated) {
			await indexBrand(updated);
		}
	} catch (err) {
		logger.warn('⚠️  Elasticsearch: failed to sync brand update', err instanceof Error ? err.message : err);
	}
});

// Removes deleted brand from Elasticsearch search index
brandSchema.post('findOneAndDelete', function (doc) {
	if (!doc) return;
	deleteBrandFromIndex(String(doc._id)).catch((err) =>
		logger.warn('⚠️  Elasticsearch: failed to remove brand from index', doc._id, err instanceof Error ? err.message : err)
	);
});

const Brand = model<TBrand>('Brand', brandSchema);

export default Brand;