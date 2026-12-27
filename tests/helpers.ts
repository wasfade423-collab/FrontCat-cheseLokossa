import type { Page } from '@playwright/test';
import { expect } from './fixtures';

export const MDP = process.env.TEST_PASSWORD ?? 'Demo1234';
export const SECRETARY_PASSWORD = 'Demo1234';

export const COMPTES = {
	cure: 'cure',
	directeur: 'directeur',
	catechiste1: 'catechiste1',
	catechiste2: 'catechiste2',
	responsable1: 'responsable1',
	admin: 'admin',
	secretaire: 'secretaire1',
	parent: 'parent1',
	parent2: 'parent2',
	mouvement: 'mouv1',
	catechumene: 'kt001'
} as const;

export const HOME_GREETING: Record<string, RegExp> = {
	cure: /Bonjour, Abbé/,
	directeur: /Bonjour, Comité paroissial/,
	catechiste1: /Bonjour, Fidèle/,
	catechiste2: /Bonjour, Bernadette/,
	responsable1: /Bonjour, Joseph/,
	admin: /Bonjour, Système Admin/,
	secretaire1: /Bonjour, Martine/,
	parent1: /Bonjour, Martine/,
	parent2: /Bonjour, Paul/,
	mouv1: /Bonjour,/,
	kt001: /Bonjour, Sènami/
};

export function todayIso(now = new Date()): string {
	const y = now.getFullYear();
	const m = String(now.getMonth() + 1).padStart(2, '0');
	const d = String(now.getDate()).padStart(2, '0');
	return `${y}-${m}-${d}`;
}

export async function waitForAppReady(page: Page): Promise<void> {
	await expect(page.getByText('Chargement…')).toHaveCount(0, { timeout: 20_000 });
}

