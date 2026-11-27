import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import globals from 'globals';
import eslintConfigPrettier from 'eslint-config-prettier';

// Flat-config replacement for the old .eslintrc.json (ESLint 8 -> 9 migration).
// Mirrors the previous rule set as closely as possible so this is a tooling
// upgrade, not a behavior change: same parser/plugin (now via the unified
// `typescript-eslint` package), same custom rules, same ignore patterns
// (node_modules/dist/README.md previously lived in .eslintignore, which flat
// config no longer reads).
export default tseslint.config(
	{
		ignores: ['node_modules/**', 'dist/**', 'README.md'],
	},
	js.configs.recommended,
	...tseslint.configs.recommended,
	{
		languageOptions: {
			ecmaVersion: 12,
			sourceType: 'module',
			globals: {
				...globals.node,
				...globals.browser,
				...globals.es2021,
			},
		},
		rules: {
			'no-unused-vars': 'off',
			'@typescript-eslint/no-unused-vars': ['error', {
				argsIgnorePattern: '^_',
				varsIgnorePattern: '^_',
				caughtErrorsIgnorePattern: '^_',
			}],
			'no-unused-expressions': 'error',
			'prefer-const': 'error',
			'no-console': 'warn',
			// TypeScript's own compiler already catches genuinely undefined
			// identifiers, and base no-undef doesn't understand TS ambient/global
			// types (e.g. the `Express.Multer.File` namespace from @types/express),
			// which otherwise flags them as false positives.
			'no-undef': 'off',
		},
	},
	{
		// CLI tooling prints to stdout on purpose and runs as plain Node scripts.
		files: ['src/app/database_backup/**', 'src/app/modules/checkout/test-order-creation.ts', 'src/app/utils/whatsapp.test.ts'],
		rules: {
			'no-console': 'off',
			'@typescript-eslint/no-require-imports': 'off',
		},
	},
	eslintConfigPrettier,
);
