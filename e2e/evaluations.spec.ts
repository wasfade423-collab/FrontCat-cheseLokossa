import { test, expect } from './fixtures';
import { dismissBlockingModals, gotoApp, loginAs, logout, todayIso, unlockClass } from './helpers';

test.describe('Évaluations — création, notifications et notes', () => {
	test('le directeur crée une évaluation, le catéchiste est notifié puis saisit une note', async ({
		page
	}) => {
		const title = `E2E Contrôle ${Date.now().toString().slice(-5)}`;

		await loginAs(page, 'directeur');
		await gotoApp(page, '/app/evaluations');
		await expect(page.getByRole('heading', { name: 'Évaluations' })).toBeVisible();
		await expect(page.getByText('Année 2026-2027')).toBeVisible();
		await page.getByLabel('Intitulé').fill(title);
		await page.getByLabel('Date').fill(todayIso());
		await page.getByLabel('Coefficient').fill('2');
		await page.getByRole('button', { name: 'Créer' }).click();
		await expect(
			page.getByText('Évaluation créée. Les catéchistes concernés ont été notifiés.')
		).toBeVisible();
		await expect(page.getByText(title)).toBeVisible();
		await logout(page);

		await page.goto('/login');
		await page.getByLabel('Identifiant').fill('catechiste1');
		await page.getByLabel('Mot de passe').fill('Demo1234');
		await page.getByRole('button', { name: 'Se connecter' }).click();
		await expect(page.getByRole('heading', { name: /Bonjour, Fidèle/ })).toBeVisible();
		await expect(page.getByRole('heading', { name: 'Nouvelle évaluation' })).toBeVisible();
		await expect(page.getByText(new RegExp(`« ${title} »`))).toBeVisible();
		await page.getByRole('button', { name: "J'ai pris connaissance" }).click();
		await dismissBlockingModals(page);

		await gotoApp(page, '/app/notifications');
		await expect(page.getByRole('heading', { name: 'Notifications' })).toBeVisible();
		await expect(page.getByText(title)).toBeVisible();
		await logout(page);

		await loginAs(page, 'cure');
		await gotoApp(page, '/app/evaluations');
		await expect(page.getByRole('heading', { name: 'Créer une évaluation' })).toBeVisible();
		await unlockClass(page, 'Niveau 3 — Paroisse');
		await logout(page);

		await loginAs(page, 'catechiste1');
		await gotoApp(page, '/app/notes');
		await expect(page.getByRole('heading', { name: 'Saisie des notes' })).toBeVisible();
		await page.getByRole('combobox', { name: 'Évaluation' }).selectOption({ label: title });
		await expect(page.getByText('Validé — verrouillé')).toHaveCount(0);
		const firstNote = page.getByLabel('Note / 20').first();
		await expect(firstNote).toBeEnabled();
		await firstNote.fill('16');
		await page.getByRole('button', { name: 'Enregistrer' }).click();
		await expect(page.getByText('Notes enregistrées')).toBeVisible();
	});

	test('le curé peut aussi créer une évaluation', async ({ page }) => {
		const title = `E2E Curé ${Date.now().toString().slice(-5)}`;
		await loginAs(page, 'cure');
		await gotoApp(page, '/app/evaluations');
		await expect(page.getByRole('heading', { name: 'Créer une évaluation' })).toBeVisible();
		await page.getByLabel('Intitulé').fill(title);
		await page.getByLabel('Date').fill(todayIso());
		await page.getByRole('button', { name: 'Créer' }).click();
		await expect(page.getByText(title)).toBeVisible();
	});
});
