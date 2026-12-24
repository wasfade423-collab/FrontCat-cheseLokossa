import { test, expect } from './fixtures';
import { gotoApp, loginAs } from './helpers';

test.describe("Cycle de l'année", () => {
	test('le curé ouvre la délibération, clôture 2026-2027 puis lance 2027-2028', async ({ page }) => {
		await loginAs(page, 'cure');
		await gotoApp(page, '/app/cycle-annee');
		await expect(page.getByRole('heading', { name: "Cycle de l'année" })).toBeVisible();
		await expect(page.getByText('Année affichée :')).toContainText('2026-2027');
		await expect(page.getByText('Ouverte', { exact: true })).toBeVisible();

		await page.getByRole('button', { name: 'Ouvrir la délibération' }).click();
		await expect(page.getByText('Délibération ouverte')).toBeVisible();
		await expect(page.getByText('En délibération', { exact: true })).toBeVisible();

		const closeButton = page.getByRole('button', { name: 'Clôturer', exact: true });
		await expect(closeButton).toBeEnabled({ timeout: 20_000 });
		await closeButton.click();
		await expect(page.getByRole('heading', { name: "Clôturer l'année ?" })).toBeVisible();
		await page.getByRole('button', { name: 'Clôturer', exact: true }).last().click();

		await expect(page.getByText('Année clôturée')).toBeVisible({ timeout: 20_000 });
		await expect(page.getByText('Clôture réussie')).toBeVisible();
		await expect(page.getByText(/promus/)).toBeVisible();
		await expect(page.getByText(/maintenus/)).toBeVisible();

		await page.getByRole('button', { name: /Voir l'année suivante \(2027-2028\)/ }).click();
		await expect(page.getByText('Année affichée :')).toContainText('2027-2028');
		await expect(page.getByText('Préparée', { exact: true })).toBeVisible();

		await page.getByRole('button', { name: "Lancer l'année" }).click();
		await expect(page.getByText('Année lancée')).toBeVisible();
		await expect(page.getByText('Année affichée :')).toContainText('2027-2028');
		await expect(page.getByText('Ouverte', { exact: true })).toBeVisible();
		await expect(page.getByText('Récapitulatif du lancement')).toBeVisible();
		await expect(page.getByText(/réinscriptions? payées?, \d+ en attente de paiement/)).toBeVisible();
	});
});
