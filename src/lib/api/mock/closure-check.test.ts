import { afterEach, describe, expect, it } from 'vitest';
import { isBlockingClosureIssue } from '../types';
import { getDb, resetDb } from './db';
import { mockApi, setMockToken } from './mockApi';

async function login(identifiant: string, reset = true) {
	if (reset) await resetDb();
	const res = await mockApi.login(identifiant, 'Demo1234');
	setMockToken(res.token);
	return res.user;
}

function inscriptionPayload(nom: string, datePaiement: string, levelId = 1) {
	return {
		catechumene: {
			nom,
			prenoms: 'Nouveau',
			date_naissance: '2015-04-12',
			lieu_naissance: 'Lokossa',
			sexe: 'M' as const,
			est_baptise: false
		},
		parent: {
			nom,
			prenoms: 'Parent',
			email: `${nom.toLowerCase()}@demo.local`,
			lien: 'mere' as const
		},
		site_id: 1,
		level_id: levelId,
		paiement: {
			paye_inscription: true,
			paye_carte: true,
			mode: 'especes' as const,
			date_paiement: datePaiement
		}
	};
}

async function enrollLateStudents(names: string[], datePaiement: string, levelId = 1) {
	await login('secretaire1', false);
	const created = [];
	for (const nom of names) {
		created.push(await mockApi.createInscription(inscriptionPayload(nom, datePaiement, levelId)));
	}
	return created;
}

describe('Contrôle avant clôture — notes manquantes', () => {
	afterEach(() => {
		setMockToken(null);
	});

	it('n’attend pas de note d’un catéchumène inscrit après la date de l’évaluation', async () => {
		await login('cure');
		const late = await enrollLateStudents(['TardifUn', 'TardifDeux'], '2026-12-22', 3);
		expect(late).toHaveLength(2);
		expect(late.every((row) => row.enrollment.statut === 'active')).toBe(true);

		await login('cure', false);
		const issues = await mockApi.closureCheck(2);
		const noel = issues.find(
			(i) => i.code === 'notes_manquantes' && i.message.includes('Évaluation de Noël')
		);
		const careme = issues.find(
			(i) => i.code === 'notes_manquantes' && i.message.includes('Contrôle de Carême')
		);
		expect(noel).toBeUndefined();
		expect(careme).toBeUndefined();

		const paques = issues.find(
			(i) => i.code === 'notes_manquantes' && i.message.includes('Évaluation de Pâques')
		);
		expect(paques).toBeTruthy();
		expect(paques?.bloquant).toBe(false);
		expect(paques?.message).toMatch(/^2 note/);
		expect(issues.filter(isBlockingClosureIssue)).toEqual([]);
	});

	it('signale une note manquante comme avertissement non bloquant et autorise la clôture', async () => {
		await login('cure');
		const evaluation = getDb().evaluations.find((e) => e.intitule === 'Évaluation de Noël')!;
		const enrollment = getDb().enrollments.find((e) => e.year_id === 2 && e.statut === 'active')!;
		getDb().grades[evaluation.id] = (getDb().grades[evaluation.id] ?? []).filter(
			(g) => g.enrollment_id !== enrollment.id
		);

		const issues = await mockApi.closureCheck(2);
		const missing = issues.find((i) => i.code === 'notes_manquantes');
		expect(missing).toBeTruthy();
		expect(missing?.bloquant).toBe(false);
		expect(missing?.message).toContain('Évaluation de Noël');
		expect(issues.some(isBlockingClosureIssue)).toBe(false);

		await mockApi.openDeliberation(2);
		const recap = await mockApi.closeYear(2);
		expect(recap.promus + recap.maintenus + recap.archives).toBeGreaterThan(0);
		expect(getDb().years.find((y) => y.id === 2)?.statut).toBe('cloturee');
	});

	it('permet de clôturer 2026-2027 après deux inscriptions sans notes sur les anciennes évaluations', async () => {
		await login('cure');
		await enrollLateStudents(['ClotureA', 'ClotureB'], '2026-12-22', 3);

		await login('cure', false);
		await mockApi.openDeliberation(2);
		const issues = await mockApi.closureCheck(2);
		expect(issues.filter(isBlockingClosureIssue)).toEqual([]);

		const recap = await mockApi.closeYear(2);
		expect(recap.promus + recap.maintenus + recap.archives).toBeGreaterThan(0);
		expect(getDb().years.find((y) => y.id === 2)?.statut).toBe('cloturee');
		expect(getDb().years.find((y) => y.id === 3)?.libelle).toBe('2027-2028');
	});

	it('clôture 2027-2028 sans blocage absurde après une inscription tardive', async () => {
		await login('cure');
		await enrollLateStudents(['CycleA', 'CycleB'], '2026-12-22', 1);
		await login('cure', false);
		await mockApi.openDeliberation(2);
		await mockApi.closeYear(2);

		await mockApi.launchYear(3);
		const pending = getDb().enrollments.filter(
			(e) => e.year_id === 3 && e.statut === 'en_attente_paiement'
		);
		expect(pending.length).toBeGreaterThan(0);

		await login('secretaire1', false);
		for (const enrollment of pending.slice(0, 4)) {
			await mockApi.createReinscription({
				enrollment_id: enrollment.id,
				paye_inscription: true,
				paye_carte: false,
				mode: 'especes',
				date_paiement: '2027-09-14'
			});
		}

		await login('directeur', false);
		const evaluation = await mockApi.createEvaluation({
			year_id: 3,
			intitule: 'Évaluation de rentrée 2027',
			date: '2027-10-10',
			level_ids: [1, 2, 3, 4, 5],
			coefficient: 1
		});

		await enrollLateStudents(['RentreeTardive'], '2027-11-02', 1);

		await login('cure', false);
		for (const cls of getDb().classes.filter((c) => c.year_id === 3)) {
			await mockApi.validateScope({ scope: 'classe', id: cls.id, year_id: 3 });
		}
		await mockApi.openDeliberation(3);

		const issues = await mockApi.closureCheck(3);
		expect(issues.filter(isBlockingClosureIssue)).toEqual([]);
		const missing = issues.find(
			(i) => i.code === 'notes_manquantes' && i.evaluation_id === evaluation.id
		);
		expect(missing).toBeTruthy();
		expect(missing?.bloquant).toBe(false);
		expect(missing?.message).toMatch(/^4 note/);

		const recap = await mockApi.closeYear(3);
		expect(recap.promus + recap.maintenus + recap.archives).toBeGreaterThan(0);
		expect(getDb().years.find((y) => y.id === 3)?.statut).toBe('cloturee');
	});
});
