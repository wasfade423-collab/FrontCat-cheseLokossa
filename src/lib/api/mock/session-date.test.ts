import { afterEach, describe, expect, it } from 'vitest';
import { ApiClientError } from '../client';
import { FUTURE_SESSION_MESSAGE, isFutureIso, todayIso } from '../../utils/dates';
import { resetDb } from './db';
import { mockApi, setMockToken } from './mockApi';

describe('Création de séance — date non future', () => {
	afterEach(() => {
		setMockToken(null);
	});

	async function login() {
		await resetDb();
		const res = await mockApi.login('catechiste1', 'Demo1234');
		setMockToken(res.token);
		expect(res.user.class_id).toBeTruthy();
		return res.user.class_id!;
	}

	it('refuse une date future avec 422 et un message clair', async () => {
		const classId = await login();
		const today = todayIso();
		const [year, month, day] = today.split('-');
		const future = `${Number(year) + 1}-${month}-${day}`;
		expect(isFutureIso(future, today)).toBe(true);

		try {
			await mockApi.createSession({ class_id: classId, date: future, type: 'seance' });
			expect.fail('la date future aurait dû être refusée');
		} catch (err) {
			expect(err).toBeInstanceOf(ApiClientError);
			const error = err as ApiClientError;
			expect(error.status).toBe(422);
			expect(error.message).toBe(FUTURE_SESSION_MESSAGE);
			expect(error.message).toMatch(/antérieure ou égale à aujourd/);
		}
	});

	it('accepte la date du jour', async () => {
		const classId = await login();
		const today = todayIso();
		const session = await mockApi.createSession({
			class_id: classId,
			date: today,
			type: 'seance',
			intitule: 'Séance du jour'
		});
		expect(session.date).toBe(today);
		expect(session.class_id).toBe(classId);
	});

	it('accepte une date passée', async () => {
		const classId = await login();
		const session = await mockApi.createSession({
			class_id: classId,
			date: '2024-03-12',
			type: 'messe',
			intitule: 'Messe passée'
		});
		expect(session.date).toBe('2024-03-12');
		expect(isFutureIso(session.date)).toBe(false);
	});
});
