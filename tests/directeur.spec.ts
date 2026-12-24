import { test, expect } from './fixtures';
import { COMPTES, gotoApp, login, logout, todayIso, unlockClass } from './helpers';

test.describe('C. Directeur / comité', () => {
	test('C1 : créer une date d’évaluation notifie les catéchistes', async ({ page }) => {
		const title = `E2E Contrôle ${Date.now().toString().slice(-5)}`;
		await login(page, COMPTES.directeur);
		await gotoApp(page, '/app/evaluations');
		await page.getByLabel('Intitulé').fill(title);
		await page.getByLabel('Date').fill(todayIso());
		await page.getByRole('button', { name: 'Créer' }).click();
		await expect(page.getByText(/catéchistes.*notifiés|notifiés/i)).toBeVisible();
		await expect(page.getByText(title)).toBeVisible();
	});

	test('C2 : la notification arrive chez le catéchiste', async ({ page }) => {
		const title = `E2E Notif ${Date.now().toString().slice(-5)}`;
		await login(page, COMPTES.directeur);
		await gotoApp(page, '/app/evaluations');
		await page.getByLabel('Intitulé').fill(title);
		await page.getByLabel('Date').fill(todayIso());
		await page.getByRole('button', { name: 'Créer' }).click();
		await expect(page.getByText(title)).toBeVisible();
		await logout(page);

		await page.goto('/login');
		await page.getByTestId('login-identifiant').fill(COMPTES.catechiste1);
		await page.getByTestId('login-password').fill('Demo1234');
		await page.getByTestId('login-submit').click();
		await expect(page.getByRole('heading', { name: 'Nouvelle évaluation' })).toBeVisible();
		await expect(page.getByText(new RegExp(title))).toBeVisible();
	});

	test('C3 + C4 : vue de délibération et motif obligatoire', async ({ page }) => {
		await login(page, COMPTES.cure);
		await unlockClass(page, 'Niveau 1 — Paroisse');
		await logout(page);

		await login(page, COMPTES.directeur);
		await gotoApp(page, '/app/deliberation');
		await expect(page.getByRole('tab', { name: 'Paroisse' })).toBeVisible();
		await expect(page.getByText(/automatique/i).first()).toBeVisible();
		await expect(page.getByText(/comité/i).first()).toBeVisible();
		await expect(page.getByText(/finale/i).first()).toBeVisible();
		await page.getByRole('button', { name: 'N1', exact: true }).click();
		const row = page.getByTestId('deliberation-row').first();
		await expect(row).toBeVisible();
		const auto = ((await row.getByTestId('decision-auto').textContent()) ?? '').toLowerCase();
		if (auto.includes('admis')) {
			await row.getByTestId('btn-refuser').click();
		} else {
			await row.getByTestId('btn-admettre').click();
		}
		await page.getByTestId('btn-enregistrer').click();
		await expect(page.getByText(/motif.*obligatoire|motif requis/i)).toBeVisible();
	});

	test('C5 : paramètres de l’année pré-remplis et figés après lancement', async ({ page }) => {
		await login(page, COMPTES.directeur);
		await gotoApp(page, '/app/parametres-annee');
		await expect(page.getByText(/Repris de 2025-2026/).first()).toBeVisible();
		await expect(page.getByText(/Figé le/)).toBeVisible();
		await expect(page.getByLabel('Seuil moyenne').first()).toBeDisabled();
		await expect(page.getByLabel('Seuil présence %').first()).toBeDisabled();
	});

	test('C6 : le poids des mouvements est pré-rempli et figé après lancement', async ({ page }) => {
		await login(page, COMPTES.directeur);
		await gotoApp(page, '/app/parametres-annee');
		const poids = page.getByLabel(/Poids de la présence aux mouvements/i);
		await expect(poids).toBeVisible();
		await expect(poids).toHaveValue('10');
		await expect(poids).toBeDisabled();
	});
});
