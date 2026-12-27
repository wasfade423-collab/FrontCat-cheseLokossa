import { test, expect } from './fixtures';
import { COMPTES, expectAccesRefuse, gotoApp, login, logout, todayIso } from './helpers';

test.describe('H. Paiements et inscription', () => {
	test('H1 : le secrétaire inscrit un catéchumène et un parent', async ({ page }) => {
		const suffix = Date.now().toString().slice(-6);
		await login(page, COMPTES.secretaire);
		await gotoApp(page, '/app/inscription');
		await page.getByLabel(/^Nom/).fill(`E2ENom${suffix}`);
		await page.getByLabel('Prénoms').fill('Amina');
		await page.getByLabel('Date de naissance').fill('2015-06-18');
		await page.getByRole('radio', { name: 'Non baptisé' }).check();
		await page.getByRole('button', { name: 'Continuer' }).click();
		await page.getByLabel('Nom du parent').fill(`E2EParent${suffix}`);
		await page.getByLabel('Prénoms du parent').fill('Claire');
		await page.getByLabel('E-mail du parent').fill(`e2e.parent.${suffix}@demo.local`);
		await page.getByLabel('Téléphone').fill('97000000');
		await page.getByRole('button', { name: 'Continuer' }).click();
		await page.getByLabel('Site').selectOption({ label: 'Paroisse Saint-Joseph' });
		await page.getByLabel('Niveau').selectOption({ label: 'Niveau 3' });
		await page.getByRole('button', { name: 'Continuer' }).click();
		await page.getByLabel('Date de paiement').fill(todayIso());
		await page.getByRole('button', { name: 'Enregistrer l’inscription' }).click();
		await expect(page.getByRole('heading', { name: 'Inscription enregistrée' })).toBeVisible({
			timeout: 20_000
		});
		await expect(page.getByText(/INS-2026-\d{6}-[A-Z0-9]{4}/)).toBeVisible();
		await expect(page.getByRole('button', { name: /Imprimer le reçu/ })).toBeVisible();
	});

	test('H2 : le catéchiste voit l’élève inscrit, sans montant', async ({ page }) => {
		const suffix = Date.now().toString().slice(-6);
		await login(page, COMPTES.secretaire);
		await gotoApp(page, '/app/inscription');
		await page.getByLabel(/^Nom/).fill(`Visible${suffix}`);
		await page.getByLabel('Prénoms').fill('Leo');
		await page.getByLabel('Date de naissance').fill('2014-03-11');
		await page.getByRole('radio', { name: 'Non baptisé' }).check();
		await page.getByRole('button', { name: 'Continuer' }).click();
		await page.getByLabel('Nom du parent').fill(`Parent${suffix}`);
		await page.getByLabel('Prénoms du parent').fill('Anne');
		await page.getByLabel('E-mail du parent').fill(`parent.${suffix}@demo.local`);
		await page.getByLabel('Téléphone').fill('97000001');
		await page.getByRole('button', { name: 'Continuer' }).click();
		await page.getByLabel('Site').selectOption({ label: 'Paroisse Saint-Joseph' });
		await page.getByLabel('Niveau').selectOption({ label: 'Niveau 3' });
		await page.getByRole('button', { name: 'Continuer' }).click();
		await page.getByLabel('Date de paiement').fill(todayIso());
		await page.getByRole('button', { name: 'Enregistrer l’inscription' }).click();
		await expect(page.getByRole('heading', { name: 'Inscription enregistrée' })).toBeVisible({
			timeout: 20_000
		});
		await logout(page);

		await login(page, COMPTES.catechiste1);
		await gotoApp(page, '/app/ma-classe');
		await page.getByTestId('search-input').fill(`Visible${suffix}`);
		await expect(page.getByRole('table').getByText(`Leo Visible${suffix}`)).toBeVisible();
		await expect(page.getByText(/FCFA|montant/i)).toHaveCount(0);
	});

	test('H3 : un élève en attente de paiement est invisible du catéchiste et du responsable', async ({
		page
	}) => {
		await login(page, COMPTES.catechiste1);
		await gotoApp(page, '/app/ma-classe');
		await expect(page.getByRole('heading', { name: 'Ma classe' })).toBeVisible();
		await expect(page.locator('tr[data-testid="class-row"]').first()).toBeVisible();
		await expect(page.getByRole('table').getByText('Grâce Hounkpatin')).toHaveCount(0);
		await logout(page);

		await login(page, COMPTES.responsable1);
		await gotoApp(page, '/app/catechumenes');
		await expect(page.getByRole('heading', { name: 'Catéchumènes' })).toBeVisible();
		await expect(page.getByTestId('search-input')).toBeVisible();
		await page.getByTestId('search-input').fill('Yorou');
		await expect(page.getByRole('main').getByText('Isaac Yorou')).toHaveCount(0);
	});

	test('H4 : le secrétaire encaisse la réinscription et l’élève réapparaît', async ({ page }) => {
		await login(page, COMPTES.secretaire);
		await gotoApp(page, '/app/reinscriptions');
		await page.getByTestId('search-input').fill('Hounkpatin');
		await expect(page.getByText('Grâce Hounkpatin')).toBeVisible();
		await page.getByRole('button', { name: 'Encaisser' }).first().click();
		await page.getByRole('button', { name: 'Confirmer' }).click();
		await expect(page.getByText(/INS-2026-\d{6}-[A-Z0-9]{4}/)).toBeVisible();
		await page.keyboard.press('Escape');
		await logout(page);

		await login(page, COMPTES.catechiste1);
		await gotoApp(page, '/app/ma-classe');
		await page.getByTestId('search-input').fill('Hounkpatin');
		await expect(page.getByRole('table').getByText('Grâce Hounkpatin')).toBeVisible();
	});

	test('H5 : le curé accorde une dérogation avec motif', async ({ page }) => {
		await login(page, COMPTES.cure);
		await gotoApp(page, '/app/derogations');
		await page.getByRole('button', { name: 'Accorder' }).first().click();
		await page.getByLabel(/Motif obligatoire/).fill('Dossier social validé');
		await page.getByRole('button', { name: 'Confirmer' }).click();
		await expect(page.getByText('Dérogation accordée')).toBeVisible();
		await expect(page.getByText('Accordée').first()).toBeVisible();
	});

	test('H6 : le secrétaire ne peut pas ouvrir notes, présences, délibération', async ({ page }) => {
		await login(page, COMPTES.secretaire);
		for (const chemin of ['/app/notes', '/app/presences', '/app/deliberation']) {
			await expectAccesRefuse(page, chemin);
		}
	});
});
