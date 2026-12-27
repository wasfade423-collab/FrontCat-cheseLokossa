import { test, expect } from './fixtures';
import {
	COMPTES,
	captureFirstPaymentCode,
	gotoApp,
	login,
	logout,
	MDP,
	todayIso,
	unlockClass,
	dismissBlockingModals
} from './helpers';

test.describe('B. Catéchiste', () => {
	test('B1 : la fenêtre « Nouvelle évaluation » s’affiche et se ferme', async ({ page }) => {
		await page.goto('/login');
		await page.getByTestId('login-identifiant').fill(COMPTES.catechiste1);
		await page.getByTestId('login-password').fill(MDP);
		await page.getByTestId('login-submit').click();
		await expect(page.getByText(/nouvelle évaluation/i)).toBeVisible();
		await expect(page.getByText(/Évaluation de Pâques/)).toBeVisible();
		await page.getByRole('button', { name: /j'ai pris connaissance/i }).click();
		await expect(page.getByText(/nouvelle évaluation/i)).toBeHidden();
	});

	test('B2 + B3 : liste de la classe, recherche et ouverture d’une fiche', async ({ page }) => {
		await login(page, COMPTES.catechiste1);
		await gotoApp(page, '/app/ma-classe');
		await expect(page.getByRole('heading', { name: 'Ma classe' })).toBeVisible();
		const lignes = page.locator('tr[data-testid="class-row"]');
		await expect(lignes.first()).toBeVisible();
		await expect(page.getByText(/présence/i).first()).toBeVisible();
		const identifiant = ((await lignes.first().locator('td').nth(1).innerText()) ?? '').trim();
		await page.getByTestId('search-input').fill(identifiant);
		await expect(lignes.first()).toBeVisible();
		await page.getByTestId('search-input').fill('');
		await expect(lignes.first()).toBeVisible();
		await lignes.first().click();
		await expect(page.getByText(/not found/i)).toHaveCount(0);
		await expect(page.getByText(/identifiant|présence|moyenne/i).first()).toBeVisible();
		await expect(page).toHaveURL(/\/app\/catechumenes\/\d+/);
	});

	test('B4 : saisie des présences d’une séance', async ({ page }) => {
		await login(page, COMPTES.cure);
		await unlockClass(page, 'Niveau 3 — Paroisse');
		await logout(page);

		await login(page, COMPTES.catechiste1);
		await dismissBlockingModals(page);
		await gotoApp(page, '/app/seances');
		await dismissBlockingModals(page);
		await page.getByLabel('Date').fill(todayIso());
		await page.getByLabel('Intitulé').fill('Séance E2E B4');
		await page.getByRole('button', { name: 'Créer' }).click();
		await expect(page.getByText('Séance créée')).toBeVisible();
		await page.getByRole('link', { name: /Séance E2E B4/ }).click();
		await expect(page.getByRole('heading', { name: 'Saisie des présences' })).toBeVisible();
		await expect(page.getByRole('button', { name: 'Présent' }).first()).toBeVisible();
		await expect(page.getByRole('button', { name: 'Absent', exact: true }).first()).toBeVisible();
		await expect(page.getByRole('button', { name: 'Justifié' }).first()).toBeVisible();
		await page.getByTestId('btn-tous-presents').click();
		await page.getByRole('button', { name: 'Absent', exact: true }).first().click();
		await page.getByTestId('btn-enregistrer').click();
		await expect(page.getByText('Présences enregistrées')).toBeVisible();
		await expect(page.getByText(/Taux/)).toBeVisible();
	});

	test('B5 : notes hors 0–20 refusées, absence et compteur', async ({ page }) => {
		await login(page, COMPTES.cure);
		await unlockClass(page, 'Niveau 3 — Paroisse');
		await logout(page);

		await login(page, COMPTES.catechiste1);
		await gotoApp(page, '/app/notes');
		await expect(page.getByRole('heading', { name: 'Saisie des notes' })).toBeVisible();
		await expect(page.getByText(/\d+\/\d+ notes saisies/)).toBeVisible();
		const firstNote = page.getByLabel('Note / 20').first();
		await firstNote.fill('21');
		await page.getByTestId('btn-enregistrer').click();
		await expect(page.getByText(/0.?20|hors intervalle|entre 0 et 20/i)).toBeVisible();
		await firstNote.fill('15');
		await page.getByLabel('Absent à l’évaluation').nth(1).check();
		await page.getByTestId('btn-enregistrer').click();
		await expect(page.getByText('Notes enregistrées')).toBeVisible();
	});

	test('B6 : présences hors-ligne puis synchronisation (PC et Android)', async ({
		page,
		context,
		browserName
	}) => {
		test.skip(browserName !== 'chromium', 'Simulation hors-ligne fiable dans Chromium');
		await login(page, COMPTES.cure);
		await unlockClass(page, 'Niveau 3 — Paroisse');
		await logout(page);

		await login(page, COMPTES.catechiste1);
		await dismissBlockingModals(page);
		await page.evaluate(() => navigator.serviceWorker.ready);
		await gotoApp(page, '/app/seances');
		await dismissBlockingModals(page);
		await page.getByLabel('Date').fill(todayIso());
		await page.getByLabel('Intitulé').fill('Séance E2E B6');
		await page.getByRole('button', { name: 'Créer' }).click();
		await page.getByRole('link', { name: /Séance E2E B6/ }).click();
		await context.setOffline(true);
		await page.getByTestId('btn-tous-presents').click();
		await page.getByTestId('btn-enregistrer').click();
		await expect(page.getByText(/hors[- ]ligne|en attente/i).first()).toBeVisible();
		await context.setOffline(false);
		await gotoApp(page, '/app/profil');
		await page.getByTestId('btn-synchroniser').click();
		await expect(page.getByTestId('btn-synchroniser')).toHaveText(/Synchroniser \(0\)/);
	});

	test('B7 : correction d’une présence de plus de 7 jours exige un motif', async ({ page }) => {
		await login(page, COMPTES.cure);
		await unlockClass(page, 'Niveau 3 — Paroisse');
		await logout(page);

		await login(page, COMPTES.catechiste1);
		await gotoApp(page, '/app/seances');
		const session = page.getByRole('link', { name: /Séance du 07\/09/ });
		await expect(session).toBeVisible();
		await session.click();
		await expect(page.getByRole('heading', { name: 'Saisie des présences', exact: true })).toBeVisible();
		await expect(page.getByText(/Validé — verrouillé/)).toHaveCount(0);
		const absent = page.getByRole('button', { name: 'Absent', exact: true }).first();
		await expect(absent).toBeEnabled();
		await absent.click();
		await page.getByTestId('btn-enregistrer').click();
		await expect(page.getByText('Motif de correction requis (> 7 jours)')).toBeVisible();
		await page.getByLabel(/Motif de correction/i).fill('Erreur de saisie constatée');
		await page.getByTestId('btn-enregistrer').click();
		await expect(page.getByText('Présences enregistrées')).toBeVisible();
	});

	test('B8 : le catéchiste ne voit pas les autres classes', async ({ page }) => {
		await login(page, COMPTES.catechiste1);
		await gotoApp(page, '/app/presences/1');
		await expect(page.getByRole('main').getByText('Accès non autorisé', { exact: true })).toBeVisible();
		await expect(page.getByRole('button', { name: 'Enregistrer' })).toHaveCount(0);
	});

	test('B9 : le catéchiste n’a plus de bouton « Créer un catéchumène »', async ({ page }) => {
		await login(page, COMPTES.catechiste1);
		await expect(page.getByRole('button', { name: /créer un catéchumène/i })).toHaveCount(0);
		await gotoApp(page, '/app/ma-classe');
		await expect(page.getByRole('button', { name: /créer un catéchumène/i })).toHaveCount(0);
		await page.goto('/app/catechumene/nouveau');
		await expect(page).toHaveURL(/dashboard/);
		await expect(page.getByRole('button', { name: /créer un catéchumène/i })).toHaveCount(0);
	});

	test('B10 : un élève en attente de paiement n’apparaît pas dans la classe', async ({ page }) => {
		await login(page, COMPTES.catechiste1);
		await gotoApp(page, '/app/ma-classe');
		await expect(page.getByRole('heading', { name: 'Ma classe' })).toBeVisible();
		await expect(page.locator('tr[data-testid="class-row"]').first()).toBeVisible();
		await expect(page.getByRole('table').getByText('Grâce Hounkpatin')).toHaveCount(0);
	});

	test('B11 : vérifier un code d’inscription', async ({ page }) => {
		await login(page, COMPTES.secretaire);
		const code = await captureFirstPaymentCode(page);
		await logout(page);

		await login(page, COMPTES.catechiste1);
		await gotoApp(page, '/app/ma-classe');
		await page.getByRole('button', { name: 'Vérifier un code' }).click();
		await page.getByLabel('Code d’inscription').fill(code);
		await page.getByRole('button', { name: 'Vérifier', exact: true }).click();
		await expect(page.getByRole('dialog', { name: 'Vérifier un code' }).getByText('Payé')).toBeVisible();
		await expect(page.getByText(/FCFA|montant/i)).toHaveCount(0);
		await page.getByLabel('Code d’inscription').fill('INS-0000-INCONNU');
		await page.getByRole('button', { name: 'Vérifier', exact: true }).click();
		await expect(
			page.getByRole('dialog', { name: 'Vérifier un code' }).getByText(/code inconnu|secrétariat/i)
		).toBeVisible();
	});
});
