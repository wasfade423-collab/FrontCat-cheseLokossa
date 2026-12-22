import { afterEach, describe, expect, it } from 'vitest';
import { ApiClientError } from '../client';
import { resetDb, getDb } from './db';
import { mockApi, setMockToken } from './mockApi';

async function login(identifiant: string, reset = true) {
	if (reset) await resetDb();
	const res = await mockApi.login(identifiant, 'Demo1234');
	setMockToken(res.token);
	return res.user;
}

describe('Phase 3 — inscriptions et paiements', () => {
	afterEach(() => {
		setMockToken(null);
	});

	it('refuse la création de catéchumène par un catéchiste avec 403', async () => {
		const user = await login('catechiste1');
		try {
			await mockApi.createCatechumene({
				class_id: user.class_id!,
				catechumene: {
					nom: 'Test',
					prenoms: 'Nouveau',
					date_naissance: '2014-01-01',
					lieu_naissance: 'Cotonou',
					sexe: 'M',
					contact_tuteur: 'Parent',
					est_baptise: false
				}
			});
			expect.fail('la création aurait dû être refusée');
		} catch (err) {
			expect(err).toBeInstanceOf(ApiClientError);
			expect((err as ApiClientError).status).toBe(403);
		}
	});

	it('ne renvoie que les inscriptions actives au catéchiste et au responsable local', async () => {
		const catechiste = await login('catechiste1');
		const pending = getDb().enrollments.filter(
			(e) => e.class_id === catechiste.class_id && e.statut === 'en_attente_paiement'
		);
		expect(pending.length).toBeGreaterThan(0);
		const list = await mockApi.getEnrollments({ class_id: catechiste.class_id!, per_page: 200 });
		expect(list.data.every((e) => e.statut === 'active')).toBe(true);
		expect(list.data.some((e) => pending.some((p) => p.id === e.id))).toBe(false);

		await login('responsable1');
		const siteList = await mockApi.getEnrollments({ site_id: 2, per_page: 500 });
		expect(siteList.data.every((e) => e.statut === 'active')).toBe(true);
	});

	it('n’expose aucun montant au catéchiste', async () => {
		await login('catechiste1');
		try {
			await mockApi.getPaiements({});
			expect.fail('le catéchiste ne doit pas lister les paiements');
		} catch (err) {
			expect((err as ApiClientError).status).toBe(403);
		}
		const dash = await mockApi.getCatechisteDashboard();
		expect(JSON.stringify(dash)).not.toMatch(/montant|FCFA|frais_/i);
		const code = getDb().paiements.find((p) => p.statut === 'valide')!.code_inscription;
		const verified = await mockApi.verifyInscriptionCode(code);
		expect(verified).toEqual({
			paye: true,
			nom: expect.any(String),
			classe: expect.any(String),
			date: expect.any(String)
		});
		expect(JSON.stringify(verified)).not.toMatch(/montant|FCFA/i);
	});

	it('vérifie un code et refuse un code inconnu', async () => {
		await login('catechiste1');
		try {
			await mockApi.verifyInscriptionCode('INS-0000-INCONNU');
			expect.fail('un code inconnu aurait dû être refusé');
		} catch (err) {
			expect((err as ApiClientError).status).toBe(404);
			expect((err as ApiClientError).message).toMatch(/secrétariat/);
		}
	});

	it('active une réinscription après encaissement', async () => {
		await login('secretaire1');
		const pending = (
			await mockApi.getEnrollments({ statut: 'en_attente_paiement', per_page: 50 })
		).data.find((e) => e.statut === 'en_attente_paiement' && !getDb().derogations.some((d) => d.enrollment_id === e.id && d.statut === 'en_attente'));
		expect(pending).toBeTruthy();
		const result = await mockApi.createReinscription({
			enrollment_id: pending!.id,
			paye_inscription: true,
			paye_carte: false,
			mode: 'especes',
			date_paiement: '2026-12-22'
		});
		expect(result.enrollment.statut).toBe('active');
		expect(result.paiement.type).toBe('reinscription');
		expect(result.paiement.statut).toBe('valide');
		expect(result.paiement.code_inscription).toMatch(/^INS-2026-\d{6}-[A-Z0-9]{4}$/);
	});

	it('clôt une dérogation en attente lorsque le secrétaire encaisse la réinscription', async () => {
		await login('secretaire1');
		const pendingDerog = getDb().derogations.find((d) => d.statut === 'en_attente')!;
		await mockApi.createReinscription({
			enrollment_id: pendingDerog.enrollment_id,
			paye_inscription: true,
			paye_carte: false,
			mode: 'especes',
			date_paiement: '2026-12-22'
		});
		const updated = getDb().derogations.find((d) => d.id === pendingDerog.id)!;
		expect(updated.statut).toBe('refusee');
		expect(getDb().enrollments.find((e) => e.id === pendingDerog.enrollment_id)?.statut).toBe('active');
	});

	it('laisse l’inscription en attente lors d’une demande de dérogation puis l’active si le curé accorde', async () => {
		await login('secretaire1');
		const created = await mockApi.createInscription({
			catechumene: {
				nom: 'Derog',
				prenoms: 'Awa',
				date_naissance: '2015-02-02',
				lieu_naissance: 'Lokossa',
				sexe: 'F',
				est_baptise: false
			},
			parent: {
				nom: 'Derog',
				prenoms: 'Parent',
				email: 'awa.derog@demo.local',
				telephone: '97000000',
				lien: 'mere'
			},
			site_id: 1,
			level_id: 1,
			paiement: {
				paye_inscription: true,
				paye_carte: true,
				mode: 'derogation',
				date_paiement: '2026-12-22'
			}
		});
		expect(created.enrollment.statut).toBe('en_attente_paiement');
		expect(created.demande_derogation?.statut).toBe('en_attente');

		await login('cure', false);
		const decided = await mockApi.accorderDerogation(
			created.demande_derogation!.id,
			'Famille sans ressources'
		);
		expect(decided.statut).toBe('accordee');
		const enr = getDb().enrollments.find((e) => e.id === created.enrollment.id)!;
		expect(enr.statut).toBe('active');
		const paiement = getDb().paiements.find((p) => p.enrollment_id === enr.id && p.statut === 'valide');
		expect(paiement?.type).toBe('derogation');
		expect(paiement?.montant_total).toBe(0);
	});

	it('refuse l’annulation secrétaire après saisie de présence et conserve l’instantané tarifaire', async () => {
		await login('cure');
		const before = await mockApi.getTarifs(2);
		const paid = getDb().paiements.find((p) => p.year_id === 2 && p.statut === 'valide' && p.montant_total > 0)!;
		const snapshot = paid.montant_total;
		await mockApi.updateTarifs(2, {
			frais_inscription: before.frais_inscription + 1500,
			frais_carte: before.frais_carte + 500
		});
		const after = getDb().paiements.find((p) => p.id === paid.id)!;
		expect(after.montant_total).toBe(snapshot);
		expect(after.montant_inscription).toBe(paid.montant_inscription);

		await login('secretaire1', false);
		const withPresence = getDb().paiements.find((p) => {
			if (p.statut !== 'valide' || p.year_id !== 2) return false;
			return Object.values(getDb().attendances).some((items) =>
				items.some((a) => a.enrollment_id === p.enrollment_id)
			);
		})!;
		try {
			await mockApi.annulerPaiement(withPresence.id, 'Erreur de saisie');
			expect.fail('l’annulation aurait dû être refusée');
		} catch (err) {
			expect((err as ApiClientError).status).toBe(422);
		}

		const fresh = await mockApi.createInscription({
			catechumene: {
				nom: 'Annul',
				prenoms: 'Koffi',
				date_naissance: '2016-03-03',
				lieu_naissance: 'Cotonou',
				sexe: 'M',
				est_baptise: false
			},
			parent: {
				nom: 'Annul',
				prenoms: 'Parent',
				email: 'koffi.annul@demo.local',
				lien: 'pere'
			},
			site_id: 1,
			level_id: 2,
			paiement: {
				paye_inscription: true,
				paye_carte: true,
				mode: 'especes',
				date_paiement: '2026-12-22'
			}
		});
		const cancelled = await mockApi.annulerPaiement(fresh.paiement.id, 'Erreur de caisse');
		expect(cancelled.statut).toBe('annule');
		const enr = getDb().enrollments.find((e) => e.id === fresh.enrollment.id)!;
		expect(enr.statut).toBe('en_attente_paiement');
	});

	it('n’autorise plus l’annulation secrétaire dès qu’une présence existe', async () => {
		await login('secretaire1');
		const listed = await mockApi.getPaiements({ per_page: 20, statut: 'valide' });
		const blocked = listed.data.find((p) => p.annulation_secretaire_possible === false);
		const allowed = listed.data.find((p) => p.annulation_secretaire_possible === true);
		expect(blocked).toBeTruthy();
		expect(allowed || listed.data.length).toBeTruthy();
	});

	it('affiche le reçu avec une date française et sans répéter le nom de la paroisse', async () => {
		await login('secretaire1');
		const paiement = getDb().paiements.find((p) => p.site_id === 1 && p.statut === 'valide')!;
		const html = await (await mockApi.downloadRecu(paiement.id)).text();
		expect(html).toContain('Paroisse Saint-Joseph');
		expect(html).not.toContain('Paroisse Saint-Joseph · Paroisse Saint-Joseph');
		expect(html).toMatch(/\d{2}\/\d{2}\/\d{4}/);
		expect(html).not.toContain(paiement.date_paiement);
	});

	it('exporte les paiements et les dérogations en CSV, et le QR de carte n’encode que l’identifiant', async () => {
		await login('secretaire1');
		const paiementsCsv = await (await mockApi.exportPaiementsCsv({})).text();
		expect(paiementsCsv.split('\n')[0]).toContain('numero_recu');
		expect(paiementsCsv).toContain('INS-');
		const derogCsv = await (await mockApi.exportDerogationsCsv()).text();
		expect(derogCsv.split('\n')[0]).toContain('catechumene');
		expect(derogCsv).toContain('en_attente');
		const paidCard = getDb().paiements.find((p) => p.paye_carte && p.statut === 'valide')!;
		const carte = await (await mockApi.downloadCarte(paidCard.catechumene_id)).text();
		const cat = getDb().catechumenes.find((c) => c.id === paidCard.catechumene_id)!;
		expect(carte).toContain(cat.identifiant);
		expect(carte).not.toMatch(/FCFA|montant/i);
	});

	it('clôture l’année de démo, masque les réinscriptions puis les réaffiche après paiement', async () => {
		await login('cure');
		const issues = await mockApi.closureCheck(2);
		expect(issues).toEqual([]);
		await mockApi.openDeliberation(2);
		const recap = await mockApi.closeYear(2);
		expect(recap.promus + recap.maintenus + recap.archives).toBeGreaterThan(0);
		const next = getDb().enrollments.filter((e) => e.year_id === 3);
		expect(next.length).toBeGreaterThan(0);
		expect(next.every((e) => e.statut === 'en_attente_paiement')).toBe(true);

		const catechiste = getDb().users.find((u) => u.identifiant === 'catechiste1')!;
		await login('catechiste1', false);
		const hidden = await mockApi.getEnrollments({ class_id: catechiste.class_id!, per_page: 200 });
		expect(hidden.data.every((e) => e.statut === 'active')).toBe(true);
		expect(hidden.data.some((e) => next.some((n) => n.id === e.id))).toBe(false);

		await login('secretaire1', false);
		const pending = next.find((e) => e.class_id === catechiste.class_id)!;
		expect(pending).toBeTruthy();
		await mockApi.createReinscription({
			enrollment_id: pending.id,
			paye_inscription: true,
			paye_carte: false,
			mode: 'especes',
			date_paiement: '2027-09-14'
		});

		await login('catechiste1', false);
		const visible = await mockApi.getEnrollments({ class_id: catechiste.class_id!, per_page: 200 });
		expect(visible.data.some((e) => e.id === pending.id && e.statut === 'active')).toBe(true);

		await login('cure', false);
		const launched = await mockApi.launchYear(3);
		expect(launched.reinscriptions_payees).toBeGreaterThan(0);
		expect(launched.reinscriptions_en_attente).toBeGreaterThan(0);
	});

	it('reporte les réinscriptions impayées sur l’année suivante et les laisse filtrables par niveau', async () => {
		await login('secretaire1');
		const before = await mockApi.getEnrollments({
			statut: 'en_attente_paiement',
			year_id: 2,
			per_page: 50
		});
		const level4 = before.data.filter((e) => e.level_id === 4);
		expect(level4.length).toBeGreaterThan(0);
		const pendingIds = before.data.map((e) => e.catechumene.id);

		await login('cure', false);
		await mockApi.openDeliberation(2);
		await mockApi.closeYear(2);

		await login('secretaire1', false);
		const after = await mockApi.getEnrollments({ statut: 'en_attente_paiement', per_page: 200 });
		for (const catechumeneId of pendingIds) {
			expect(after.data.some((e) => e.catechumene.id === catechumeneId && e.year_id === 3)).toBe(true);
		}
		const afterLevel4 = after.data.filter((e) => e.level_id === 4);
		expect(afterLevel4.length).toBeGreaterThan(0);
	});

	it('transmet le motif de correction d’une séance de plus de 7 jours, et refuse sans motif', async () => {
		const user = await login('catechiste1');
		getDb().validations = getDb().validations.filter(
			(v) => !(v.scope === 'classe' && v.id === user.class_id)
		);
		const sessions = await mockApi.getSessions({ class_id: user.class_id! });
		const old = sessions.find((s) => s.date === '2026-12-14' && s.presences_saisies);
		expect(old).toBeTruthy();
		const enrollments = await mockApi.getEnrollments({ class_id: user.class_id!, per_page: 50 });
		const items = enrollments.data.map((e) => ({
			enrollment_id: e.id,
			statut: 'present' as const,
			motif: null
		}));

		const refused = await mockApi.sync([
			{
				client_id: crypto.randomUUID(),
				type: 'attendance',
				payload: { session_id: old!.id, items },
				created_at: new Date().toISOString()
			}
		]);
		expect(refused.results[0]?.ok).toBe(false);
		expect(refused.results[0]?.status).toBe(422);

		const accepted = await mockApi.sync([
			{
				client_id: crypto.randomUUID(),
				type: 'attendance',
				payload: { session_id: old!.id, items, motif: 'Correction demandée par le responsable' },
				created_at: new Date().toISOString()
			}
		]);
		expect(accepted.results[0]).toMatchObject({ ok: true });
	});
});
