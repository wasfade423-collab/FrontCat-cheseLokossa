import { afterEach, describe, expect, it } from 'vitest';
import { ApiClientError } from '../client';
import {
	BAPTISM_DATE_BEFORE_BIRTH_MESSAGE,
	BAPTISM_DATE_FUTURE_MESSAGE,
	BIRTH_DATE_MIN_AGE_MESSAGE,
	maxCatechumeneBirthDateIso,
	minusYearsIso,
	todayIso
} from '../../utils/dates';
import { getDb, resetDb } from './db';
import { mockApi, setMockToken } from './mockApi';

async function login(identifiant: string) {
	await resetDb();
	const res = await mockApi.login(identifiant, 'Demo1234');
	setMockToken(res.token);
	return res.user;
}

function isoPlusDays(iso: string, days: number): string {
	const [y, m, d] = iso.split('-').map(Number);
	const dt = new Date(y!, m! - 1, d! + days);
	const yy = dt.getFullYear();
	const mm = String(dt.getMonth() + 1).padStart(2, '0');
	const dd = String(dt.getDate()).padStart(2, '0');
	return `${yy}-${mm}-${dd}`;
}

function inscriptionPayload(overrides: {
	nom: string;
	date_naissance: string;
	est_baptise?: boolean;
	date_bapteme?: string;
}) {
	return {
		catechumene: {
			nom: overrides.nom,
			prenoms: 'TestDates',
			date_naissance: overrides.date_naissance,
			lieu_naissance: 'Cotonou',
			sexe: 'M' as const,
			est_baptise: overrides.est_baptise ?? false,
			date_bapteme: overrides.date_bapteme
		},
		parent: {
			nom: overrides.nom,
			prenoms: 'Parent',
			email: `${overrides.nom.toLowerCase()}@demo.local`,
			lien: 'mere' as const
		},
		site_id: 1,
		level_id: 1,
		paiement: {
			paye_inscription: true,
			paye_carte: true,
			mode: 'especes' as const,
			date_paiement: todayIso()
		}
	};
}

describe('Mock API — dates de naissance et de baptême', () => {
	afterEach(() => {
		setMockToken(null);
	});

	it('refuse une inscription avec une date de baptême dans le futur', async () => {
		await login('secretaire1');
		const today = todayIso();
		const future = isoPlusDays(today, 17);
		try {
			await mockApi.createInscription(
				inscriptionPayload({
					nom: 'BaptemeFutur',
					date_naissance: '2016-10-13',
					est_baptise: true,
					date_bapteme: future
				})
			);
			expect.fail('la date de baptême future aurait dû être refusée');
		} catch (err) {
			expect(err).toBeInstanceOf(ApiClientError);
			expect((err as ApiClientError).status).toBe(422);
			expect((err as ApiClientError).message).toBe(BAPTISM_DATE_FUTURE_MESSAGE);
		}
	});

	it('refuse une inscription avec une date de baptême antérieure à la naissance', async () => {
		await login('secretaire1');
		try {
			await mockApi.createInscription(
				inscriptionPayload({
					nom: 'BaptemeAvant',
					date_naissance: '2016-10-13',
					est_baptise: true,
					date_bapteme: '2016-10-12'
				})
			);
			expect.fail('la date de baptême antérieure à la naissance aurait dû être refusée');
		} catch (err) {
			expect(err).toBeInstanceOf(ApiClientError);
			expect((err as ApiClientError).status).toBe(422);
			expect((err as ApiClientError).message).toBe(BAPTISM_DATE_BEFORE_BIRTH_MESSAGE);
		}
	});

	it('accepte une inscription dont le baptême est entre la naissance et aujourd’hui', async () => {
		await login('secretaire1');
		const today = todayIso();
		const created = await mockApi.createInscription(
			inscriptionPayload({
				nom: 'BaptemeOk',
				date_naissance: '2016-10-13',
				est_baptise: true,
				date_bapteme: today
			})
		);
		expect(created.catechumene.date_bapteme).toBe(today);
		expect(created.catechumene.date_naissance).toBe('2016-10-13');
	});

	it('refuse une inscription d’un enfant de moins de 5 ans, y compris 5 ans moins 1 jour', async () => {
		await login('secretaire1');
		const today = todayIso();
		const underFive = isoPlusDays(maxCatechumeneBirthDateIso(today), 1);
		try {
			await mockApi.createInscription(
				inscriptionPayload({
					nom: 'TropJeune',
					date_naissance: underFive
				})
			);
			expect.fail('un enfant de moins de 5 ans aurait dû être refusé');
		} catch (err) {
			expect(err).toBeInstanceOf(ApiClientError);
			expect((err as ApiClientError).status).toBe(422);
			expect((err as ApiClientError).message).toBe(BIRTH_DATE_MIN_AGE_MESSAGE);
		}

		try {
			await mockApi.createInscription(
				inscriptionPayload({
					nom: 'NeTropTot',
					date_naissance: minusYearsIso(today, 1)
				})
			);
			expect.fail('un enfant de 1 an aurait dû être refusé');
		} catch (err) {
			expect((err as ApiClientError).status).toBe(422);
			expect((err as ApiClientError).message).toBe(BIRTH_DATE_MIN_AGE_MESSAGE);
		}
	});

	it('accepte une inscription à exactement 5 ans ou plus', async () => {
		await login('secretaire1');
		const today = todayIso();
		const exactlyFive = maxCatechumeneBirthDateIso(today);
		const created = await mockApi.createInscription(
			inscriptionPayload({
				nom: 'CinqAns',
				date_naissance: exactlyFive
			})
		);
		expect(created.catechumene.date_naissance).toBe(exactlyFive);

		const older = await mockApi.createInscription(
			inscriptionPayload({
				nom: 'PlusDeCinq',
				date_naissance: minusYearsIso(today, 8)
			})
		);
		expect(older.catechumene.date_naissance).toBe(minusYearsIso(today, 8));
	});

	it('refuse aussi createCatechumene et updateCatechumeneIdentite pour des dates invalides', async () => {
		const cure = await login('cure');
		const classId = getDb().classes.find((c) => c.year_id === 2)!.id;
		const today = todayIso();

		try {
			await mockApi.createCatechumene({
				class_id: classId,
				catechumene: {
					nom: 'CreateJeune',
					prenoms: 'Api',
					date_naissance: isoPlusDays(today, -10),
					lieu_naissance: 'Cotonou',
					sexe: 'F',
					contact_tuteur: 'Parent',
					est_baptise: false
				}
			});
			expect.fail('createCatechumene aurait dû refuser un enfant trop jeune');
		} catch (err) {
			expect((err as ApiClientError).status).toBe(422);
			expect((err as ApiClientError).message).toBe(BIRTH_DATE_MIN_AGE_MESSAGE);
		}

		const existing = getDb().catechumenes[0]!;
		try {
			await mockApi.updateCatechumeneIdentite(existing.id, {
				date_bapteme: isoPlusDays(today, 3),
				est_baptise: true
			});
			expect.fail('updateCatechumeneIdentite aurait dû refuser un baptême futur');
		} catch (err) {
			expect((err as ApiClientError).status).toBe(422);
			expect((err as ApiClientError).message).toBe(BAPTISM_DATE_FUTURE_MESSAGE);
		}

		const updated = await mockApi.updateCatechumeneIdentite(existing.id, {
			date_naissance: existing.date_naissance,
			date_bapteme: existing.date_naissance,
			est_baptise: true
		});
		expect(updated.date_bapteme).toBe(existing.date_naissance);
		expect(cure.role).toBe('cure');
	});
});
