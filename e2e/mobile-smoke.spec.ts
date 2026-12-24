import { test, expect } from './fixtures';
import { loginAs } from './helpers';

test.describe('Viewport mobile', () => {
	test('le secrétaire se connecte et ouvre l’inscription depuis la barre du bas', async ({
		page
	}) => {
		await loginAs(page, 'secretaire1');
		await expect(page.getByRole('heading', { name: /Bonjour, Martine/ })).toBeVisible();
		await page.getByRole('link', { name: 'Inscrire' }).click();
		await expect(page.getByRole('heading', { name: 'Nouvelle inscription' })).toBeVisible();
		await expect(page.getByRole('textbox', { name: 'Nom*' })).toBeVisible();
	});

	test('le catéchiste ouvre Ma classe sur mobile', async ({ page }) => {
		await loginAs(page, 'catechiste1');
		await page.getByRole('link', { name: 'Classe', exact: true }).click();
		await expect(page.getByRole('heading', { name: 'Ma classe' })).toBeVisible();
		await expect(page.getByRole('button', { name: 'Vérifier un code' })).toBeVisible();
	});
});
