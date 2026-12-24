import { afterEach, describe, expect, it } from 'vitest';
import { ApiClientError } from '../client';
import { can, canAction } from '../../utils/permissions';
import { activeYear } from '../../utils/years';
import { getDb, resetDb } from './db';
import { mockApi, setMockToken } from './mockApi';

async function login(identifiant: string, reset = true) {
	if (reset) await resetDb();
	const res = await mockApi.login(identifiant, 'Demo1234');
	setMockToken(res.token);
	return res.user;
}

async function openYear2027() {
	await login('cure');
	await mockApi.openDeliberation(2);
	await mockApi.closeYear(2);
	await mockApi.launchYear(3);
	expect(getDb().years.find((y) => y.id === 3)?.libelle).toBe('2027-2028');
	expect(getDb().years.find((y) => y.id === 3)?.statut).toBe('ouverte');
}

async function payCatechistClass() {
	const catechiste = getDb().users.find((u) => u.identifiant === 'catechiste1')!;
	await login('secretaire1', false);
	const pending = getDb().enrollments.filter(
		(e) => e.class_id === catechiste.class_id && e.year_id === 3 && e.statut === 'en_attente_paiement'
	);
	expect(pending.length).toBeGreaterThan(0);
	for (const enrollment of pending) {
		await mockApi.createReinscription({
			enrollment_id: enrollment.id,
			paye_inscription: true,
			paye_carte: false,
			mode: 'especes',
			date_paiement: '2027-09-14'
		});
	}
	return { catechiste, pending };
}

