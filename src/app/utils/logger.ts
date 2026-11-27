
const isProduction = process.env.NODE_ENV === 'production';
const debugEnabled = !isProduction || process.env.DEBUG === '1';

/* eslint-disable no-console */
export const logger = {
	debug: (...args: unknown[]): void => {
		if (debugEnabled) console.log(...args);
	},
	info: (...args: unknown[]): void => {
		console.log(...args);
	},
	warn: (...args: unknown[]): void => {
		console.warn(...args);
	},
	error: (...args: unknown[]): void => {
		console.error(...args);
	},
};
/* eslint-enable no-console */

export default logger;
