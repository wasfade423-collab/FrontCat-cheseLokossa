import { test, expect } from './fixtures';
import { COMPTES, closeCurrentYear, gotoApp, login, logout } from './helpers';

test.describe('F. Catéchumène et parent', () => {
	test('F1 : le catéchumène ne voit que ses présences, notes, historique et documents', async ({
		page
	}) => {
		await login(page, COMPTES.catechumene);
		await gotoApp(page, '/app/mes-presences');
		await expect(page.getByRole('heading', { name: /présences/i })).toBeVisible();
		await gotoApp(page, '/app/mes-notes');
		await expect(page.getByRole('heading', { name: /notes/i })).toBeVisible();
		await gotoApp(page, '/app/historique');
		await expect(page.getByRole('heading', { name: /historique/i })).toBeVisible();
		await gotoApp(page, '/app/documents');
		await expect(page.getByRole('heading', { name: /documents/i })).toBeVisible();
		await expect(page.getByRole('main').getByText(/Sènami|Adjovi/)).toBeVisible();
	});

	test('F2 : le parent avec 2 enfants choisit un enfant', async ({ page }) => {
		await login(page, COMPTES.parent);
		await expect(page.getByRole('heading', { name: /Bonjour, Martine/ })).toBeVisible();
		await gotoApp(page, '/app/enfants');
		const cards = page.locator('a[href^="/app/enfant/"]');
		await expect(cards).toHaveCount(2);
		const firstName = ((await cards.first().textContent()) ?? '').trim();
		await cards.first().click();
		await expect(page).toHaveURL(/\/app\/enfant\/\d+/);
		await expect(page.getByText(firstName.split('\n')[0]!.trim().split(' ')[0]!)).toBeVisible();
	});

	test('F3 : un parent ne peut pas ouvrir la fiche d’un enfant qui n’est pas le sien', async ({
		page
	}) => {
		await login(page, COMPTES.parent);
		await gotoApp(page, '/app/enfants');
		const childLinks = page.locator('a[href^="/app/enfant/"]');
		await expect(childLinks.first()).toBeVisible();
		const parent1Ids = await childLinks.evaluateAll((els) =>
			els.map((el) => (el as HTMLAnchorElement).getAttribute('href')?.split('/').pop())
		);
		const foreign = ['1', '2', '3', '4', '5', '6', '7', '8'].find((id) => !parent1Ids.includes(id));
		expect(foreign).toBeTruthy();
		await page.goto(`/app/enfant/${foreign}`);
		await expect(
			page
				.locator('main, [data-testid="toast"]')
				.getByText('Accès non autorisé', { exact: true })
				.first()
		).toBeVisible();
		await expect(page).toHaveURL(/dashboard/);
	});

	test('F5 : le parent n’ouvre le bulletin qu’après la clôture', async ({ page }) => {
		await login(page, COMPTES.parent);
		await gotoApp(page, '/app/enfants');
		await page.locator('a[href^="/app/enfant/"]').first().click();
		await expect(page).toHaveURL(/\/app\/enfant\/\d+/);
		await page.getByRole('tab', { name: 'Documents' }).click();
		await expect(page.getByTestId('btn-bulletin')).toBeDisabled();
		await logout(page);

		await login(page, COMPTES.cure);
		await closeCurrentYear(page);
		await logout(page);

		await login(page, COMPTES.parent);
		await gotoApp(page, '/app/enfants');
		await page.locator('a[href^="/app/enfant/"]').first().click();
		await page.getByRole('tab', { name: 'Documents' }).click();
		await expect(page.getByTestId('btn-bulletin')).toBeEnabled();
		const popup = page.waitForEvent('popup');
		await page.getByTestId('btn-bulletin').click();
		await popup;
	});

	test('F4 : notification d’événement reçue par le parent concerné seulement', async ({ page }) => {
		await login(page, COMPTES.parent);
		await gotoApp(page, '/app/notifications');
		await expect(page.getByText(/Retraite/i).first()).toBeVisible();
		await page.goto('/login');
		await login(page, COMPTES.parent2);
		await gotoApp(page, '/app/notifications');
		await expect(page.getByText('Retraite programmée')).toHaveCount(0);
	});
});
