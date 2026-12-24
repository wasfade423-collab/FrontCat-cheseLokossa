import { test, expect } from './fixtures';
import { COMPTES, estMobile, gotoApp, login } from './helpers';

test('I1 + I2 : navigation adaptée à la taille de l’écran', async ({ page }) => {
	await login(page, COMPTES.catechiste1);
	await gotoApp(page, '/app/dashboard');
	if (estMobile(page)) {
		await expect(page.getByTestId('bottom-nav')).toBeVisible();
		const sidebarBox = await page.getByTestId('sidebar-nav').boundingBox();
		expect(!sidebarBox || sidebarBox.x + sidebarBox.width <= 8).toBeTruthy();
		await expect(page.getByRole('link', { name: /^profil$/i }).first()).toBeVisible();
	} else {
		await expect(page.getByTestId('sidebar-nav')).toBeVisible();
		await expect(page.getByRole('link', { name: /tableau de bord/i })).toBeVisible();
	}
});

test('I1b : écran 360 px, barre du bas et cartes', async ({ page }) => {
	await page.setViewportSize({ width: 360, height: 740 });
	await login(page, COMPTES.catechiste1);
	await gotoApp(page, '/app/ma-classe');
	await expect(page.getByTestId('bottom-nav')).toBeVisible();
	await expect(page.locator('button[data-testid="class-row"]').first()).toBeVisible();
});

test('I3 : manifeste et service worker présents', async ({ page }) => {
	await page.goto('/login');
	await expect(page.locator('link[rel="manifest"]')).toHaveCount(1);
	const actif = await page.evaluate(async () => {
		const reg = await navigator.serviceWorker.ready;
		return !!reg.active;
	});
	expect(actif).toBe(true);
});

test('I4 : hors-ligne, bannière et pages déjà visitées', async ({ page, context, browserName }) => {
	test.skip(browserName !== 'chromium', 'Simulation hors-ligne fiable dans Chromium');
	await login(page, COMPTES.catechiste1);
	await page.evaluate(() => navigator.serviceWorker.ready);
	await gotoApp(page, '/app/dashboard');
	await gotoApp(page, '/app/ma-classe');
	await context.setOffline(true);
	await expect(page.getByTestId('offline-banner')).toBeVisible();
	await expect(page.getByText(/hors ligne/i)).toBeVisible();
	await page.goto('/app/dashboard');
	await expect(page.getByRole('heading', { name: /Bonjour/ })).toBeVisible();
});

test('I5 : le mode sombre persiste après rechargement', async ({ page }) => {
	await login(page, COMPTES.catechiste1);
	await gotoApp(page, '/app/profil');
	await page.getByRole('main').getByRole('button', { name: 'Passer au thème sombre' }).click();
	await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
	await page.reload();
	await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});
