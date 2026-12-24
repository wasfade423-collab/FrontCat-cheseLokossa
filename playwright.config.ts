import { defineConfig, devices } from '@playwright/test';

const PORT = 5173;
const BASE_URL = `http://127.0.0.1:${PORT}`;

export default defineConfig({
	testDir: './e2e',
	fullyParallel: true,
	forbidOnly: !!process.env.CI,
	retries: process.env.CI ? 2 : 0,
	workers: process.env.CI ? 2 : undefined,
	// slowMo adds 500 ms after every action; multi-step journeys need more than the 30s default.
	timeout: 180_000,
	expect: { timeout: 15_000 },
	reporter: [['list'], ['html', { open: 'never' }]],
	use: {
		baseURL: BASE_URL,
		trace: 'on-first-retry',
		screenshot: 'only-on-failure',
		video: 'on',
		headless: Boolean(process.env.CI) || process.env.HEADLESS === '1',
		launchOptions: { slowMo: 500 },
		locale: 'fr-FR',
		timezoneId: 'Africa/Porto-Novo'
	},
	projects: [
		{
			name: 'chromium',
			use: { ...devices['Desktop Chrome'] },
			testIgnore: /mobile-smoke\.spec\.ts/
		},
		{
			name: 'mobile-chromium',
			use: { ...devices['Pixel 5'] },
			testMatch: /mobile-smoke\.spec\.ts/
		}
	],
	webServer: {
		command: `npm run dev -- --host 127.0.0.1 --port ${PORT} --strictPort`,
		url: BASE_URL,
		reuseExistingServer: !process.env.CI,
		timeout: 120_000,
		env: {
			...process.env,
			VITE_USE_MOCK: 'true',
			VITE_API_URL: `${BASE_URL}/api/v1`,
			VITE_APP_NAME: 'Catéchèse Paroissiale'
		}
	}
});
