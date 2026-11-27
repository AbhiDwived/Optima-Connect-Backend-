import { FilterQuery, Query } from "mongoose";

const escapeRegex = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const sanitizeMongoQuery = (input: unknown): unknown => {
	if (Array.isArray(input)) {
		return input.map(sanitizeMongoQuery);
	}
	if (input && typeof input === 'object') {
		const out: Record<string, unknown> = {};
		for (const [key, value] of Object.entries(input as Record<string, unknown>)) {
			if (key.startsWith('$') || key.includes('.')) continue;
			const sanitizedValue = sanitizeMongoQuery(value);
			if (
				sanitizedValue !== undefined &&
				!(typeof sanitizedValue === 'object' && sanitizedValue !== null && !Array.isArray(sanitizedValue) && Object.keys(sanitizedValue).length === 0)
			) {
				out[key] = sanitizedValue;
			}
		}
		return out;
	}
	return input;
};

class QueryBuilder<T> {
	public modelQuery: Query<unknown[], T>;
	public query: Record<string, unknown>;

	constructor(modelQuery: Query<unknown[], T>, query: Record<string, unknown>) {
		this.modelQuery = modelQuery;
		this.query = query
	}

	search(searchAbleFields: string[]) {
		const searchTerm = this?.query?.searchTerm;

		if (searchTerm && typeof searchTerm === 'string') {
			const safeTerm = escapeRegex(searchTerm);
			this.modelQuery = this.modelQuery.find({
				$or: searchAbleFields.map(
					(field) => ({
						[field]: { $regex: safeTerm, $options: 'i' },
					}) as FilterQuery<T>
				)
			})
		}

		return this
	}

	filter() {
		const queryObj = { ...this.query }

		const excludeFields = ['searchTerm', 'sort', 'limit', 'page', 'fields']

		excludeFields.forEach(el => delete queryObj[el])

		const safeQueryObj = sanitizeMongoQuery(queryObj)

		this.modelQuery = this.modelQuery.find(safeQueryObj as FilterQuery<T>)

		return this;

	}

	sort() {
		const sort = (this?.query?.sort as string)?.split(',')?.join(' ') || '-createdAt';
		this.modelQuery = this.modelQuery.sort(sort as string);

		return this
	}

	paginate() {
		const page = Number(this?.query?.page) || 1;
		const limit = Number(this?.query?.limit) || 10;
		const skip = (page - 1) * limit;

		this.modelQuery = this.modelQuery.skip(skip).limit(limit);

		return this;
	}

	fields() {
		const fields = (this?.query?.fields as string)?.split(',')?.join(' ') || '-__v';

		this.modelQuery = this.modelQuery.select(fields);

		return this
	}
}

export default QueryBuilder