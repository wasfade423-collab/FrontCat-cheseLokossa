import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { defineConfig } from 'vitest/config';

const rootDir = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
	plugins: [
		svelte({
			compilerOptions: {
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			}
		})
	],
	resolve: {
		alias: {
			'#lib': path.resolve(rootDir, './src/lib')
		}
	},
	test: {
		environment: 'jsdom',
		setupFiles: ['./src/test/setup.ts'],
		include: ['src/**/*.test.ts'],
		exclude: ['**/node_modules/**', '**/e2e/**', '**/tests/**', '**/*.spec.ts'],
		restoreMocks: true,
		unstubEnvs: true,
		unstubGlobals: true,
		env: {
			VITE_API_URL: 'http://localhost:8000/api/v1',
			VITE_USE_MOCK: 'true',
			VITE_APP_NAME: 'Catéchèse Paroissiale'
		}
	}
});
