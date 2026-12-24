import type { Page } from '@playwright/test';
import { expect } from './fixtures';

export const DEMO_PASSWORD = 'Demo1234';
export const SECRETARY_NEW_PASSWORD = 'Demo1234Sec';

export type DemoAccount =
	| 'cure'
	| 'directeur'
	| 'catechiste1'
	| 'catechiste2'
	| 'responsable1'
	| 'kt001'
	| 'admin'
	| 'parent1'
	| 'secretaire1';

const HOME_GREETING: Record<DemoAccount, string | RegExp> = {
	cure: /Bonjour, Abbé/,
	directeur: 'Bonjour, Comité paroissial',
	catechiste1: /Bonjour, Fidèle/,
	catechiste2: /Bonjour, Bernadette/,
	responsable1: /Bonjour, Joseph/,
	kt001: /Bonjour, Sènami/,
	admin: /Bonjour, Système Admin/,
	parent1: /Bonjour,/,
	secretaire1: /Bonjour, Martine/
};

export function todayIso(now = new Date()): string {
	const y = now.getFullYear();
	const m = String(now.getMonth() + 1).padStart(2, '0');
	const d = String(now.getDate()).padStart(2, '0');
	return `${y}-${m}-${d}`;
}

export function addDaysIso(days: number, now = new Date()): string {
	const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + days);
	return todayIso(next);
}

export function yearsAgoIso(years: number, now = new Date()): string {
	return todayIso(new Date(now.getFullYear() - years, now.getMonth(), now.getDate()));
}

export async function waitForAppReady(page: Page): Promise<void> {
	await expect(page.getByText('Chargement…')).toHaveCount(0, { timeout: 20_000 });
}

export async function dismissBlockingModals(page: Page): Promise<void> {
	const evalDialog = page.getByRole('dialog', { name: 'Nouvelle évaluation' });
	const eventDialog = page.getByRole('dialog', { name: 'Nouvel événement' });
	const appearUntil = Date.now() + 2_500;
	while (Date.now() < appearUntil) {
		if (
			(await evalDialog.isVisible().catch(() => false)) ||
			(await eventDialog.isVisible().catch(() => false))
		) {
			break;
		}
		await page.waitForTimeout(200);
	}

	for (let i = 0; i < 4; i++) {
		if (await evalDialog.isVisible().catch(() => false)) {
			await evalDialog.getByRole('button', { name: "J'ai pris connaissance" }).click();
			await evalDialog.waitFor({ state: 'hidden', timeout: 8_000 });
			continue;
		}
		if (await eventDialog.isVisible().catch(() => false)) {
			await eventDialog.getByRole('button', { name: "J'ai pris connaissance" }).click();
			await eventDialog.waitFor({ state: 'hidden', timeout: 8_000 });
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

export async function openLogin(page: Page): Promise<void> {
	await page.goto('/login');
	await expect(page.getByRole('heading', { name: 'Connexion' })).toBeVisible();
}

export async function fillLogin(page: Page, identifiant: string, password = DEMO_PASSWORD): Promise<void> {
	await page.getByLabel('Identifiant').fill(identifiant);
	await page.getByLabel('Mot de passe').fill(password);
	await page.getByRole('button', { name: 'Se connecter' }).click();
}

export async function changeSecretaryPassword(
	page: Page,
	current = DEMO_PASSWORD,
	next = SECRETARY_NEW_PASSWORD
): Promise<void> {
	await expect(page.getByRole('heading', { name: 'Changer le mot de passe' })).toBeVisible();
	await page.getByLabel('Mot de passe actuel').fill(current);
	await page.getByLabel('Nouveau mot de passe').fill(next);
	await page.getByLabel('Confirmation').fill(next);
	await page.getByRole('button', { name: 'Enregistrer' }).click();
	await expect(page.getByRole('heading', { name: HOME_GREETING.secretaire1 })).toBeVisible();
}

export async function loginAs(
	page: Page,
	identifiant: DemoAccount,
	options: { password?: string; skipSecretaryPasswordChange?: boolean } = {}
): Promise<void> {
	await openLogin(page);
	await fillLogin(page, identifiant, options.password ?? DEMO_PASSWORD);

	if (identifiant === 'secretaire1' && !options.skipSecretaryPasswordChange) {
		const changeHeading = page.getByRole('heading', { name: 'Changer le mot de passe' });
		const dashboard = page.getByRole('heading', { name: HOME_GREETING.secretaire1 });
		await expect(changeHeading.or(dashboard)).toBeVisible({ timeout: 20_000 });
		if (await changeHeading.isVisible()) {
			await changeSecretaryPassword(page, options.password ?? DEMO_PASSWORD);
		}
	} else {
		await expect(page.getByRole('heading', { name: HOME_GREETING[identifiant] })).toBeVisible({
			timeout: 20_000
		});
	}

	await waitForAppReady(page);
	await dismissBlockingModals(page);
}

export async function logout(page: Page): Promise<void> {
	const logoutButton = page.getByRole('button', { name: 'Déconnexion' });
	if (!(await logoutButton.isVisible().catch(() => false))) {
		await page.getByRole('button', { name: 'Ouvrir / réduire le menu' }).click();
	}
	await logoutButton.click();
	await expect(page.getByRole('heading', { name: 'Connexion' })).toBeVisible();
}

export function textbox(page: Page, label: string) {
	return page.getByRole('textbox', { name: new RegExp(`^${label}`) });
}

export async function unlockClass(page: Page, className: string): Promise<void> {
	await gotoApp(page, '/app/validations');
	await expect(page.getByRole('heading', { name: 'Validations' })).toBeVisible();
	const row = page.locator('div.rounded-xl.border').filter({
		has: page.getByText(className, { exact: true })
	});
	await expect(row).toHaveCount(1);
	await expect(row.getByText('Validé — verrouillé')).toBeVisible();
	await row.getByRole('button', { name: 'Annuler la validation' }).click();
	await page.getByLabel('Motif').fill('Correction E2E des saisies');
	await page.getByRole('dialog').getByRole('button', { name: 'Annuler la validation' }).click();
	await expect(page.getByText('Validation annulée')).toBeVisible();
	await expect(row.getByRole('button', { name: 'Valider' })).toBeVisible();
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