describe('Évaluations — permissions, notifications et saisie 2027-2028', () => {
	afterEach(() => {
		setMockToken(null);
	});

	it('réserve la navigation et la gestion des évaluations au Directeur et au Curé', () => {
		expect(can('cure', '/app/evaluations')).toBe(true);
		expect(can('directeur', '/app/evaluations')).toBe(true);
		expect(can('catechiste', '/app/evaluations')).toBe(true);
		expect(canAction('directeur', 'gerer_evaluations')).toBe(true);
		expect(canAction('cure', 'gerer_evaluations')).toBe(true);
		expect(canAction('catechiste', 'gerer_evaluations')).toBe(false);
		expect(canAction('catechiste', 'saisir_notes')).toBe(true);
	});

	it('choisit l’année ouverte plutôt qu’une année préparée', () => {
		expect(
			activeYear([
				{ id: 2, libelle: '2026-2027', date_debut: '2026-09-14', date_fin: '2027-06-30', statut: 'ouverte' },
				{ id: 3, libelle: '2027-2028', date_debut: '2027-09-13', date_fin: '2028-06-30', statut: 'preparee' }
			])?.id
		).toBe(2);
		expect(
			activeYear([
				{ id: 2, libelle: '2026-2027', date_debut: '2026-09-14', date_fin: '2027-06-30', statut: 'cloturee' },
				{ id: 3, libelle: '2027-2028', date_debut: '2027-09-13', date_fin: '2028-06-30', statut: 'ouverte' }
			])?.libelle
		).toBe('2027-2028');
	});

	it('interdit au catéchiste de créer une évaluation', async () => {
		await login('catechiste1');
		try {
			await mockApi.createEvaluation({
				year_id: 2,
				intitule: 'Tentative catéchiste',
				date: '2026-12-20',
				level_ids: [1, 2, 3, 4, 5],
				coefficient: 1
			});
			expect.fail('la création aurait dû être refusée');
		} catch (err) {
			expect(err).toBeInstanceOf(ApiClientError);
			expect((err as ApiClientError).status).toBe(403);
		}
	});

	it('permet au Directeur et au Curé de créer une évaluation et notifie le catéchiste', async () => {
		await login('directeur');
		const byDirecteur = await mockApi.createEvaluation({
			year_id: 2,
			intitule: 'Évaluation comité',
			date: '2026-12-18',
			level_ids: [3],
			coefficient: 1
		});
		expect(byDirecteur.year_id).toBe(2);

		await login('catechiste1', false);
		const notifsDirecteur = await mockApi.getNotifications();
		const createdByDirecteur = notifsDirecteur.find((n) => n.evaluation_id === byDirecteur.id);
		expect(createdByDirecteur).toBeTruthy();
		expect(createdByDirecteur?.type).toBe('evaluation');
		expect(createdByDirecteur?.message).toMatch(/créée/);
		expect(createdByDirecteur?.message).toMatch(/saisir les notes/);

		await login('cure', false);
		const byCure = await mockApi.createEvaluation({
			year_id: 2,
			intitule: 'Évaluation curé',
			date: '2026-12-19',
			level_ids: [1, 2, 3, 4, 5],
			coefficient: 2
		});
		expect(byCure.intitule).toBe('Évaluation curé');

		await login('catechiste1', false);
		const notifsCure = await mockApi.getNotifications();
		expect(notifsCure.some((n) => n.evaluation_id === byCure.id && /Connectez-vous/.test(n.message))).toBe(
			true
		);
		const visible = await mockApi.getEvaluations({ year_id: 2 });
		expect(visible.some((e) => e.id === byDirecteur.id)).toBe(true);
		expect(visible.some((e) => e.id === byCure.id)).toBe(true);
	});

	it('notifie catéchistes, catéchumènes, parents et responsable local à la création', async () => {
		await login('directeur');
		const evaluation = await mockApi.createEvaluation({
			year_id: 2,
			intitule: 'Évaluation destinataires',
			date: '2026-12-21',
			level_ids: [1, 2, 3, 4, 5],
			coefficient: 1
		});

		await login('catechiste1', false);
		expect(
			(await mockApi.getNotifications()).some(
				(n) => n.evaluation_id === evaluation.id && n.type === 'evaluation'
			)
		).toBe(true);

		await login('kt001', false);
		const ktNotifs = await mockApi.getNotifications();
		expect(
			ktNotifs.some(
				(n) =>
					n.evaluation_id === evaluation.id &&
					n.type === 'evaluation' &&
					/Évaluation destinataires/.test(n.message)
			)
		).toBe(true);

		await login('parent1', false);
		const parentNotifs = await mockApi.getNotifications();
		expect(
			parentNotifs.some(
				(n) =>
					n.evaluation_id === evaluation.id &&
					n.type === 'evaluation' &&
					n.catechumene_id != null
			)
		).toBe(true);

		await login('responsable1', false);
		const responsableNotifs = await mockApi.getNotifications();
		expect(
			responsableNotifs.some(
				(n) => n.evaluation_id === evaluation.id && n.type === 'evaluation'
			)
		).toBe(true);
	});

	it('affiche l’évaluation de l’année 2027-2028 au catéchiste et enregistre les notes', async () => {
		await openYear2027();
		const { catechiste, pending } = await payCatechistClass();

		await login('catechiste1', false);
		const before = await mockApi.getEvaluations({ year_id: 3 });
		expect(before).toEqual([]);

		await login('directeur', false);
		const evaluation = await mockApi.createEvaluation({
			year_id: 3,
			intitule: 'Évaluation de rentrée 2027',
			date: '2027-10-10',
			level_ids: [1, 2, 3, 4, 5],
			coefficient: 2
		});
		expect(evaluation.year_id).toBe(3);

		await login('catechiste1', false);
		const me = await mockApi.me();
		expect(me.class_id).toBe(catechiste.class_id);
		const listed = await mockApi.getEvaluations({ year_id: 2 });
		expect(listed.some((e) => e.id === evaluation.id)).toBe(true);
		expect(listed.every((e) => e.year_id === 3)).toBe(true);

		const notifs = await mockApi.getNotifications();
		expect(notifs.some((n) => n.evaluation_id === evaluation.id && n.type === 'evaluation')).toBe(true);

		await login('responsable1', false);
		expect(
			(await mockApi.getNotifications()).some(
				(n) => n.evaluation_id === evaluation.id && n.type === 'evaluation'
			)
		).toBe(true);

		const paidWithParent = getDb().enrollments.find(
			(e) =>
				e.year_id === 3 &&
				e.statut === 'active' &&
				getDb().parentLinks.some((l) => l.catechumene_id === e.catechumene_id)
		);
		expect(paidWithParent).toBeTruthy();
		const parentLink = getDb().parentLinks.find((l) => l.catechumene_id === paidWithParent!.catechumene_id)!;
		const parentUser = getDb().users.find((u) => u.id === parentLink.parent_id)!;
		await login(parentUser.identifiant, false);
		expect(
			(await mockApi.getNotifications()).some(
				(n) => n.evaluation_id === evaluation.id && n.type === 'evaluation'
			)
		).toBe(true);

		const paidWithAccount = getDb().enrollments.find((e) => {
			if (e.year_id !== 3 || e.statut !== 'active') return false;
			const cat = getDb().catechumenes.find((c) => c.id === e.catechumene_id);
			return !!cat && getDb().users.some((u) => u.identifiant === cat.identifiant && u.role === 'catechumene');
		});
		if (paidWithAccount) {
			const cat = getDb().catechumenes.find((c) => c.id === paidWithAccount.catechumene_id)!;
			const catAccount = getDb().users.find((u) => u.identifiant === cat.identifiant)!;
			if (!catAccount.must_change_password) {
				await login(cat.identifiant, false);
				expect(
					(await mockApi.getNotifications()).some(
						(n) => n.evaluation_id === evaluation.id && n.type === 'evaluation'
					)
				).toBe(true);
			} else {
				expect(
					(getDb().notifications[catAccount.id] ?? []).some(
						(n) => n.evaluation_id === evaluation.id && n.type === 'evaluation'
					)
				).toBe(true);
			}
		}

		await login('catechiste1', false);
		const classe = await mockApi.getEnrollments({ class_id: me.class_id!, per_page: 200 });
		expect(classe.data.length).toBeGreaterThan(0);
		const items = classe.data.map((e, i) => ({
			enrollment_id: e.id,
			note: 12 + (i % 5),
			absent: false
		}));
		const saved = await mockApi.putEvaluationGrades(evaluation.id, me.class_id!, items);
		expect(saved).toHaveLength(items.length);

		const grades = await mockApi.getEvaluationGrades(evaluation.id, me.class_id!);
		expect(grades.every((g) => g.note != null && !g.absent)).toBe(true);

		const results = await mockApi.getResults({ class_id: me.class_id!, year_id: 3 });
		expect(results.length).toBeGreaterThan(0);
		expect(results.every((r) => r.moyenne != null)).toBe(true);

		const studentWithParent = classe.data.find((e) =>
			getDb().parentLinks.some((l) => l.catechumene_id === e.catechumene.id)
		);
		expect(studentWithParent).toBeTruthy();
		const student = studentWithParent!;
		const fiche = await mockApi.getGrades(student.id);
		expect(fiche.some((g) => g.evaluation_id === evaluation.id && g.note != null)).toBe(true);

		const catUser = getDb().users.find((u) => u.identifiant === student.catechumene.identifiant);
		if (catUser) {
			await login(student.catechumene.identifiant, false);
			const mesNotes = await mockApi.getGrades(student.id);
			expect(mesNotes.some((g) => g.intitule === 'Évaluation de rentrée 2027')).toBe(true);
		} else {
			await login('cure', false);
			const mesNotes = await mockApi.getGrades(student.id);
			expect(mesNotes.some((g) => g.intitule === 'Évaluation de rentrée 2027')).toBe(true);
		}

		const link = getDb().parentLinks.find((l) => l.catechumene_id === student.catechumene.id)!;
		const parent = getDb().users.find((u) => u.id === link.parent_id)!;
		await login(parent.identifiant, false);
		const parentNotes = await mockApi.getParentEnfantNotes(student.catechumene.id);
		expect(parentNotes.some((g) => g.evaluation_id === evaluation.id && g.note != null)).toBe(true);

		expect(pending.some((e) => e.id === student.id)).toBe(true);
	});

	it('refuse de créer une évaluation sur l’année clôturée 2026-2027', async () => {
		await openYear2027();
		await login('directeur', false);
		try {
			await mockApi.createEvaluation({
				year_id: 2,
				intitule: 'Mauvaise année',
				date: '2027-10-10',
				level_ids: [1, 2, 3, 4, 5],
				coefficient: 1
			});
			expect.fail('la création sur une année clôturée aurait dû être refusée');
		} catch (err) {
			expect((err as ApiClientError).status).toBe(422);
		}
	});
});
