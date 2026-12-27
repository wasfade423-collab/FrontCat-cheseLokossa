import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
	testDir: './tests',
	fullyParallel: true,
	forbidOnly: !!process.env.CI,
	retries: process.env.CI ? 2 : 1,
	workers: process.env.CI ? 2 : undefined,
	// slowMo adds 500 ms after every action; multi-step journeys need comfortable headroom.
	timeout: 240_000,
	expect: { timeout: 15_000 },
	reporter: [['list'], ['html', { open: 'never' }]],
	use: {
		baseURL: process.env.BASE_URL ?? 'http://localhost:4173',
		trace: 'on-first-retry',
		screenshot: 'only-on-failure',
		video: 'on',
		headless: Boolean(process.env.CI) || process.env.HEADLESS === '1',
		launchOptions: { slowMo: 500 },
		locale: 'fr-FR',
		timezoneId: 'Africa/Porto-Novo',
		actionTimeout: 30_000
	},
	// Built preview is required for PWA and offline Service Worker tests.
	webServer: process.env.BASE_URL
		? undefined
		: {
				command: 'npm run build && npm run preview -- --port 4173',
				url: 'http://localhost:4173',
				reuseExistingServer: true,
				timeout: 180_000,
				env: {
					...process.env,
					VITE_USE_MOCK: 'true',
					VITE_API_URL: 'http://localhost:4173/api/v1',
					VITE_APP_NAME: 'Catéchèse Paroissiale'
				}
			},
	projects: [
		{ name: 'pc', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } } },
		{ name: 'tablette', use: { ...devices['iPad (gen 7)'] } },
		{ name: 'android', use: { ...devices['Pixel 7'] } },
		{ name: 'iphone', use: { ...devices['iPhone 13'] } }
	]
});
