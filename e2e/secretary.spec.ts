import { test, expect } from './fixtures';
import { addDaysIso, gotoApp, loginAs, textbox, todayIso, yearsAgoIso } from './helpers';

test.describe('Secrétariat — inscription, dates et paiements', () => {
	test('impose le changement de mot de passe à la première connexion', async ({ page }) => {
		await page.goto('/login');
		await page.getByLabel('Identifiant').fill('secretaire1');
		await page.getByLabel('Mot de passe').fill('Demo1234');
		await page.getByRole('button', { name: 'Se connecter' }).click();
		await expect(page.getByRole('heading', { name: 'Changer le mot de passe' })).toBeVisible();
		await expect(page.getByText('Obligatoire à la première connexion.')).toBeVisible();
	});

	test('refuse les dates de naissance et de baptême invalides', async ({ page }) => {
		await loginAs(page, 'secretaire1');
		await gotoApp(page, '/app/inscription');
		await expect(page.getByRole('heading', { name: 'Nouvelle inscription' })).toBeVisible();

		await textbox(page, 'Nom').fill('TestDate');
		await textbox(page, 'Prénoms').fill('Validation');
		await page.getByLabel('Date de naissance').fill(addDaysIso(1));
		await page.getByRole('radio', { name: 'Non baptisé' }).check();
		await page.getByRole('button', { name: 'Continuer' }).click();
		await expect(
			page.getByText('La date de naissance ne peut pas être dans le futur.')
		).toBeVisible();

		await page.getByLabel('Date de naissance').fill(yearsAgoIso(3));
		await page.getByRole('button', { name: 'Continuer' }).click();
		await expect(
			page.getByText('Le catéchumène doit avoir au moins 5 ans à la date du jour.')
		).toBeVisible();

		await page.getByLabel('Date de naissance').fill('2016-04-12');
		await page.getByRole('radio', { name: 'Baptisé', exact: true }).check();
		await page.getByLabel('Date de baptême').fill(addDaysIso(2));
		await page.getByRole('button', { name: 'Continuer' }).click();
		await expect(
			page.getByText(
				'La date de baptême ne peut pas être dans le futur : elle doit être antérieure ou égale à aujourd’hui.'
			)
		).toBeVisible();

		await page.getByLabel('Date de baptême').fill('2016-04-11');
		await page.getByRole('button', { name: 'Continuer' }).click();
		await expect(
			page.getByText('La date de baptême ne peut pas être antérieure à la date de naissance.')
		).toBeVisible();
	});

	test('inscrit un catéchumène, encaisse le paiement et affiche le code', async ({ page }) => {
		const suffix = Date.now().toString().slice(-6);
		await loginAs(page, 'secretaire1');
		await gotoApp(page, '/app/inscription');
		await expect(page.getByRole('heading', { name: 'Nouvelle inscription' })).toBeVisible();

		await textbox(page, 'Nom').fill(`E2ENom${suffix}`);
		await textbox(page, 'Prénoms').fill('Amina');
		await page.getByLabel('Date de naissance').fill('2015-06-18');
		await page.getByRole('radio', { name: 'Non baptisé' }).check();
		await page.getByRole('button', { name: 'Continuer' }).click();

		await expect(page.getByRole('heading', { name: 'Parent / tuteur' })).toBeVisible();
		await page.getByLabel('Nom du parent').fill(`E2EParent${suffix}`);
		await page.getByLabel('Prénoms du parent').fill('Claire');
		await page.getByLabel('E-mail du parent').fill(`e2e.parent.${suffix}@demo.local`);
		await page.getByLabel('Téléphone').fill('97000000');
		await page.getByRole('button', { name: 'Continuer' }).click();

		await expect(page.getByRole('heading', { name: 'Site et niveau' })).toBeVisible();
		await page.getByLabel('Site').selectOption({ label: 'Paroisse Saint-Joseph' });
		await page.getByLabel('Niveau').selectOption({ label: 'Niveau 3' });
		await expect(page.getByText('Classe déduite :')).toContainText('Niveau 3 — Paroisse');
		await page.getByRole('button', { name: 'Continuer' }).click();

		await expect(page.getByRole('heading', { name: 'Paiement' })).toBeVisible();
		await page.getByLabel('Date de paiement').fill(todayIso());
		await page.getByRole('button', { name: 'Enregistrer l’inscription' }).click();

		await expect(page.getByRole('heading', { name: 'Inscription enregistrée' })).toBeVisible({
			timeout: 20_000
		});
		await expect(page.getByText(/INS-2026-\d{6}-[A-Z0-9]{4}/)).toBeVisible();
		await expect(page.getByText(/Reçu n°/)).toBeVisible();
		await expect(page.getByText(/Catéchumène :/)).toBeVisible();

		await gotoApp(page, '/app/paiements');
		await expect(page.getByRole('heading', { name: 'Paiements' })).toBeVisible();
		await page.getByPlaceholder('Nom, reçu, code…').fill(`E2ENom${suffix}`);
		await expect(page.getByText(`Amina E2ENom${suffix}`)).toBeVisible();
		await expect(page.getByText(/INS-2026-\d{6}-[A-Z0-9]{4}/).first()).toBeVisible();
	});

	test('encaisse une réinscription en attente de paiement', async ({ page }) => {
		await loginAs(page, 'secretaire1');
		await gotoApp(page, '/app/reinscriptions');
		await expect(page.getByRole('heading', { name: 'Réinscriptions' })).toBeVisible();
		await expect(page.getByText('Daniel Soglo')).toBeVisible();
		await page
			.locator('div')
			.filter({ hasText: 'Daniel Soglo' })
			.getByRole('button', { name: 'Encaisser' })
			.first()
			.click();
		await expect(page.getByRole('heading', { name: 'Encaisser la réinscription' })).toBeVisible();
		await page.getByRole('button', { name: 'Confirmer' }).click();
		await expect(page.getByText('Réinscription encaissée')).toBeVisible();
		await expect(page.getByText(/INS-2026-\d{6}-[A-Z0-9]{4}/)).toBeVisible();
	});
});
