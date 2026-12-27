import { test, expect } from './fixtures';
import {
	COMPTES,
	closeCurrentYear,
	gotoApp,
	login,
	logout,
	MDP,
	unlockClass
} from './helpers';

test.describe('D. Curé', () => {
	test('D1 : tableau de bord global', async ({ page }) => {
		await login(page, COMPTES.cure);
		await expect(page.getByRole('paragraph').filter({ hasText: /^Inscrits$/ })).toBeVisible();
		await expect(page.getByText('Répartition par station')).toBeVisible();
		await expect(page.getByText('Avancement de la clôture')).toBeVisible();
	});

	test('D2 : suivi des présences et export CSV', async ({ page }) => {
		await login(page, COMPTES.cure);
		await gotoApp(page, '/app/suivi-presences');
		await expect(page.getByRole('heading', { name: 'Suivi des présences' })).toBeVisible();
		await expect(page.getByText('Présent', { exact: true })).toBeVisible();
		const download = page.waitForEvent('download');
		await page.getByRole('button', { name: 'Exporter CSV' }).click();
		const file = await download;
		expect(file.suggestedFilename()).toBe('presences.csv');
	});

	test('D3 : recaler une décision dans les deux sens, motif obligatoire', async ({ page }) => {
		await login(page, COMPTES.cure);
		await unlockClass(page, 'Niveau 1 — Paroisse');
		await gotoApp(page, '/app/deliberation');
		await page.getByRole('button', { name: 'N1', exact: true }).click();
		const row = page.getByTestId('deliberation-row').first();
		await expect(row).toBeVisible();

		await row.getByTestId('btn-recaler').click();
		await page.getByTestId('btn-enregistrer').click();
		await expect(page.getByText(/motif.*obligatoire|motif requis/i)).toBeVisible();

		await page.getByLabel(/motif/i).fill('Cas particulier examiné avec le comité');
		await page.getByTestId('btn-enregistrer').click();
		await expect(page.getByText(/modifié par le curé/i).first()).toBeVisible();

		await row.getByTestId('btn-recaler').click();
		await page.getByLabel(/motif/i).fill('Retour à la décision précédente après réexamen');
		await page.getByTestId('btn-enregistrer').click();
		await expect(page.getByText(/modifié par le curé/i).first()).toBeVisible();
	});

	test('D4 + D5 : valider une classe et retrouver « Validé » après rechargement', async ({
		page
	}) => {
		await login(page, COMPTES.cure);
		await unlockClass(page, 'Niveau 1 — Paroisse');
		const carte = page.getByTestId('validation-row').filter({ hasText: 'Niveau 1 — Paroisse' });
		await carte.getByTestId('btn-valider').click();
		await page.getByTestId('confirm-dialog-confirm').click();
		await expect(carte).toContainText(/validé/i);
		await page.reload();
		await expect(
			page.getByTestId('validation-row').filter({ hasText: 'Niveau 1 — Paroisse' })
		).toContainText(/validé/i);
	});

	test('D6 : annuler une validation avec motif', async ({ page }) => {
		await login(page, COMPTES.cure);
		await gotoApp(page, '/app/validations');
		const carte = page.getByTestId('validation-row').filter({ hasText: 'Niveau 1 — Paroisse' });
		await expect(carte.getByText(/Validé/)).toBeVisible();
		await carte.getByRole('button', { name: 'Annuler la validation' }).click();
		await page.getByRole('dialog').getByRole('button', { name: 'Annuler la validation' }).click();
		await expect(page.getByText('Le motif est obligatoire')).toBeVisible();
		await page.getByLabel('Motif').fill('Correction des saisies de la classe');
		await page.getByRole('dialog').getByRole('button', { name: 'Annuler la validation' }).click();
		await expect(carte.getByTestId('btn-valider')).toBeVisible();
	});

	test('D7 : nominations d’un catéchiste et d’un responsable local', async ({ page }) => {
		await login(page, COMPTES.cure);
		await gotoApp(page, '/app/nominations');
		await expect(page.getByTestId('nominations-ready')).toBeVisible();
		await page.getByRole('button', { name: 'Affecter' }).click();
		await expect(page.getByTestId('toast').filter({ hasText: 'Affectation enregistrée' })).toBeVisible();
		await page.getByRole('button', { name: 'Désigner' }).click();
		await expect(page.getByTestId('toast').filter({ hasText: 'Responsable désigné' })).toBeVisible();
	});

	test('D8 : « Clôturer » est désactivé tant qu’il reste des anomalies', async ({ page }) => {
		await login(page, COMPTES.cure);
		await unlockClass(page, 'Niveau 1 — Paroisse');
		await gotoApp(page, '/app/cycle-annee');
		await expect(page.getByText(/contrôle avant clôture/i)).toBeVisible();
		await expect(page.getByText(/\d+ anomalie/i)).toBeVisible();
		await expect(page.getByTestId('btn-cloturer')).toBeDisabled();
		await page.getByRole('link', { name: /Niveau 1 — Paroisse|valid/i }).first().click();
		await expect(page).toHaveURL(/validations/);
	});

	test('D9 : corriger les anomalies puis clôturer', async ({ page }) => {
		await login(page, COMPTES.cure);
		await closeCurrentYear(page);
		await expect(page.getByText('Clôture réussie')).toBeVisible();
		await expect(page.getByText(/promus/)).toBeVisible();
		await expect(page.getByText(/maintenus/)).toBeVisible();
		await expect(page.getByText(/archivés/)).toBeVisible();
		await expect(page.getByText(/attestation/)).toBeVisible();
	});

	test('D10 : une année clôturée est en lecture seule', async ({ page }) => {
		await login(page, COMPTES.cure);
		await closeCurrentYear(page);
		await gotoApp(page, '/app/cycle-annee');
		await expect(page.getByText('Clôturée', { exact: true })).toBeVisible();
		await expect(page.getByTestId('btn-cloturer')).toHaveCount(0);
		await gotoApp(page, '/app/evaluations');
		await expect(page.getByText(/2026-2027|2027-2028/)).toBeVisible();
	});

	test('D11 : bulletin désactivé avant la clôture, actif ensuite', async ({ page }) => {
		await login(page, COMPTES.cure);
		await gotoApp(page, '/app/catechumenes');
		await page.getByTestId('search-input').fill('kt001');
		await page.getByRole('link').filter({ hasText: /Sènami|Adjovi/ }).first().click();
		await expect(page.getByTestId('btn-bulletin')).toBeDisabled();
		await closeCurrentYear(page);
		await gotoApp(page, '/app/catechumenes/1');
		await expect(page.getByRole('heading', { name: /Sènami/ })).toBeVisible();
		await expect(page.getByText(/2027-2028|Niveau/)).toBeVisible();
		await expect(page.getByTestId('btn-bulletin')).toBeEnabled();
		const popup = page.waitForEvent('popup');
		await page.getByTestId('btn-bulletin').click();
		await popup;
	});

	test('D12 : créer un utilisateur affiche son mot de passe temporaire', async ({ page }) => {
		await login(page, COMPTES.cure);
		await page.goto('/app/utilisateurs');
		await page.getByRole('textbox', { name: /^Nom/ }).fill('Test');
		await page.getByRole('textbox', { name: /^Prénoms/ }).fill('Utilisateur');
		await page.getByRole('textbox', { name: /^Identifiant/ }).fill('test.utilisateur');
		await page.getByTestId('user-role').selectOption({ label: 'Catéchiste' });
		await page.getByLabel(/Site/).selectOption({ label: 'Paroisse Saint-Joseph' });
		await page.getByLabel(/Classe/).selectOption({ label: 'Niveau 1 — Paroisse' });
		await page.getByTestId('btn-creer-utilisateur').click();
		await expect(page.getByText(/mot de passe temporaire/i)).toBeVisible();
		await expect(page.getByTestId('temp-password')).toBeVisible();
	});

	test('D13 : réinit. MDP et désactivation / activation', async ({ page }) => {
		await login(page, COMPTES.cure);
		await page.goto('/app/utilisateurs');
		const row = page.locator('[data-testid="user-row"][data-identifiant="catechiste2"]');
		await row.getByRole('button', { name: 'Réinit. MDP' }).click();
		await expect(page.getByText(/mot de passe temporaire/i)).toBeVisible();
		const temp = (await page.getByTestId('temp-password').textContent())?.trim() ?? '';
		expect(temp.length).toBeGreaterThan(3);
		await page.getByTestId('modal').getByRole('button', { name: 'Fermer' }).click();
		await row.getByRole('button', { name: 'Désactiver' }).click();
		await expect(page.getByText('Mis à jour')).toBeVisible();
		await logout(page);

		await page.goto('/login');
		await page.getByTestId('login-identifiant').fill(COMPTES.catechiste2);
		await page.getByTestId('login-password').fill(temp);
		await page.getByTestId('login-submit').click();
		await expect(page.getByTestId('login-error')).toHaveText(/compte désactivé/i);
	});

	test('D14 : tarifs pré-remplis, changement sans effet sur les anciens paiements', async ({
		page
	}) => {
		await login(page, COMPTES.cure);
		await gotoApp(page, '/app/paiements');
		const firstAmount = page.getByText(/FCFA/).first();
		await expect(firstAmount).toBeVisible();
		const before = (await firstAmount.textContent()) ?? '';
		await gotoApp(page, '/app/parametres-annee');
		await expect(page.getByText(/Repris de 2025-2026/).first()).toBeVisible();
		await page.getByLabel("Frais d'inscription").fill('7000');
		await page.getByRole('button', { name: 'Enregistrer les tarifs' }).click();
		await expect(page.getByTestId('toast').filter({ hasText: /paiements déjà enregistrés ne changent pas/i })).toBeVisible();
		await gotoApp(page, '/app/paiements');
		await expect(page.getByText(before.trim()).first()).toBeVisible();
	});

	test('D15 : accorder une dérogation avec motif obligatoire', async ({ page }) => {
		await login(page, COMPTES.cure);
		await gotoApp(page, '/app/derogations');
		await page.getByRole('button', { name: 'Accorder' }).first().click();
		await page.getByRole('button', { name: 'Confirmer' }).click();
		await expect(page.getByText(/Motif obligatoire/i).first()).toBeVisible();
		await page.getByLabel(/Motif obligatoire/).fill('Pièces justificatives fournies');
		await page.getByRole('button', { name: 'Confirmer' }).click();
		await expect(page.getByText('Dérogation accordée')).toBeVisible();
	});

	test('D16 : créer la retraite puis un événement libre', async ({ page }) => {
		await login(page, COMPTES.cure);
		await gotoApp(page, '/app/evenements/nouveau');
		await expect(page.getByRole('button', { name: /Retraite/ })).toBeVisible();
		await page.getByLabel('Date de début').fill('2027-03-20');
		await page.getByRole('button', { name: 'Suivant' }).click();
		await expect(page.getByRole('button', { name: 'Niveau 3' })).toBeVisible();
		await expect(page.getByText(/Aperçu/)).toBeVisible();
		await page.getByRole('button', { name: 'Suivant' }).click();
		await page.getByRole('button', { name: 'Créer et notifier' }).click();
		await expect(page.getByText(/notifi/i).first()).toBeVisible();

		await gotoApp(page, '/app/evenements/nouveau');
		await page.getByRole('button', { name: /Autre événement/ }).click();
		await page.getByLabel("Nom de l'événement").fill('Sarclage de la chapelle');
		await page.getByLabel('Date de début').fill('2027-03-21');
		await page.getByRole('button', { name: 'Suivant' }).click();
		await page.getByLabel('Toute la paroisse').uncheck();
		await page.getByRole('button', { name: 'Station Sainte-Anne' }).click();
		await expect(page.getByText(/Aperçu/)).toBeVisible();
		await page.getByRole('button', { name: 'Suivant' }).click();
		await page.getByRole('button', { name: 'Créer et notifier' }).click();
		await expect(page.getByText(/Sarclage de la chapelle/)).toBeVisible();
	});
});
