import { test, expect } from './fixtures';
import { COMPTES, dismissBlockingModals, gotoApp, login } from './helpers';

test.describe('E. Responsable local', () => {
	test('E1 : tableau de bord station', async ({ page }) => {
		await login(page, COMPTES.responsable1);
		await expect(page.getByText('Admis provisoires')).toBeVisible();
		await expect(page.getByText('Refusés provisoires')).toBeVisible();
		await expect(page.getByText('Présence par classe')).toBeVisible();
		await expect(page.getByText('Saisies manquantes')).toBeVisible();
	});

	test('E2 + E3 : le responsable local voit sa station seulement, sans boutons de décision', async ({
		page
	}) => {
		await login(page, COMPTES.responsable1);
		await gotoApp(page, '/app/deliberation');
		await expect(page.getByTestId('deliberation-row').first()).toBeVisible();
		await expect(page.getByRole('tab', { name: 'Paroisse' })).toHaveCount(0);
		await expect(page.getByRole('main').getByText(/Saint-Pierre|Notre-Dame|Paroisse Saint-Joseph/)).toHaveCount(0);
		await expect(page.getByRole('button', { name: /admettre|refuser|recaler/i })).toHaveCount(0);
		await expect(page.getByTestId('btn-admettre')).toHaveCount(0);
		await expect(page.getByTestId('btn-recaler')).toHaveCount(0);
	});

	test('E4 : relancer un catéchiste', async ({ page }) => {
		await login(page, COMPTES.responsable1);
		const relancer = page.getByRole('button', { name: 'Relancer' }).first();
		if (await relancer.isVisible().catch(() => false)) {
			await relancer.click();
			await expect(page.getByText('Relance envoyée')).toBeVisible();
		} else {
			await gotoApp(page, '/app/presences');
			const sessionRelance = page.getByRole('button', { name: 'Relancer' }).first();
			if (await sessionRelance.isVisible().catch(() => false)) {
				await sessionRelance.click();
				await expect(page.getByText(/Relance envoyée/)).toBeVisible();
			} else {
				await gotoApp(page, '/app/dashboard');
				await expect(page.getByText('Aucune saisie manquante')).toBeVisible();
			}
		}
	});

	test('E5 : onglet Présences en lecture seule pour sa station', async ({ page }) => {
		await login(page, COMPTES.responsable1);
		await gotoApp(page, '/app/presences');
		await expect(page.getByRole('heading', { name: 'Présences' })).toBeVisible();
		await expect(page.locator('main .card-surface').getByText(/Sainte-Anne/).first()).toBeVisible();
		await expect(page.getByRole('main').getByText(/Saint-Pierre|Notre-Dame/)).toHaveCount(0);
		await page.getByRole('main').getByRole('button', { name: 'Voir' }).first().click();
		await expect(page.getByRole('heading', { name: 'Présences de la séance' })).toBeVisible();
		await expect(page.getByRole('button', { name: 'Enregistrer' })).toHaveCount(0);
		await expect(page.getByRole('button', { name: 'Tous présents' })).toHaveCount(0);
	});

	test('E6 : créer un mouvement avec responsable', async ({ page }) => {
		await login(page, COMPTES.responsable1);
		await dismissBlockingModals(page);
		await gotoApp(page, '/app/mouvements');
		await dismissBlockingModals(page);
		await page.getByRole('button', { name: 'Créer un mouvement' }).click();
		await page.getByRole('textbox', { name: /^Nom/ }).fill('Mouvement E2E Sainte-Anne');
		await page.getByRole('combobox', { name: 'Responsable' }).selectOption({ index: 1 });
		await page.getByRole('button', { name: 'Créer', exact: true }).click();
		await expect(page.getByText('Mouvement créé')).toBeVisible();
		await expect(page.getByText('Mouvement E2E Sainte-Anne')).toBeVisible();
	});
});
