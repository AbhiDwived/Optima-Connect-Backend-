import { Schema, model } from 'mongoose';
import { TCategory } from './category.interface';
import slugify from 'slugify';
import { indexCategory, removeCategoryFromIndex, CategoryIndexSource } from '../../elasticsearch/category.search';
import logger from '../../utils/logger';

// Mongoose schema for marketplace product categories with HSN tax details
const categorySchema = new Schema<TCategory>(
	{
		name: { type: String, required: true, unique: true, trim: true },
		slug: { type: String, required: true, unique: true, lowercase: true },
		image: { type: String },
		bannerImage: { type: String },
		description: { type: String },
		isFeatured: { type: Boolean, default: false },
		status: { type: String, enum: ['active', 'inactive'], default: 'active' },
		hsnCode: { type: String, trim: true },
		gstRate: { type: Number, min: 0, max: 100 },
		isMainCategory: { type: Boolean, default: false },
		parentCategory: { type: Schema.Types.ObjectId, ref: 'Category', default: null },
		createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
		updatedBy: { type: Schema.Types.ObjectId, ref: 'User' }
	},
	{ timestamps: true }
);

// Auto-generates a clean URL slug from the category name before validation
categorySchema.pre('validate', function (next) {
	if (this.name) {
		const slugifiedName = slugify(this.name, { lower: true, remove: /[^\w\s-]/g }); 
		this.slug = slugifiedName.slice(0, 60); 
	}
	next();
});

// Index on HSN code for fast B2B tax queries and GST invoice calculations
categorySchema.index({ hsnCode: 1 });
categorySchema.index({ status: 1, isFeatured: 1 });
categorySchema.index({ status: 1, name: 1 });
categorySchema.index({ parentCategory: 1 });

// Synchronizes the newly created category with the Elasticsearch search index
categorySchema.post('save', function (doc) {
	indexCategory(doc.toObject ? doc.toObject() : doc).catch((err) =>
		logger.warn('⚠️  Elasticsearch: failed to index category', doc._id, err instanceof Error ? err.message : err)
	);
});

// Synchronizes category updates with Elasticsearch search index
categorySchema.post('findOneAndUpdate', async function () {
	try {
		const updated = await this.model.findOne(this.getQuery()).lean<CategoryIndexSource>();
		if (updated) {
			await indexCategory(updated);
		}
	} catch (err) {
		logger.warn('⚠️  Elasticsearch: failed to sync category update', err instanceof Error ? err.message : err);
	}
});

// Removes deleted category from Elasticsearch search index
categorySchema.post('findOneAndDelete', function (doc) {
	if (!doc) return;
	removeCategoryFromIndex(String(doc._id)).catch((err) =>
		logger.warn('⚠️  Elasticsearch: failed to remove category from index', doc._id, err instanceof Error ? err.message : err)
	);
});

const Category = model<TCategory>('Category', categorySchema);

export default Category;
