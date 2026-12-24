import { test, expect } from './fixtures';
import { COMPTES, HOME_GREETING, expectAccesRefuse, login, logout, MDP } from './helpers';

test.describe('A. Connexion et accès', () => {
	for (const [role, identifiant] of Object.entries({
		cure: COMPTES.cure,
		directeur: COMPTES.directeur,
		catechiste: COMPTES.catechiste1,
		responsable: COMPTES.responsable1,
		admin: COMPTES.admin
	})) {
		test(`A1 : connexion du rôle ${role}`, async ({ page }) => {
			await login(page, identifiant);
			await expect(page.getByText(/bonjour/i).first()).toBeVisible();
			await expect(page.getByRole('heading', { name: HOME_GREETING[identifiant] })).toBeVisible();
		});
	}

	test('A2 : mauvais mot de passe', async ({ page }) => {
		await page.goto('/login');
		await page.getByTestId('login-identifiant').fill(COMPTES.cure);
		await page.getByTestId('login-password').fill('mauvais-mot-de-passe');
		await page.getByTestId('login-submit').click();
		await expect(page.getByTestId('login-error')).toBeVisible();
		await expect(page.getByTestId('login-error')).toHaveText(/incorrect|invalide|erreur/i);
		await expect(page).toHaveURL(/login/);
	});

	test('A3 : le curé ne peut pas ouvrir les pages réservées', async ({ page }) => {
		await login(page, COMPTES.cure);
		for (const chemin of ['/app/notes', '/app/audit', '/app/documents']) {
			await expectAccesRefuse(page, chemin);
		}
		await page.goto('/app/parametres-annee');
		await expect(page.getByRole('heading', { name: /Paramètres de l'année/ })).toBeVisible();
	});

	test('A4 : le responsable local ne peut pas ouvrir les pages du curé', async ({ page }) => {
		await login(page, COMPTES.responsable1);
		for (const chemin of [
			'/app/validations',
			'/app/utilisateurs',
			'/app/cycle-annee',
			'/app/notes'
		]) {
			await expectAccesRefuse(page, chemin);
		}
		await page.goto('/app/catechumenes');
		await expect(page.getByRole('heading', { name: 'Catéchumènes' })).toBeVisible();
	});

	test('A5 : un compte désactivé est refusé à la connexion', async ({ page }) => {
		await login(page, COMPTES.admin);
		await page.goto('/app/utilisateurs');
		const row = page.locator('[data-testid="user-row"][data-identifiant="catechiste2"]');
		await row.getByRole('button', { name: 'Désactiver' }).click();
		await expect(page.getByText('Mis à jour')).toBeVisible();
		await logout(page);

		await page.goto('/login');
		await page.getByTestId('login-identifiant').fill(COMPTES.catechiste2);
		await page.getByTestId('login-password').fill(MDP);
		await page.getByTestId('login-submit').click();
		await expect(page.getByTestId('login-error')).toHaveText(/compte désactivé/i);
		await expect(page).toHaveURL(/login/);
	});

	test('A6 : un mot de passe réinitialisé impose le changement', async ({ page }) => {
		await login(page, COMPTES.admin);
		await page.goto('/app/utilisateurs');
		const row = page.locator('[data-testid="user-row"][data-identifiant="catechiste2"]');
		await row.getByRole('button', { name: 'Réinit. MDP' }).click();
		const temp = (await page.getByTestId('temp-password').textContent())?.trim() ?? '';
		expect(temp.length).toBeGreaterThan(3);
		await page.getByTestId('modal').getByRole('button', { name: 'Fermer' }).click();
		await logout(page);

		await page.goto('/login');
		await page.getByTestId('login-identifiant').fill(COMPTES.catechiste2);
		await page.getByTestId('login-password').fill(temp);
		await page.getByTestId('login-submit').click();
		await expect(page).toHaveURL(/change-password/);
		await expect(page.getByRole('heading', { name: 'Changer le mot de passe' })).toBeVisible();
	});

	test('A7 : changer le mot de passe avec moins de 8 caractères affiche une erreur', async ({
		page
	}) => {
		await login(page, COMPTES.cure);
		await page.goto('/app/profil');
		await page.getByLabel(/actuel/i).fill(MDP);
		await page.getByLabel(/nouveau/i).fill('abcd');
		await page.getByRole('button', { name: /^changer$/i }).click();
		await expect(page.getByText(/8 caractères/i)).toBeVisible();
	});

	test('A8 : un changement de mot de passe valide permet de se reconnecter', async ({ page }) => {
		await login(page, COMPTES.cure);
		await page.goto('/app/profil');
		await page.getByLabel(/actuel/i).fill(MDP);
		await page.getByLabel(/nouveau/i).fill('NouveauMdp1');
		await page.getByRole('button', { name: /^changer$/i }).click();
		await expect(page.getByTestId('toast').filter({ hasText: /mot de passe changé/i })).toBeVisible();
		await expect(page.getByLabel(/actuel/i)).toHaveValue('');
		await expect(page.getByLabel(/nouveau/i)).toHaveValue('');
		await logout(page);

		await login(page, COMPTES.cure, 'NouveauMdp1');
		await expect(page.getByRole('heading', { name: HOME_GREETING.cure })).toBeVisible();
	});
});
