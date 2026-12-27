import { afterEach, describe, expect, it } from 'vitest';
import { ApiClientError } from '../client';
import { RATE_LIMIT_CODE_MESSAGE, RATE_LIMIT_LOGIN_MESSAGE } from '../rateLimit';
import { getDb, resetDb } from './db';
import { mockApi, setMockToken } from './mockApi';

async function login(identifiant: string, reset = true) {
	if (reset) await resetDb();
	const res = await mockApi.login(identifiant, 'Demo1234');
	setMockToken(res.token);
	return res.user;
}

describe('Sécurité — fuites et contrôles d’accès mock', () => {
	afterEach(() => {
		setMockToken(null);
	});

	it('rejette la 6ᵉ tentative de connexion dans la fenêtre avec 429', async () => {
		await resetDb();
		for (let i = 0; i < 5; i++) {
			await expect(mockApi.login('cure', 'mauvais')).rejects.toMatchObject({ status: 401 });
		}
		try {
			await mockApi.login('cure', 'mauvais');
			expect.fail('la 6ᵉ tentative aurait dû être limitée');
		} catch (err) {
			expect(err).toBeInstanceOf(ApiClientError);
			expect((err as ApiClientError).status).toBe(429);
			expect((err as ApiClientError).message).toBe(RATE_LIMIT_LOGIN_MESSAGE);
		}
	});

	it('rejette la 6ᵉ vérification de code dans la fenêtre avec 429', async () => {
		await login('catechiste1');
		const code = getDb().paiements.find((p) => p.statut === 'valide')!.code_inscription;
		for (let i = 0; i < 5; i++) {
			await mockApi.verifyInscriptionCode(code);
		}
		try {
			await mockApi.verifyInscriptionCode(code);
			expect.fail('la 6ᵉ vérification aurait dû être limitée');
		} catch (err) {
			expect((err as ApiClientError).status).toBe(429);
			expect((err as ApiClientError).message).toBe(RATE_LIMIT_CODE_MESSAGE);
		}
	});

	it('n’expose pas les tarifs ni les inscriptions d’autres familles', async () => {
		await login('catechiste1');
		await expect(mockApi.getYearSettings(2)).rejects.toMatchObject({ status: 403 });
		await expect(mockApi.getPaiements({})).rejects.toMatchObject({ status: 403 });

		await login('parent1', false);
		const enfants = await mockApi.getParentEnfants();
		const ownIds = new Set(enfants.map((e) => e.catechumene.id));
		const listed = await mockApi.getEnrollments({ per_page: 500 });
		expect(listed.data.length).toBeGreaterThan(0);
		expect(listed.data.every((e) => ownIds.has(e.catechumene.id))).toBe(true);

		const foreign = getDb().catechumenes.find((c) => !ownIds.has(c.id))!;
		await expect(mockApi.getCatechumene(foreign.id)).rejects.toMatchObject({ status: 403 });
		await expect(mockApi.getCatechumeneHistory(foreign.id)).rejects.toMatchObject({ status: 403 });
		await expect(mockApi.downloadAttestation(foreign.id)).rejects.toMatchObject({ status: 403 });
	});

	it('empêche un catéchumène de lire les notes ou le bulletin d’un autre élève', async () => {
		const me = await login('kt001');
		const mine = getDb().enrollments.find((e) => {
			const cat = getDb().catechumenes.find((c) => c.id === e.catechumene_id);
			return cat?.identifiant === me.identifiant;
		})!;
		const other = getDb().enrollments.find((e) => e.id !== mine.id)!;
		await expect(mockApi.getGrades(other.id)).rejects.toMatchObject({ status: 403 });
		await expect(mockApi.getAttendances(other.id)).rejects.toMatchObject({ status: 403 });
		await expect(mockApi.getUsers()).rejects.toMatchObject({ status: 403 });
		await expect(mockApi.getResults({})).rejects.toMatchObject({ status: 403 });
	});

	it('refuse au parent le bulletin d’un enfant qui n’est pas le sien', async () => {
		await login('cure');
		await mockApi.openDeliberation(2);
		await mockApi.closeYear(2);

		await login('parent1', false);
		const enfants = await mockApi.getParentEnfants();
		const ownEnrollmentIds = new Set(enfants.map((e) => e.enrollment.id));
		const foreign = getDb().enrollments.find(
			(e) => e.year_id === 2 && !ownEnrollmentIds.has(e.id)
		)!;
		await expect(mockApi.downloadBulletin(foreign.id)).rejects.toMatchObject({ status: 403 });
		const ownChildId = enfants[0]!.catechumene.id;
		const ownClosed = getDb().enrollments.find(
			(e) => e.year_id === 2 && e.catechumene_id === ownChildId
		)!;
		await expect(mockApi.downloadBulletin(ownClosed.id)).resolves.toBeInstanceOf(Blob);
	});
});
