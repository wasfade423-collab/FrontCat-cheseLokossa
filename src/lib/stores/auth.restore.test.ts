import { del, set } from 'idb-keyval';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api, ApiClientError, type User } from '#lib/api';
import { auth } from './auth.svelte';

const TOKEN_KEY = 'catechese-auth-token';
const USER_KEY = 'catechese-auth-user';

const cached: User = {
	id: 3,
	nom: 'Kossi',
	prenoms: 'Afi',
	identifiant: 'catechiste1',
	role: 'catechiste',
	class_id: 1
};

describe('Étape 3 — restore hors-ligne', () => {
	beforeEach(async () => {
		await del(TOKEN_KEY);
		await del(USER_KEY);
		auth.user = null;
		auth.token = null;
		auth.ready = false;
	});

	afterEach(() => {
		vi.restoreAllMocks();
	});

	it('conserve la session et le profil local sur erreur réseau', async () => {
		await set(TOKEN_KEY, 'tok-offline');
		await set(USER_KEY, cached);
		vi.spyOn(api, 'me').mockRejectedValue(new TypeError('Failed to fetch'));

		await auth.restore();

		expect(auth.token).toBe('tok-offline');
		expect(auth.user).toEqual(cached);
	});

	it('conserve la session et le profil local sur timeout', async () => {
		await set(TOKEN_KEY, 'tok-timeout');
		await set(USER_KEY, cached);
		const timeout = new DOMException('The operation was aborted', 'AbortError');
		vi.spyOn(api, 'me').mockRejectedValue(timeout);

		await auth.restore();

		expect(auth.token).toBe('tok-timeout');
		expect(auth.user?.identifiant).toBe('catechiste1');
	});

	it('conserve la session et le profil local sur erreur 500', async () => {
		await set(TOKEN_KEY, 'tok-500');
		await set(USER_KEY, cached);
		vi.spyOn(api, 'me').mockRejectedValue(new ApiClientError(500, 'Erreur serveur'));

		await auth.restore();

		expect(auth.token).toBe('tok-500');
		expect(auth.user).toEqual(cached);
	});

	it('efface la session uniquement sur un vrai 401', async () => {
		await set(TOKEN_KEY, 'tok-401');
		await set(USER_KEY, cached);
		vi.spyOn(api, 'me').mockRejectedValue(new ApiClientError(401, 'Non authentifié'));

		await auth.restore();

		expect(auth.token).toBeNull();
		expect(auth.user).toBeNull();
	});

	it('en mode démo hors-ligne, restore conserve la session mock et le profil local', async () => {
		const { mockApi, setMockToken } = await import('#lib/api/mock/mockApi');
		const { resetDb } = await import('#lib/api/mock/db');
		await resetDb();
		Object.defineProperty(navigator, 'onLine', { configurable: true, value: false });

		const logged = await mockApi.login('catechiste1', 'Demo1234');
		await set(TOKEN_KEY, logged.token);
		await set(USER_KEY, logged.user);
		setMockToken(logged.token);

		auth.user = null;
		auth.token = null;
		await auth.restore();

		expect(auth.token).toBe(logged.token);
		expect(auth.user).toEqual(
			expect.objectContaining({ identifiant: 'catechiste1', id: logged.user.id })
		);
		setMockToken(null);
		Object.defineProperty(navigator, 'onLine', { configurable: true, value: true });
	});

	it('enregistre le profil local à la connexion', async () => {
		vi.spyOn(api, 'login').mockResolvedValue({ token: 'tok-login', user: cached });

		await auth.login('catechiste1', 'Demo1234');

		expect(auth.user).toEqual(cached);
		const { get } = await import('idb-keyval');
		expect(await get(USER_KEY)).toEqual(cached);
		expect(await get(TOKEN_KEY)).toBe('tok-login');
	});
});
