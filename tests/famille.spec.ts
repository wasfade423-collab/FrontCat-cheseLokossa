import { test, expect } from './fixtures';
import { COMPTES, gotoApp, login } from './helpers';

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
		await login(page, COMPTES.parent2);
		await gotoApp(page, '/app/enfants');
		const own = page.locator('a[href^="/app/enfant/"]').first();
		const href = (await own.getAttribute('href')) ?? '';
		const ownId = href.split('/').pop();
		await login(page, COMPTES.parent);
		await page.goto(`/app/enfant/${ownId === '1' ? '2' : '1'}`);
		const denied = page.getByText(/accès non autorisé/i);
		if (await denied.isVisible({ timeout: 5_000 }).catch(() => false)) {
			await expect(page).toHaveURL(/dashboard/);
			return;
		}
		await gotoApp(page, '/app/enfants');
		const parent1Ids = await page.locator('a[href^="/app/enfant/"]').evaluateAll((els) =>
			els.map((el) => (el as HTMLAnchorElement).getAttribute('href')?.split('/').pop())
		);
		const foreign = ['1', '2', '3', '4', '5', '6', '7', '8'].find((id) => !parent1Ids.includes(id));
		await page.goto(`/app/enfant/${foreign}`);
		await expect(page.getByText(/accès non autorisé/i)).toBeVisible();
		await expect(page).toHaveURL(/dashboard/);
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
