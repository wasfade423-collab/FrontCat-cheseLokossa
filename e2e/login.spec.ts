import { test, expect } from './fixtures';
import { DEMO_PASSWORD, fillLogin, loginAs, logout, openLogin } from './helpers';

test.describe('Connexion — smoke', () => {
	test('affiche la page de connexion en mode démo', async ({ page }) => {
		await openLogin(page);
		await expect(page.getByText('Comptes de démonstration')).toBeVisible();
		await expect(page.getByText('Mode démo')).toBeVisible();
		await expect(page.getByRole('button', { name: /Curé/ })).toBeVisible();
		await expect(page.getByRole('button', { name: /Secrétaire/ })).toBeVisible();
	});

	test('refuse un identifiant ou un mot de passe incorrect', async ({ page }) => {
		await openLogin(page);
		await fillLogin(page, 'cure', 'mauvais-mot-de-passe');
		await expect(page.locator('form').getByText('Identifiant ou mot de passe incorrect')).toBeVisible();
		await expect(page).toHaveURL(/\/login/);
	});

	test('connecte le curé et ouvre le tableau de bord', async ({ page }) => {
		await loginAs(page, 'cure');
		await expect(page).toHaveURL(/\/app\/dashboard/);
		await expect(page.getByText('Curé', { exact: true })).toBeVisible();
		await logout(page);
	});

	test('connecte le directeur, le catéchiste et le parent', async ({ page }) => {
		await loginAs(page, 'directeur');
		await expect(page).toHaveURL(/\/app\/dashboard/);
		await logout(page);

		await loginAs(page, 'catechiste1');
		await expect(page).toHaveURL(/\/app\/dashboard/);
		await expect(page.getByRole('main').getByRole('link', { name: 'Ma classe' })).toBeVisible();
		await logout(page);

		await loginAs(page, 'parent1');
		await expect(page).toHaveURL(/\/app\/dashboard/);
		await logout(page);
	});

	test('préremplit un compte de démo depuis la carte', async ({ page }) => {
		await openLogin(page);
		await page.getByRole('button', { name: /Catéchumène/ }).click();
		await expect(page.getByLabel('Identifiant')).toHaveValue('kt001');
		await expect(page.getByLabel('Mot de passe')).toHaveValue(DEMO_PASSWORD);
		await page.getByRole('button', { name: 'Se connecter' }).click();
		await expect(page.getByRole('heading', { name: /Bonjour, Sènami/ })).toBeVisible();
	});
});
