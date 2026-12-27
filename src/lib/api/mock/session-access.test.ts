import { afterEach, describe, expect, it } from 'vitest';
import { ApiClientError } from '../client';
import { getDb, resetDb } from './db';
import { mockApi, setMockToken } from './mockApi';

async function login(identifiant: string) {
	await resetDb();
	const res = await mockApi.login(identifiant, 'Demo1234');
	setMockToken(res.token);
	return res.user;
}

describe('Accès aux séances d’une autre classe', () => {
	afterEach(() => {
		setMockToken(null);
	});

	it('refuse en 403 la séance d’une autre classe pour un catéchiste', async () => {
		const user = await login('catechiste1');
		expect(user.class_id).toBeTruthy();
		const foreign = getDb().sessions.find((s) => s.class_id !== user.class_id);
		expect(foreign).toBeTruthy();

		await expect(mockApi.getSessions({ class_id: foreign!.class_id })).rejects.toMatchObject({
			status: 403,
			message: 'Accès non autorisé'
		});

		try {
			await mockApi.getSessionAttendances(foreign!.id);
			expect.fail('la lecture des présences aurait dû être refusée');
		} catch (err) {
			expect(err).toBeInstanceOf(ApiClientError);
			expect((err as ApiClientError).status).toBe(403);
			expect((err as ApiClientError).message).toBe('Accès non autorisé');
		}

		const own = await mockApi.getSessions({ class_id: user.class_id! });
		expect(own.length).toBeGreaterThan(0);
		expect(own.every((s) => s.class_id === user.class_id)).toBe(true);
		await expect(mockApi.getSessionAttendances(own[0]!.id)).resolves.toBeDefined();
	});
});
