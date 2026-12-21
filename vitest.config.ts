import path from 'node:path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
	resolve: {
		alias: {
			'#lib': path.resolve(import.meta.dirname, './src/lib')
		}
	},
	test: {
		environment: 'jsdom',
		setupFiles: ['./src/test/setup.ts'],
		include: ['src/**/*.test.ts'],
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
