import type {
	Evenement,
	EvenementPresence,
	Mouvement,
	ParentLien,
	PresenceStatus,
	Repetition,
	RepetitionPresence,
	User
} from '../types';
import type { DemoDb, StoredEnrollment } from './db';
import { concernedEnrollments } from './presence';

const MOUVEMENT_NOMS = ['Chorale', 'Lecteurs', 'Marguilliers', 'Samuel', 'Scouts'] as const;

function pad(n: number, width = 2): string {
	return String(n).padStart(width, '0');
}

function dateStr(y: number, m: number, d: number): string {
	return `${y}-${pad(m)}-${pad(d)}`;
}

function activeYear2(db: DemoDb): StoredEnrollment[] {
	return db.enrollments.filter((e) => e.year_id === 2 && e.statut === 'active');
}

function ensureAdmissible(db: DemoDb, enrollmentId: number): void {
	for (const session of db.sessions) {
		const items = db.attendances[session.id];
		if (!items) continue;
		const att = items.find((a) => a.enrollment_id === enrollmentId);
		if (att) {
			att.statut = 'present';
			att.motif = null;
		}
	}
	for (const ev of db.evaluations.filter((e) => e.year_id === 2 && e.id !== 3)) {
		const grades = db.grades[ev.id] ?? [];
		const g = grades.find((x) => x.enrollment_id === enrollmentId);
		if (g) {
			g.note = 14;
			g.absent = false;
		}
	}
}