export async function dismissBlockingModals(
	page: Page,
	opts: { waitForAppear?: boolean } = {}
): Promise<void> {
	const evalDialog = page.getByRole('dialog', { name: 'Nouvelle évaluation' });
	const eventDialog = page.getByRole('dialog', { name: 'Nouvel événement' });
	const ack = page.getByRole('button', { name: /j'ai pris connaissance/i });

	const modalVisible = async () =>
		(await evalDialog.isVisible().catch(() => false)) ||
		(await eventDialog.isVisible().catch(() => false)) ||
		(await ack.first().isVisible().catch(() => false));

	if (opts.waitForAppear && !(await modalVisible())) {
		await Promise.race([
			evalDialog.waitFor({ state: 'visible', timeout: 4_000 }),
			eventDialog.waitFor({ state: 'visible', timeout: 4_000 }),
			ack.first().waitFor({ state: 'visible', timeout: 4_000 })
		]).catch(() => undefined);
	}

	for (let i = 0; i < 4; i++) {
		if (await evalDialog.isVisible().catch(() => false)) {
			await evalDialog.getByRole('button', { name: /j'ai pris connaissance/i }).click();
			await evalDialog.waitFor({ state: 'hidden', timeout: 8_000 });
			continue;
		}
		if (await eventDialog.isVisible().catch(() => false)) {
			await eventDialog.getByRole('button', { name: /j'ai pris connaissance/i }).click();
			await eventDialog.waitFor({ state: 'hidden', timeout: 8_000 });
			continue;
		}
		if (await ack.first().isVisible().catch(() => false)) {
			await ack.first().click();
			continue;
		}
		return;
	}
}

export async function gotoApp(page: Page, path: string): Promise<void> {
	await page.goto(path);
	await waitForAppReady(page);
	await dismissBlockingModals(page);
}

/** Se connecte et ferme les fenêtres d'accueil (ex. « Nouvelle évaluation »). */
export async function login(page: Page, identifiant: string, mdp = MDP) {
	await page.goto('/login');
	await page.getByTestId('login-identifiant').fill(identifiant);
	await page.getByTestId('login-password').fill(mdp);
	await page.getByTestId('login-submit').click();

	if (identifiant === COMPTES.secretaire) {
		const changeHeading = page.getByRole('heading', { name: 'Changer le mot de passe' });
		const dashboard = page.getByRole('heading', { name: HOME_GREETING.secretaire1 });
		await expect(changeHeading.or(dashboard)).toBeVisible({ timeout: 20_000 });
		if (await changeHeading.isVisible()) {
			await page.getByLabel('Mot de passe actuel').fill(mdp);
			await page.getByLabel('Nouveau mot de passe').fill(mdp);
			await page.getByLabel('Confirmation').fill(mdp);
			await page.getByRole('button', { name: 'Enregistrer' }).click();
		}
	}

	await expect(page).toHaveURL(/\/app\//, { timeout: 20_000 });
	await waitForAppReady(page);
	await dismissBlockingModals(page, { waitForAppear: true });
}

export async function logout(page: Page): Promise<void> {
	const logoutButton = page.getByRole('button', { name: 'Déconnexion' });
	if (!(await logoutButton.isVisible().catch(() => false))) {
		const menu = page.getByRole('button', { name: 'Ouvrir / réduire le menu' });
		if (await menu.isVisible().catch(() => false)) await menu.click();
	}
	if (await logoutButton.isVisible().catch(() => false)) {
		await logoutButton.click();
	} else {
		await gotoApp(page, '/app/profil');
		await page.getByRole('button', { name: 'Déconnexion' }).click();
	}
	await expect(page.getByRole('heading', { name: 'Connexion' })).toBeVisible();
}

/** Vérifie qu'une page interdite renvoie « Accès non autorisé » et revient au tableau de bord. */
export async function expectAccesRefuse(page: Page, chemin: string) {
	await page.goto(chemin);
	await expect(
		page.getByTestId('toast').filter({ hasText: /accès non autorisé/i }).first()
	).toBeVisible();
	await expect(page).toHaveURL(/dashboard|mes-mouvements/);
}

export const estMobile = (page: Page) => (page.viewportSize()?.width ?? 1280) < 1024;

export function visibleClassRows(page: Page) {
	return page.locator('[data-testid="class-row"]:visible');
}

export function userRow(page: Page, identifiant: string) {
	return page.locator(`[data-testid="user-row"][data-identifiant="${identifiant}"]`);
}

export async function unlockClass(page: Page, className: string): Promise<void> {
	await gotoApp(page, '/app/validations');
	await expect(page.getByRole('heading', { name: 'Validations' })).toBeVisible();
	const row = page.getByTestId('validation-row').filter({ hasText: className });
	await expect(row).toHaveCount(1);
	// Les classes s'affichent avant getValidations : « Valider » peut apparaître trop tôt.
	const locked = row.getByTestId('validation-status');
	const unlocked = row.getByTestId('btn-valider');
	try {
		await locked.waitFor({ state: 'visible', timeout: 8_000 });
	} catch {
		await expect(unlocked).toBeVisible();
		return;
	}
	await row.getByRole('button', { name: 'Annuler la validation' }).click();
	await page.getByLabel('Motif').fill('Correction E2E des saisies');
	await page.getByRole('dialog').getByRole('button', { name: 'Annuler la validation' }).click();
	await expect(page.getByText('Validation annulée')).toBeVisible();
	await expect(row.getByTestId('btn-valider')).toBeVisible();
}

export async function closeCurrentYear(page: Page): Promise<void> {
	await gotoApp(page, '/app/cycle-annee');
	const openDelib = page.getByRole('button', { name: 'Ouvrir la délibération' });
	if (await openDelib.isVisible().catch(() => false)) {
		await openDelib.click();
		await expect(page.getByText('Délibération ouverte')).toBeVisible();
	}
	await expect(page.getByTestId('btn-cloturer')).toBeEnabled({ timeout: 20_000 });
	await page.getByTestId('btn-cloturer').click();
	await page.getByTestId('confirm-dialog-confirm').click();
	await expect(page.getByText('Année clôturée')).toBeVisible({ timeout: 20_000 });
}

export async function captureFirstPaymentCode(page: Page): Promise<string> {
	await gotoApp(page, '/app/paiements');
	await expect(page.getByRole('heading', { name: 'Paiements' })).toBeVisible();
	const code = page.getByText(/INS-2026-\d{6}-[A-Z0-9]{4}/).first();
	await expect(code).toBeVisible();
	const text = (await code.textContent()) ?? '';
	const match = text.match(/INS-2026-\d{6}-[A-Z0-9]{4}/);
	if (!match) throw new Error(`Code d'inscription introuvable dans « ${text} »`);
	return match[0];
}
