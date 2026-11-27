import fs from 'fs';
import path from 'path';

/** Current revision identifier of the HTML/CSS invoice layout template */
export const INVOICE_TEMPLATE_VERSION = 'optima-v7';

/**
 * Ordered list of candidate filesystem paths to locate the Optima Connect corporate logo.
 * Checks adjacent frontend repositories before falling back to local backend public folder.
 */
export const INVOICE_LOGO_PATHS = [
	path.resolve(process.cwd(), '..', 'optima-connect-frontend', 'public', 'logo1.png'),
	path.resolve(process.cwd(), '..', 'optima-connect-frontend', 'public', 'logo1.png'),
	path.resolve(process.cwd(), 'public', 'logo1.png'),
] as const;

/**
 * Ordered list of candidate filesystem paths to locate the authorized signatory signature asset.
 */
export const INVOICE_SIGNATURE_PATHS = [
	path.resolve(process.cwd(), '..', 'optima-connect-frontend', 'public', 'Abhi.png'),
	path.resolve(process.cwd(), '..', 'optima-connect-frontend', 'public', 'Abhi.png'),
	path.resolve(process.cwd(), 'public', 'Abhi.png'),
] as const;

/**
 * Ordered list of candidate filesystem paths to locate the company stamp/seal asset.
 */
export const INVOICE_STAMP_PATHS = [
	path.resolve(process.cwd(), '..', 'optima-connect-frontend', 'public', 'optima-stamp.png'),
	path.resolve(process.cwd(), '..', 'optima-connect-frontend', 'public', 'optima-stamp.png'),
	path.resolve(process.cwd(), 'public', 'optima-stamp.png'),
] as const;

/** Internal cache structure for Base64 Data URIs with modification time checks */
type ImageCache = { key: string; dataUri: string };

const imageCache = new Map<string, ImageCache>();

/**
 * Iterate through an array of candidate file paths and return the first existing path.
 */
const resolveAssetPath = (paths: readonly string[]): string | null => {
	for (const assetPath of paths) {
		if (fs.existsSync(assetPath)) {
			return assetPath;
		}
	}
	return null;
};

/**
 * Convert an image asset on disk to a Base64 Data URI suitable for inline Puppeteer HTML rendering.
 * Caches the result in memory keyed by file path, modification timestamp (mtime), and file size.
 * Re-reads and encodes only if the underlying file changes.
 */
const getImageDataUri = (cacheId: string, paths: readonly string[]): string => {
	const assetPath = resolveAssetPath(paths);
	if (!assetPath) {
		return '';
	}

	const stat = fs.statSync(assetPath);
	const cacheKey = `${assetPath}:${stat.mtimeMs}:${stat.size}`;
	const cached = imageCache.get(cacheId);
	if (cached?.key === cacheKey) {
		return cached.dataUri;
	}

	const ext = path.extname(assetPath).toLowerCase();
	const mime =
		ext === '.jpg' || ext === '.jpeg'
			? 'image/jpeg'
			: ext === '.webp'
				? 'image/webp'
				: 'image/png';
	const buffer = fs.readFileSync(assetPath);
	const dataUri = `data:${mime};base64,${buffer.toString('base64')}`;
	imageCache.set(cacheId, { key: cacheKey, dataUri });
	return dataUri;
};

/**
 * Retrieve cached Base64 Data URI for the Optima Connect corporate logo.
 */
export const getInvoiceLogoDataUri = (): string =>
	getImageDataUri('logo', INVOICE_LOGO_PATHS);

/**
 * Retrieve cached Base64 Data URI for the authorized signatory signature.
 */
export const getInvoiceSignatureDataUri = (): string =>
	getImageDataUri('signature', INVOICE_SIGNATURE_PATHS);

/**
 * Retrieve cached Base64 Data URI for the company stamp/seal.
 */
export const getInvoiceStampDataUri = (): string =>
	getImageDataUri('stamp', INVOICE_STAMP_PATHS);

/**
 * Statutory platform corporate entity details for Optima Connect Pvt. Ltd.
 * Used on all B2B and B2C commercial tax invoices, manifests, and shipping labels.
 */
export const INVOICE_COMPANY = {
	legalName: 'OPTIMA CONNECT PVT. LTD',
	soldBy: 'OPTIMA CONNECT PVT. LTD',
	displayName: 'OptimaConnect',
	billFromAddress:
		'Plot no. 11, Kharsa No. 921, New Karhera Colony, Mohan Nagar, Ghaziabad, U.P - 201007',
	gstin: '09AAECO2485N1ZU',
	pan: 'AAECO2485N',
	cin: 'U47912UP2023PTC193933',
	phone: '+91 9818230418',
	email: 'support@optimaconnect.in',
	city: 'Ghaziabad',
	state: 'Uttar Pradesh',
	pincode: '201007',
} as const;

/**
 * Generate a composite invoice template version string.
 * Appends logo and signature asset file modification timestamps to invalidate
 * cached PDFs whenever the template or branding assets are updated.
 */
export const getInvoiceTemplateVersion = (): string => {
	const parts = [INVOICE_TEMPLATE_VERSION];
	for (const assetPath of [
		resolveAssetPath(INVOICE_LOGO_PATHS),
		resolveAssetPath(INVOICE_SIGNATURE_PATHS),
	]) {
		if (assetPath) {
			const stat = fs.statSync(assetPath);
			parts.push(`${stat.mtimeMs}-${stat.size}`);
		}
	}
	return parts.join('-');
};

/**
 * Inject static corporate credentials into an order payload prior to invoice rendering.
 */
export const applyStaticInvoiceCompanyDetails = (orderData: Record<string, unknown>) => {
	orderData.companyName = INVOICE_COMPANY.legalName;
	orderData.sellerName = INVOICE_COMPANY.soldBy;
	orderData.sellerAddress = INVOICE_COMPANY.billFromAddress;
	orderData.sellerPhone = INVOICE_COMPANY.phone;
	orderData.sellerEmail = INVOICE_COMPANY.email;
	orderData.sellerGstin = INVOICE_COMPANY.gstin;
	orderData.sellerPan = INVOICE_COMPANY.pan;
	orderData.sellerCin = INVOICE_COMPANY.cin;
	orderData.sellerCity = INVOICE_COMPANY.city;
	orderData.sellerState = INVOICE_COMPANY.state;
	orderData.sellerPincode = INVOICE_COMPANY.pincode;
};
