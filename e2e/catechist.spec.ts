import { test, expect } from './fixtures';
import {
	captureFirstPaymentCode,
	gotoApp,
	loginAs,
	logout,
	todayIso,
	unlockClass
} from './helpers';

test.describe('Catéchiste — classe, présences et codes', () => {
	test('voit sa classe, masque les impayés et vérifie un code', async ({ page }) => {
		await loginAs(page, 'secretaire1');
		const code = await captureFirstPaymentCode(page);
		await logout(page);

		await loginAs(page, 'catechiste1');
		await gotoApp(page, '/app/ma-classe');
		await expect(page.getByRole('heading', { name: 'Ma classe' })).toBeVisible();
		await expect(page.getByText('Grâce Hounkpatin')).toHaveCount(0);
		await expect(page.getByText(/FCFA|montant/i)).toHaveCount(0);

		await page.getByRole('button', { name: 'Vérifier un code' }).click();
		await expect(page.getByRole('heading', { name: 'Vérifier un code' })).toBeVisible();
		await page.getByLabel('Code d’inscription').fill(code);
		await page.getByRole('button', { name: 'Vérifier', exact: true }).click();
		await expect(page.getByRole('dialog', { name: 'Vérifier un code' }).getByText('Payé')).toBeVisible();
		await expect(page.getByText(/FCFA|montant/i)).toHaveCount(0);

		await page.getByLabel('Code d’inscription').fill('INS-0000-INCONNU');
		await page.getByRole('button', { name: 'Vérifier', exact: true }).click();
		await expect(
			page
				.getByRole('dialog', { name: 'Vérifier un code' })
				.getByText('Code inconnu. Orientez la famille vers le secrétariat.')
		).toBeVisible();
	});

	test('crée une séance du jour et enregistre les présences', async ({ page }) => {
		await loginAs(page, 'cure');
		await unlockClass(page, 'Niveau 3 — Paroisse');
		await logout(page);

		await loginAs(page, 'catechiste1');
		await gotoApp(page, '/app/seances');
		await expect(page.getByRole('heading', { name: 'Séances & messes' })).toBeVisible();
		await page.getByLabel('Date').fill(todayIso());
		await page.getByLabel('Intitulé').fill('Séance E2E');
		await page.getByRole('button', { name: 'Créer' }).click();
		await expect(page.getByText('Séance créée')).toBeVisible();
		await expect(page.getByText('Séance E2E')).toBeVisible();

		await page.getByRole('link', { name: /Séance E2E/ }).click();
		await expect(page.getByRole('heading', { name: 'Saisie des présences' })).toBeVisible();
		await page.getByRole('button', { name: 'Tous présents' }).click();
		const firstAbsent = page.getByRole('button', { name: 'Absent', exact: true }).first();
		await firstAbsent.click();
		await page.getByRole('button', { name: 'Enregistrer' }).click();
		await expect(page.getByText('Présences enregistrées')).toBeVisible();
		await expect(page.getByText('Absents sans justification')).toBeVisible();
	});
});