export function seedPhase2(db: DemoDb, rand: () => number): void {
	const parentDefs: {
		identifiant: string;
		nom: string;
		prenoms: string;
		email: string;
		telephone: string;
	}[] = [
		{ identifiant: 'parent1', nom: 'Adjovi', prenoms: 'Martine', email: 'parent1@paroisse.demo', telephone: '97000001' },
		{ identifiant: 'parent2', nom: 'Kossi', prenoms: 'Paul', email: 'parent2@paroisse.demo', telephone: '97000002' },
		{ identifiant: 'parent3', nom: 'Hounsou', prenoms: 'Afi', email: 'parent3@paroisse.demo', telephone: '97000003' },
		{ identifiant: 'parent4', nom: 'Dossou', prenoms: 'Jean', email: 'parent4@paroisse.demo', telephone: '97000004' },
		{ identifiant: 'parent5', nom: 'Mensah', prenoms: 'Grace', email: 'parent5@paroisse.demo', telephone: '97000005' },
		{ identifiant: 'parent6', nom: 'Soglo', prenoms: 'Marc', email: 'parent6@paroisse.demo', telephone: '97000006' },
		{ identifiant: 'parent7', nom: 'Tossou', prenoms: 'Claire', email: 'parent7@paroisse.demo', telephone: '97000007' },
		{ identifiant: 'parent8', nom: 'Boko', prenoms: 'Pierre', email: 'parent8@paroisse.demo', telephone: '97000008' },
		{ identifiant: 'parent9', nom: 'Lawani', prenoms: 'Esther', email: 'parent9@paroisse.demo', telephone: '97000009' },
		{ identifiant: 'parent10', nom: 'Olou', prenoms: 'Daniel', email: 'parent10@paroisse.demo', telephone: '97000010' },
		{ identifiant: 'parent11', nom: 'Gandonou', prenoms: 'Ruth', email: 'parent11@paroisse.demo', telephone: '97000011' },
		{ identifiant: 'parent12', nom: 'Houénou', prenoms: 'Joseph', email: 'parent12@paroisse.demo', telephone: '97000012' }
	];

	for (const p of parentDefs) {
		const user: User = {
			id: db.nextIds.user++,
			nom: p.nom,
			prenoms: p.prenoms,
			identifiant: p.identifiant,
			email: p.email,
			telephone: p.telephone,
			role: 'parent',
			must_change_password: false,
			actif: true
		};
		db.users.push(user);
		db.passwords[p.identifiant] = 'Demo1234';
	}

	const mouv1: User = {
		id: db.nextIds.user++,
		nom: 'Akpovi',
		prenoms: 'Cécile',
		identifiant: 'mouv1',
		email: 'mouv1@paroisse.demo',
		role: 'responsable_mouvement',
		site_id: 2,
		must_change_password: false,
		actif: true
	};
	const mouv2: User = {
		id: db.nextIds.user++,
		nom: 'Zinsou',
		prenoms: 'Henri',
		identifiant: 'mouv2',
		email: 'mouv2@paroisse.demo',
		role: 'responsable_mouvement',
		site_id: 1,
		must_change_password: false,
		actif: true
	};
	db.users.push(mouv1, mouv2);
	db.passwords.mouv1 = 'Demo1234';
	db.passwords.mouv2 = 'Demo1234';

	const year2 = activeYear2(db);
	const bySite = (siteId: number) => year2.filter((e) => e.site_id === siteId);

	const responsableFor = (siteId: number, nom: string, index: number): number => {
		if (siteId === 2 && nom === 'Chorale') return mouv1.id;
		if (siteId === 1 && nom === 'Lecteurs') return mouv2.id;
		const local = db.users.find((u) => u.role === 'responsable_local' && u.site_id === siteId);
		if (local && index === 0) return local.id;
		const catechiste = db.users.find((u) => u.role === 'catechiste' && u.site_id === siteId);
		return catechiste?.id ?? mouv2.id;
	};

	const counts = [5, 4, 3, 4];
	for (const site of db.sites) {
		const n = counts[site.id - 1] ?? 3;
		const pool = bySite(site.id);
		for (let i = 0; i < n; i++) {
			const nom = MOUVEMENT_NOMS[i]!;
			const mouvement: Mouvement = {
				id: db.nextIds.mouvement++,
				site_id: site.id,
				nom,
				description: `${nom} — ${site.nom}`,
				responsable_id: responsableFor(site.id, nom, i),
				actif: true,
				effectif: 0
			};
			db.mouvements.push(mouvement);

			const shuffled = [...pool].sort(() => rand() - 0.5);
			const size = 8 + Math.floor(rand() * 8);
			const members = shuffled.slice(0, Math.min(size, shuffled.length));
			// kt001 (premier catéchumène) reste hors mouvement pour vérifier w = 0.
			const filtered = members.filter((e) => e.catechumene_id !== 1);
			if (filtered.length < 8) {
				for (const e of pool) {
					if (e.catechumene_id === 1) continue;
					if (!filtered.some((x) => x.id === e.id)) filtered.push(e);
					if (filtered.length >= 8) break;
				}
			}
			for (const e of filtered.slice(0, Math.max(8, Math.min(15, filtered.length)))) {
				db.mouvementMembres.push({
					mouvement_id: mouvement.id,
					enrollment_id: e.id,
					date_adhesion: '2026-09-20'
				});
			}
			mouvement.effectif = db.mouvementMembres.filter((m) => m.mouvement_id === mouvement.id).length;

			const pastDates = [
				'2026-10-04',
				'2026-10-18',
				'2026-11-08',
				'2026-11-22',
				'2026-12-06',
				'2026-12-13'
			];
			const nPast = 4 + Math.floor(rand() * 3);
			for (let r = 0; r < nPast; r++) {
				const repetition: Repetition = {
					id: db.nextIds.repetition++,
					mouvement_id: mouvement.id,
					date: pastDates[r]!,
					heure: '16:00',
					lieu: site.nom,
					intitule: `Répétition ${nom}`,
					presences_saisies: true
				};
				db.repetitions.push(repetition);
				const memberIds = db.mouvementMembres
					.filter((m) => m.mouvement_id === mouvement.id)
					.map((m) => m.enrollment_id);
				const presences: RepetitionPresence[] = memberIds.map((enrollment_id) => {
					const roll = rand();
					let statut: PresenceStatus = 'present';
					if (roll > 0.88) statut = 'absent';
					else if (roll > 0.8) statut = 'absent_justifie';
					return {
						repetition_id: repetition.id,
						enrollment_id,
						statut,
						motif: statut === 'absent_justifie' ? 'Raison familiale' : null
					};
				});
				db.repetitionPresences[repetition.id] = presences;
			}
			const upcoming: Repetition = {
				id: db.nextIds.repetition++,
				mouvement_id: mouvement.id,
				date: '2026-12-27',
				heure: '16:00',
				lieu: site.nom,
				intitule: `Répétition ${nom} — à venir`,
				presences_saisies: false
			};
			db.repetitions.push(upcoming);
			db.repetitionPresences[upcoming.id] = [];
		}
	}

	const n3 = year2.find((e) => e.level_id === 3 && e.site_id === 1 && e.catechumene_id !== 1);
	const n5 = year2.find((e) => e.level_id === 5 && e.site_id === 1);
	if (n3) ensureAdmissible(db, n3.id);
	if (n5) ensureAdmissible(db, n5.id);

	const retraitePassee: Evenement = {
		id: db.nextIds.evenement++,
		year_id: 2,
		est_retraite: true,
		titre: 'Retraite de l’Avent',
		description: 'Retraite obligatoire des niveaux 3 et 5.',
		debut: '2026-12-06T08:00:00',
		fin: '2026-12-06T17:00:00',
		lieu: 'Paroisse Saint-Joseph',
		portee: { paroisse: true, site_ids: [], level_ids: [3, 5] },
		suivi_presence: true,
		obligatoire: true,
		cree_par: 1,
		annule: false
	};
	db.evenements.push(retraitePassee);
	const retraitesConcernes = concernedEnrollments(db, retraitePassee);
	const retraitePresences: EvenementPresence[] = retraitesConcernes.map((e) => {
		const absent = (n3 && e.id === n3.id) || (n5 && e.id === n5.id);
		return {
			evenement_id: retraitePassee.id,
			enrollment_id: e.id,
			statut: absent ? 'absent' : 'present',
			motif: null
		};
	});
	db.evenementPresences[retraitePassee.id] = retraitePresences;

	if (n5) {
		db.deliberations[n5.id] = {
			decision_comite: 'admis',
			motif_comite: 'Rattrapage de retraite autorisé par le comité',
			date_reunion: '2026-12-12',
			decision_cure: null
		};
	}

	const retraiteAVenir: Evenement = {
		id: db.nextIds.evenement++,
		year_id: 2,
		est_retraite: true,
		titre: 'Retraite de Carême',
		description: 'Retraite obligatoire des niveaux 3 et 5.',
		debut: '2027-01-04T08:00:00',
		fin: '2027-01-04T17:00:00',
		lieu: 'Paroisse Saint-Joseph',
		portee: { paroisse: true, site_ids: [], level_ids: [3, 5] },
		suivi_presence: true,
		obligatoire: true,
		cree_par: 2,
		annule: false
	};
	db.evenements.push(retraiteAVenir);
	db.evenementPresences[retraiteAVenir.id] = [];

	const sarclage: Evenement = {
		id: db.nextIds.evenement++,
		year_id: 2,
		est_retraite: false,
		titre: 'Sarclage de la chapelle',
		description: 'Travaux communautaires à la Station Sainte-Anne.',
		debut: '2026-12-18T08:00:00',
		fin: '2026-12-18T12:00:00',
		lieu: 'Station Sainte-Anne',
		portee: { paroisse: false, site_ids: [2], level_ids: [] },
		suivi_presence: true,
		obligatoire: false,
		cree_par: 1,
		annule: false
	};
	db.evenements.push(sarclage);
	db.evenementPresences[sarclage.id] = concernedEnrollments(db, sarclage).map((e) => ({
		evenement_id: sarclage.id,
		enrollment_id: e.id,
		statut: rand() > 0.15 ? 'present' : 'absent',
		motif: null
	}));

	const niveau2: Evenement = {
		id: db.nextIds.evenement++,
		year_id: 2,
		est_retraite: false,
		titre: 'Journée de ménage',
		description: 'Entretien des salles du niveau 2.',
		debut: '2027-01-10T09:00:00',
		lieu: 'Toutes stations',
		portee: { paroisse: true, site_ids: [], level_ids: [2] },
		suivi_presence: false,
		obligatoire: false,
		cree_par: 2,
		annule: false
	};
	db.evenements.push(niveau2);
	db.evenementPresences[niveau2.id] = [];

	const parentUsers = db.users.filter((u) => u.role === 'parent');
	const enfantsPool = year2.filter((e) => e.catechumene_id !== 1);
	const n3Child = year2.find((e) => e.level_id === 3 && e.catechumene_id !== 1) ?? enfantsPool[0]!;
	const liens: ParentLien[] = ['mere', 'pere', 'tuteur', 'autre'];

	// parent1 : 2 enfants de niveaux différents (kt001 N1 + un N3)
	db.parentLinks.push({ parent_id: parentUsers[0]!.id, catechumene_id: 1, lien: 'mere' });
	db.parentLinks.push({
		parent_id: parentUsers[0]!.id,
		catechumene_id: n3Child.catechumene_id,
		lien: 'mere'
	});
	// kt001 a 2 parents
	db.parentLinks.push({ parent_id: parentUsers[1]!.id, catechumene_id: 1, lien: 'pere' });

	let childIdx = 0;
	for (let i = 2; i < parentUsers.length; i++) {
		const child = enfantsPool[childIdx++ % enfantsPool.length]!;
		db.parentLinks.push({
			parent_id: parentUsers[i]!.id,
			catechumene_id: child.catechumene_id,
			lien: liens[i % liens.length]!
		});
	}

	const p1 = parentUsers[0]!;
	db.notifications[p1.id] = [
		{
			id: db.nextIds.notification++,
			titre: 'Retraite programmée',
			message: 'Retraite « Retraite de Carême » le 04/01/2027 à Paroisse Saint-Joseph.',
			type: 'evenement',
			date: '2026-12-15',
			lu: false,
			evenement_id: retraiteAVenir.id,
			catechumene_id: n3Child.catechumene_id
		},
		{
			id: db.nextIds.notification++,
			titre: 'Absence signalée',
			message: 'Sènami Adjovi a été noté(e) absent(e) : séance de catéchèse.',
			type: 'absence',
			date: '2026-12-14',
			lu: false,
			catechumene_id: 1
		},
		{
			id: db.nextIds.notification++,
			titre: 'Nouvelle évaluation',
			message: 'L\'évaluation « Évaluation de Pâques » est planifiée le 20/03/2027.',
			type: 'evaluation',
			date: '2026-12-01',
			lu: true,
			evaluation_id: 3,
			catechumene_id: 1
		}
	];

	db.emailOutbox.push({
		id: db.nextIds.email++,
		to: p1.email!,
		subject: 'Retraite programmée',
		body: 'Retraite de Carême le 04/01/2027.',
		created_at: '2026-12-15T09:00:00Z'
	});

	const n3Class = db.classes.find((c) => c.year_id === 2 && c.level_id === 3 && c.site_id === 1);
	if (n3Class?.catechiste_id) {
		const list = db.notifications[n3Class.catechiste_id] ?? (db.notifications[n3Class.catechiste_id] = []);
		list.unshift({
			id: db.nextIds.notification++,
			titre: 'Retraite programmée',
			message:
				'Retraite « Retraite de Carême » le 04/01/2027. Merci de saisir la présence de votre classe.',
			type: 'evenement',
			date: '2026-12-15',
			lu: false,
			evenement_id: retraiteAVenir.id
		});
	}
}
