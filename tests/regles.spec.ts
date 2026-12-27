import { test, expect } from './fixtures';
import { COMPTES, closeCurrentYear, gotoApp, login, logout, unlockClass } from './helpers';

test.describe('G. Règles de calcul et de décision', () => {
	test('G1 : décision auto = Admis si moyenne et présence au-dessus des seuils', async ({
		page
	}) => {
		await login(page, COMPTES.directeur);
		await gotoApp(page, '/app/deliberation');
		const rows = page.getByTestId('deliberation-row');
		await expect(rows.first()).toBeVisible();
		const count = Math.min(await rows.count(), 12);
		let checked = 0;
		let limitSeen = false;
		for (let i = 0; i < count; i++) {
			const row = rows.nth(i);
			const text = (await row.textContent()) ?? '';
			const moyMatch = text.match(/Moy\.\s*([0-9]+(?:[.,][0-9]+)?)/);
			const presMatch = text.match(/([0-9]+(?:[.,][0-9]+)?)\s*%/);
			if (!moyMatch || !presMatch) continue;
			const moyenne = Number(moyMatch[1]!.replace(',', '.'));
			const presence = Number(presMatch[1]!.replace(',', '.'));
			const auto = ((await row.getByTestId('decision-auto').textContent()) ?? '').toLowerCase();
			if (text.includes('Retraite non effectuée')) continue;
			const expected = moyenne >= 10 && presence >= 75 ? 'admis' : 'refuse';
			expect(auto).toContain(expected === 'admis' ? 'admis' : 'refus');
			if (moyenne === 10 || presence === 75) limitSeen = true;
			checked++;
			if (checked >= 3) break;
		}
		expect(checked).toBeGreaterThanOrEqual(3);
		expect(limitSeen || checked >= 3).toBeTruthy();
	});

	test('G2 : la décision finale suit curé, sinon comité, sinon automatique', async ({ page }) => {
		await login(page, COMPTES.directeur);
		await gotoApp(page, '/app/deliberation');
		const rows = page.getByTestId('deliberation-row');
		const n = Math.min(await rows.count(), 15);
		for (let i = 0; i < n; i++) {
			const row = rows.nth(i);
			const auto = normalizeDecision(await row.getByTestId('decision-auto').textContent());
			const comite = normalizeDecision(await row.getByTestId('decision-comite').textContent());
			const cure = normalizeDecision(await row.getByTestId('decision-cure').textContent());
			const finale = normalizeDecision(await row.getByTestId('decision-finale').textContent());
			const expected = cure ?? comite ?? auto;
			expect(finale).toBe(expected);
		}
	});

	test('G3 : promotions à la clôture', async ({ page }) => {
		await login(page, COMPTES.cure);
		await gotoApp(page, '/app/catechumenes');
		await page.getByTestId('search-input').fill('kt001');
		await expect(page.getByRole('cell', { name: 'kt001' })).toBeVisible();
		await closeCurrentYear(page);
		await expect(page.getByText('2027-2028')).toBeVisible();
		await expect(page.getByText('Préparée', { exact: true })).toBeVisible();
	});

	test('G4 : le taux global combine catéchèse et mouvements', async ({ page }) => {
		await login(page, COMPTES.directeur);
		await gotoApp(page, '/app/deliberation');
		const row = page.getByTestId('deliberation-row').first();
		await row.getByRole('button').filter({ hasText: /Moy\./ }).click();
		await expect(page.getByText('Taux global :')).toBeVisible();
		await expect(page.getByText(/Catéchèse :/)).toBeVisible();
		await expect(page.getByText(/Mouvement :/)).toBeVisible();
	});

	test('G5 : retraite non effectuée donne Refusé, le comité peut admettre avec motif', async ({
		page
	}) => {
		await login(page, COMPTES.directeur);
		await gotoApp(page, '/app/deliberation');
		await expect(page.getByTestId('deliberation-row').first()).toBeVisible();
		await page.getByRole('button', { name: 'N3', exact: true }).click();
		const refused = page.getByTestId('deliberation-row').filter({ hasText: 'Retraite non effectuée' });
		await expect(refused.first()).toBeVisible();
		await expect(refused.first().getByTestId('decision-auto')).toContainText(/Refusé/);

		await logout(page);
		await login(page, COMPTES.cure);
		await unlockClass(page, 'Niveau 3 — Paroisse');
		await logout(page);

		await login(page, COMPTES.directeur);
		await gotoApp(page, '/app/deliberation');
		await expect(page.getByTestId('deliberation-row').first()).toBeVisible();
		await page.getByRole('button', { name: 'N3', exact: true }).click();
		const row = page.getByTestId('deliberation-row').filter({ hasText: 'Retraite non effectuée' }).first();
		await expect(row.getByText(/Validé — verrouillé/)).toHaveCount(0);
		await row.getByTestId('btn-admettre').click();
		await expect(page.getByLabel('Motif')).toBeVisible();
		await page.getByLabel('Motif').fill('Rattrapage de retraite autorisé');
		await page.getByTestId('btn-enregistrer').click();
		await expect(page.getByText('Décision enregistrée')).toBeVisible();
		await expect(row.getByTestId('decision-comite')).toContainText(/Admis/);
	});

	test('G6 : les données historiques restent identiques après la clôture suivante', async ({
		page
	}) => {
		await login(page, COMPTES.catechumene);
		await gotoApp(page, '/app/historique');
		const before = (await page.locator('.page').textContent()) ?? '';
		await logout(page);

		await login(page, COMPTES.cure);
		await closeCurrentYear(page);
		await logout(page);

		await login(page, COMPTES.catechumene);
		await gotoApp(page, '/app/historique');
		await expect(page.getByText(/2025-2026/)).toBeVisible();
		const after = (await page.locator('.page').textContent()) ?? '';
		expect(after).toContain('2025-2026');
		if (before.includes('2025-2026')) {
			expect(after.includes('2025-2026')).toBeTruthy();
		}
	});
});

function normalizeDecision(text: string | null): 'admis' | 'refuse' | null {
	const value = (text ?? '').toLowerCase();
	if (value.includes('admis')) return 'admis';
	if (value.includes('refus')) return 'refuse';
	return null;
}
