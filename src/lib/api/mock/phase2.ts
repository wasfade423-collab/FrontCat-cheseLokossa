import { ApiClientError } from '../client';
import type {
	CatechumeneActivites,
	CreateEvenementInput,
	CreateMouvementInput,
	CreateMouvementResponse,
	CreateParentInput,
	CreateParentResponse,
	CreateRepetitionInput,
	Enrollment,
	Evenement,
	EvenementPortee,
	EvenementPresence,
	GradeWithEvaluation,
	Mouvement,
	MouvementMembreDetail,
	ParentAccount,
	ParentCalendarItem,
	ParentDashboard,
	ParentDashboardEnfant,
	ParentEnfantPresences,
	ParentLien,
	ParentLink,
	Repetition,
	RepetitionPresence,
	ResultRow,
	User
} from '../types';
import {
	getStoredEnrollments,
	hydrateEnrollment,
	saveDb,
	type DemoDb,
	type StoredEnrollment
} from './db';
import {
	catecheseRate,
	concernedEnrollments,
	globalPresenceRate,
	matchesPortee,
	mouvementTauxForMember,
	mouvementsRate,
	poidsForEnrollment
} from './presence';
import {
	notifyAbsence,
	notifyConcernedOfEvent,
	notifyParentsOfType,
	pushNotification,
	sendSimulatedEmail
} from './notify';

export interface MockCtx {
	delay: (ms?: number) => Promise<void>;
	ready: () => Promise<DemoDb>;
	requireUser: (db: DemoDb) => User;
	audit: (db: DemoDb, user: User | null, action: string, details?: string) => void;
	tempPassword: () => string;
	buildResultRow: (db: DemoDb, e: StoredEnrollment) => ResultRow;
	getGrades: (enrollmentId: number) => Promise<GradeWithEvaluation[]>;
	getAttendances: (enrollmentId: number) => Promise<import('../types').AttendanceWithSession[]>;
}

function currentYearId(db: DemoDb): number {
	return (
		db.years.find((y) => y.statut === 'ouverte' || y.statut === 'en_deliberation') ??
		db.years.find((y) => y.statut !== 'cloturee') ??
		db.years[db.years.length - 1]!
	).id;
}

function refreshMouvementEffectif(db: DemoDb, mouvementId: number): void {
	const m = db.mouvements.find((x) => x.id === mouvementId);
	if (!m) return;
	m.effectif = db.mouvementMembres.filter((x) => x.mouvement_id === mouvementId).length;
}

function enrichEvenement(db: DemoDb, ev: Evenement): Evenement {
	const concerned = concernedEnrollments(db, ev);
	const presences = db.evenementPresences[ev.id] ?? [];
	return {
		...ev,
		portee: {
			paroisse: ev.portee.paroisse,
			site_ids: [...ev.portee.site_ids],
			level_ids: [...ev.portee.level_ids]
		},
		nb_concernes: concerned.length,
		nb_presents: presences.filter((p) => p.statut === 'present').length
	};
}

function canSeeMouvement(db: DemoDb, user: User, m: Mouvement): boolean {
	if (user.role === 'cure' || user.role === 'directeur' || user.role === 'admin') return true;
	if (user.role === 'responsable_local') return user.site_id === m.site_id;
	if (m.responsable_id === user.id) return true;
	if (user.role === 'catechiste') {
		const classIds = db.classes.filter((c) => c.catechiste_id === user.id).map((c) => c.id);
		return db.mouvementMembres.some((mem) => {
			if (mem.mouvement_id !== m.id) return false;
			const e = getStoredEnrollments(db).find((x) => x.id === mem.enrollment_id);
			return !!e && classIds.includes(e.class_id);
		});
	}
	if (user.role === 'catechumene') {
		const cat = db.catechumenes.find((c) => c.identifiant === user.identifiant);
		if (!cat) return false;
		const enr = getStoredEnrollments(db).find(
			(e) => e.catechumene_id === cat.id && e.statut === 'active'
		);
		return !!enr && db.mouvementMembres.some((x) => x.mouvement_id === m.id && x.enrollment_id === enr.id);
	}
	if (user.role === 'parent') {
		const childIds = db.parentLinks.filter((l) => l.parent_id === user.id).map((l) => l.catechumene_id);
		return db.mouvementMembres.some((mem) => {
			if (mem.mouvement_id !== m.id) return false;
			const e = getStoredEnrollments(db).find((x) => x.id === mem.enrollment_id);
			return !!e && childIds.includes(e.catechumene_id);
		});
	}
	return false;
}

function assertMouvementWriteMembers(db: DemoDb, user: User, m: Mouvement): void {
	if (user.role === 'responsable_local' && user.site_id === m.site_id) return;
	if (m.responsable_id === user.id) return;
	if (user.role === 'cure' || user.role === 'admin') return;
	throw new ApiClientError(403, 'Accès refusé');
}

function assertResponsableMouvement(user: User, m: Mouvement): void {
	if (m.responsable_id === user.id) return;
	if (user.role === 'admin') return;
	throw new ApiClientError(403, 'Accès réservé au responsable du mouvement');
}

function parentOwnsChild(db: DemoDb, user: User, catechumeneId: number): boolean {
	return db.parentLinks.some((l) => l.parent_id === user.id && l.catechumene_id === catechumeneId);
}

function enrollmentForCatechumene(db: DemoDb, catechumeneId: number): StoredEnrollment | undefined {
	const yearId = currentYearId(db);
	return (
		getStoredEnrollments(db).find(
			(e) => e.catechumene_id === catechumeneId && e.year_id === yearId && e.statut === 'active'
		) ?? getStoredEnrollments(db).find((e) => e.catechumene_id === catechumeneId)
	);
}

function canSeeEvenement(db: DemoDb, user: User, ev: Evenement): boolean {
	if (user.role === 'cure' || user.role === 'directeur' || user.role === 'admin') return true;
	if (ev.annule && user.role !== 'responsable_local' && user.role !== 'catechiste') {
		/* still visible as cancelled for staff; others see cancelled too */
	}
	const concerned = concernedEnrollments(db, ev);
	if (user.role === 'responsable_local') {
		return concerned.some((e) => e.site_id === user.site_id) || ev.portee.paroisse || ev.portee.site_ids.includes(user.site_id ?? -1);
	}
	if (user.role === 'catechiste') {
		return concerned.some((e) => e.class_id === user.class_id);
	}
	if (user.role === 'catechumene') {
		const cat = db.catechumenes.find((c) => c.identifiant === user.identifiant);
		return !!cat && concerned.some((e) => e.catechumene_id === cat.id);
	}
	if (user.role === 'parent') {
		const childIds = db.parentLinks.filter((l) => l.parent_id === user.id).map((l) => l.catechumene_id);
		return concerned.some((e) => childIds.includes(e.catechumene_id));
	}
	return false;
}

function daysOld(iso: string): number {
	return (Date.now() - new Date(iso.length === 10 ? iso + 'T12:00:00' : iso).getTime()) / 86400000;
}

function requireMotifIfCorrection(
	alreadySaved: boolean,
	date: string,
	motif?: string
): void {
	if (alreadySaved && daysOld(date) > 7 && !motif?.trim()) {
		throw new ApiClientError(422, 'Motif requis pour une correction au-delà de 7 jours', {
			motif: ['Motif obligatoire']
		});
	}
}

function validatePresenceItems(
	items: { statut: string; motif?: string | null }[]
): void {
	for (const item of items) {
		if (item.statut === 'absent_justifie' && !item.motif?.trim()) {
			throw new ApiClientError(422, 'Motif requis pour une absence justifiée', {
				motif: ['Motif obligatoire']
			});
		}
	}
}

function parentDashboardEnfant(
	db: DemoDb,
	ctx: MockCtx,
	catechumeneId: number
): ParentDashboardEnfant {
	const cat = db.catechumenes.find((c) => c.id === catechumeneId);
	if (!cat) throw new ApiClientError(404, 'Catéchumène introuvable');
	const stored = enrollmentForCatechumene(db, catechumeneId);
	if (!stored) throw new ApiClientError(404, 'Inscription introuvable');
	const enrollment = hydrateEnrollment(db, stored);
	const row = ctx.buildResultRow(db, stored);
	const cls = db.classes.find((c) => c.id === stored.class_id);
	const catechiste = cls?.catechiste_id ? db.users.find((u) => u.id === cls.catechiste_id) : undefined;
	const today = new Date().toISOString().slice(0, 10);
	const evals = db.evaluations.filter(
		(ev) => ev.year_id === stored.year_id && ev.level_ids.includes(stored.level_id) && ev.date >= today
	);
	const evts = db.evenements.filter(
		(ev) =>
			ev.year_id === stored.year_id &&
			!ev.annule &&
			ev.debut.slice(0, 10) >= today &&
			matchesPortee(stored, ev.portee)
	);
	const mouvementIds = db.mouvementMembres
		.filter((m) => m.enrollment_id === stored.id)
		.map((m) => m.mouvement_id);
	const reps = db.repetitions.filter(
		(r) => mouvementIds.includes(r.mouvement_id) && r.date >= today
	);
	const prochains = [...evals, ...evts, ...reps]
		.sort((a, b) => {
			const da = 'date' in a ? a.date : a.debut;
			const dbte = 'date' in b ? b.date : b.debut;
			return da.localeCompare(dbte);
		})
		.slice(0, 6);
	const alertes: string[] = [];
	const recentAbs = db.sessions
		.filter((s) => s.class_id === stored.class_id && s.date >= '2026-12-01')
		.some((s) =>
			(db.attendances[s.id] ?? []).some(
				(a) => a.enrollment_id === stored.id && a.statut === 'absent'
			)
		);
	if (recentAbs) alertes.push('Absence récente en séance ou à la messe');
	const retraiteSoon = evts.find((e) => e.est_retraite);
	if (retraiteSoon) alertes.push(`Retraite à venir : ${retraiteSoon.titre}`);
	return {
		catechumene: { ...cat },
		enrollment,
		taux_presence: row.taux_presence,
		moyenne: row.moyenne,
		prochains,
		alertes,
		classe_nom: cls?.nom,
		catechiste_nom: catechiste ? `${catechiste.prenoms} ${catechiste.nom}` : '—'
	};
}

const CHILD_COLORS = ['#1b355b', '#c6923a', '#2e7d5b', '#b83a3a', '#2f6fb5'];

export function createPhase2Api(ctx: MockCtx) {
	return {
		async getMouvements(params: { site_id?: number } = {}): Promise<Mouvement[]> {
			await ctx.delay();
			const db = await ctx.ready();
			const user = ctx.requireUser(db);
			return db.mouvements
				.filter((m) => {
					if (params.site_id !== undefined && m.site_id !== params.site_id) return false;
					return canSeeMouvement(db, user, m);
				})
				.map((m) => ({ ...m }));
		},

		async getMouvement(id: number): Promise<Mouvement> {
			await ctx.delay();
			const db = await ctx.ready();
			const user = ctx.requireUser(db);
			const m = db.mouvements.find((x) => x.id === id);
			if (!m) throw new ApiClientError(404, 'Mouvement introuvable');
			if (!canSeeMouvement(db, user, m)) throw new ApiClientError(403, 'Accès refusé');
			return { ...m };
		},

		async createMouvement(data: CreateMouvementInput): Promise<CreateMouvementResponse> {
			await ctx.delay();
			const db = await ctx.ready();
			const user = ctx.requireUser(db);
			if (user.role !== 'responsable_local' && user.role !== 'admin') {
				throw new ApiClientError(403, 'Seul le responsable local peut créer un mouvement');
			}
			if (user.role === 'responsable_local' && user.site_id !== data.site_id) {
				throw new ApiClientError(403, 'Vous ne pouvez créer un mouvement que dans votre station');
			}
			if (!data.nom?.trim()) {
				throw new ApiClientError(422, 'Le nom du mouvement est obligatoire');
			}
			let responsable: User | undefined;
			let temp: string | undefined;
			if (data.nouveau_responsable) {
				const identifiant =
					data.nouveau_responsable.identifiant?.trim() ||
					`mouv${db.nextIds.user}`;
				if (db.users.some((u) => u.identifiant === identifiant)) {
					throw new ApiClientError(422, 'Cet identifiant existe déjà');
				}
				temp = ctx.tempPassword();
				responsable = {
					id: db.nextIds.user++,
					nom: data.nouveau_responsable.nom.trim(),
					prenoms: data.nouveau_responsable.prenoms.trim(),
					identifiant,
					email: data.nouveau_responsable.email,
					role: 'responsable_mouvement',
					site_id: data.site_id,
					must_change_password: true,
					actif: true
				};
				db.users.push(responsable);
				db.passwords[identifiant] = temp;
			} else if (data.responsable_id) {
				responsable = db.users.find((u) => u.id === data.responsable_id);
				if (!responsable) throw new ApiClientError(404, 'Responsable introuvable');
			} else {
				throw new ApiClientError(422, 'Désignez un responsable de mouvement');
			}
			const mouvement: Mouvement = {
				id: db.nextIds.mouvement++,
				site_id: data.site_id,
				nom: data.nom.trim(),
				description: data.description?.trim() || undefined,
				responsable_id: responsable.id,
				actif: true,
				effectif: 0
			};
			db.mouvements.push(mouvement);
			ctx.audit(db, user, 'mouvement.create', mouvement.nom);
			await saveDb();
			return {
				mouvement: { ...mouvement },
				responsable: { ...responsable },
				mot_de_passe_temporaire: temp
			};
		},

		async updateMouvement(
			id: number,
			data: Partial<Pick<Mouvement, 'nom' | 'description' | 'responsable_id' | 'actif'>>
		): Promise<Mouvement> {
			await ctx.delay();
			const db = await ctx.ready();
			const user = ctx.requireUser(db);
			const m = db.mouvements.find((x) => x.id === id);
			if (!m) throw new ApiClientError(404, 'Mouvement introuvable');
			if (user.role !== 'responsable_local' || user.site_id !== m.site_id) {
				if (user.role !== 'admin') throw new ApiClientError(403, 'Accès refusé');
			}
			if (data.nom !== undefined) m.nom = data.nom.trim();
			if (data.description !== undefined) m.description = data.description;
			if (data.responsable_id !== undefined) m.responsable_id = data.responsable_id;
			if (data.actif !== undefined) m.actif = data.actif;
			ctx.audit(db, user, 'mouvement.update', String(id));
			await saveDb();
			return { ...m };
		},

		async deleteMouvement(id: number): Promise<void> {
			await ctx.delay();
			const db = await ctx.ready();
			const user = ctx.requireUser(db);
			const m = db.mouvements.find((x) => x.id === id);
			if (!m) throw new ApiClientError(404, 'Mouvement introuvable');
			if (user.role !== 'responsable_local' || user.site_id !== m.site_id) {
				if (user.role !== 'admin') throw new ApiClientError(403, 'Accès refusé');
			}
			m.actif = false;
			ctx.audit(db, user, 'mouvement.delete', String(id));
			await saveDb();
		},

		async getMouvementMembres(id: number): Promise<MouvementMembreDetail[]> {
			await ctx.delay();
			const db = await ctx.ready();
			const user = ctx.requireUser(db);
			const m = db.mouvements.find((x) => x.id === id);
			if (!m) throw new ApiClientError(404, 'Mouvement introuvable');
			if (!canSeeMouvement(db, user, m)) throw new ApiClientError(403, 'Accès refusé');
			return db.mouvementMembres
				.filter((x) => x.mouvement_id === id)
				.map((mem) => {
					const e = getStoredEnrollments(db).find((x) => x.id === mem.enrollment_id)!;
					const cat = db.catechumenes.find((c) => c.id === e.catechumene_id)!;
					return {
						...mem,
						catechumene: {
							id: cat.id,
							nom: cat.nom,
							prenoms: cat.prenoms,
							identifiant: cat.identifiant,
							photo_url: cat.photo_url
						},
						taux_presence: mouvementTauxForMember(db, id, mem.enrollment_id),
						level_id: e.level_id,
						class_id: e.class_id
					};
				});
		},

		async addMouvementMembres(id: number, enrollment_ids: number[]): Promise<MouvementMembreDetail[]> {
			await ctx.delay();
			const db = await ctx.ready();
			const user = ctx.requireUser(db);
			const m = db.mouvements.find((x) => x.id === id);
			if (!m) throw new ApiClientError(404, 'Mouvement introuvable');
			assertMouvementWriteMembers(db, user, m);
			for (const enrollment_id of enrollment_ids) {
				const e = getStoredEnrollments(db).find((x) => x.id === enrollment_id);
				if (!e) throw new ApiClientError(404, 'Inscription introuvable');
				if (e.site_id !== m.site_id) {
					throw new ApiClientError(422, 'Le catéchumène n\'appartient pas à cette station');
				}
				if (db.mouvementMembres.some((x) => x.mouvement_id === id && x.enrollment_id === enrollment_id)) {
					continue;
				}
				db.mouvementMembres.push({
					mouvement_id: id,
					enrollment_id,
					date_adhesion: new Date().toISOString().slice(0, 10)
				});
			}
			refreshMouvementEffectif(db, id);
			ctx.audit(db, user, 'mouvement.membres_add', String(id));
			await saveDb();
			return this.getMouvementMembres(id);
		},

		async removeMouvementMembre(id: number, enrollment_id: number): Promise<void> {
			await ctx.delay();
			const db = await ctx.ready();
			const user = ctx.requireUser(db);
			const m = db.mouvements.find((x) => x.id === id);
			if (!m) throw new ApiClientError(404, 'Mouvement introuvable');
			assertMouvementWriteMembers(db, user, m);
			db.mouvementMembres = db.mouvementMembres.filter(
				(x) => !(x.mouvement_id === id && x.enrollment_id === enrollment_id)
			);
			refreshMouvementEffectif(db, id);
			ctx.audit(db, user, 'mouvement.membre_remove', `${id}:${enrollment_id}`);
			await saveDb();
		},

		async getRepetitions(mouvementId: number): Promise<Repetition[]> {
			await ctx.delay();
			const db = await ctx.ready();
			const user = ctx.requireUser(db);
			const m = db.mouvements.find((x) => x.id === mouvementId);
			if (!m) throw new ApiClientError(404, 'Mouvement introuvable');
			if (!canSeeMouvement(db, user, m)) throw new ApiClientError(403, 'Accès refusé');
			return db.repetitions
				.filter((r) => r.mouvement_id === mouvementId)
				.sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id)
				.map((r) => ({ ...r }));
		},

		async createRepetition(mouvementId: number, data: CreateRepetitionInput): Promise<Repetition> {
			await ctx.delay();
			const db = await ctx.ready();
			const user = ctx.requireUser(db);
			const m = db.mouvements.find((x) => x.id === mouvementId);
			if (!m) throw new ApiClientError(404, 'Mouvement introuvable');
			assertResponsableMouvement(user, m);
			if (!data.date) throw new ApiClientError(422, 'La date est obligatoire');
			const repetition: Repetition = {
				id: db.nextIds.repetition++,
				mouvement_id: mouvementId,
				date: data.date,
				heure: data.heure,
				lieu: data.lieu,
				intitule: data.intitule,
				presences_saisies: false
			};
			db.repetitions.push(repetition);
			db.repetitionPresences[repetition.id] = [];
			const membres = db.mouvementMembres.filter((x) => x.mouvement_id === mouvementId);
			for (const mem of membres) {
				const e = getStoredEnrollments(db).find((x) => x.id === mem.enrollment_id);
				if (!e) continue;
				const cat = db.catechumenes.find((c) => c.id === e.catechumene_id);
				const catUser = cat
					? db.users.find((u) => u.identifiant === cat.identifiant)
					: undefined;
				if (catUser) {
					pushNotification(db, catUser.id, {
						titre: 'Nouvelle répétition',
						message: `${m.nom} : répétition le ${data.date}${data.lieu ? ` à ${data.lieu}` : ''}.`,
						type: 'repetition'
					});
				}
				notifyParentsOfType(
					db,
					e.catechumene_id,
					'repetition',
					'Nouvelle répétition',
					`${cat ? `${cat.prenoms} ${cat.nom}` : 'Votre enfant'} : répétition ${m.nom} le ${data.date}.`
				);
			}
			ctx.audit(db, user, 'repetition.create', `${m.nom} ${data.date}`);
			await saveDb();
			return { ...repetition };
		},

		async getRepetitionPresences(repetitionId: number): Promise<RepetitionPresence[]> {
			await ctx.delay();
			const db = await ctx.ready();
			const user = ctx.requireUser(db);
			const rep = db.repetitions.find((r) => r.id === repetitionId);
			if (!rep) throw new ApiClientError(404, 'Répétition introuvable');
			const m = db.mouvements.find((x) => x.id === rep.mouvement_id);
			if (!m || !canSeeMouvement(db, user, m)) throw new ApiClientError(403, 'Accès refusé');
			return [...(db.repetitionPresences[repetitionId] ?? [])];
		},

		async putRepetitionPresences(
			repetitionId: number,
			items: RepetitionPresence[],
			motif?: string
		): Promise<RepetitionPresence[]> {
			await ctx.delay();
			const db = await ctx.ready();
			const user = ctx.requireUser(db);
			const rep = db.repetitions.find((r) => r.id === repetitionId);
			if (!rep) throw new ApiClientError(404, 'Répétition introuvable');
			const m = db.mouvements.find((x) => x.id === rep.mouvement_id);
			if (!m) throw new ApiClientError(404, 'Mouvement introuvable');
			assertResponsableMouvement(user, m);
			validatePresenceItems(items);
			requireMotifIfCorrection(rep.presences_saisies, rep.date, motif);
			const previous = db.repetitionPresences[repetitionId] ?? [];
			db.repetitionPresences[repetitionId] = items.map((i) => ({
				...i,
				repetition_id: repetitionId
			}));
			rep.presences_saisies = true;
			for (const item of items) {
				if (item.statut === 'absent') {
					const prev = previous.find((p) => p.enrollment_id === item.enrollment_id);
					if (!prev || prev.statut !== 'absent') {
						notifyAbsence(db, item.enrollment_id, `répétition ${m.nom} du ${rep.date}`);
					}
				}
			}
			ctx.audit(db, user, 'repetition.presences', `${repetitionId}${motif ? `: ${motif}` : ''}`);
			await saveDb();
			return [...db.repetitionPresences[repetitionId]!];
		},

		async getMesMouvements(): Promise<Mouvement[]> {
			await ctx.delay();
			const db = await ctx.ready();
			const user = ctx.requireUser(db);
			return db.mouvements.filter((m) => m.responsable_id === user.id && m.actif).map((m) => ({ ...m }));
		},

		async getEvenements(params: { year_id?: number; site_id?: number; level_id?: number } = {}): Promise<Evenement[]> {
			await ctx.delay();
			const db = await ctx.ready();
			const user = ctx.requireUser(db);
			const yearId = params.year_id ?? currentYearId(db);
			return db.evenements
				.filter((ev) => {
					if (ev.year_id !== yearId) return false;
					if (!canSeeEvenement(db, user, ev)) return false;
					if (params.site_id !== undefined) {
						const siteOk =
							ev.portee.paroisse ||
							ev.portee.site_ids.length === 0 ||
							ev.portee.site_ids.includes(params.site_id);
						if (!siteOk) return false;
					}
					if (params.level_id !== undefined) {
						const levelOk =
							ev.portee.level_ids.length === 0 || ev.portee.level_ids.includes(params.level_id);
						if (!levelOk) return false;
					}
					return true;
				})
				.sort((a, b) => b.debut.localeCompare(a.debut))
				.map((ev) => enrichEvenement(db, ev));
		},

		async getEvenement(id: number): Promise<Evenement> {
			await ctx.delay();
			const db = await ctx.ready();
			const user = ctx.requireUser(db);
			const ev = db.evenements.find((x) => x.id === id);
			if (!ev) throw new ApiClientError(404, 'Événement introuvable');
			if (!canSeeEvenement(db, user, ev)) throw new ApiClientError(403, 'Accès refusé');
			return enrichEvenement(db, ev);
		},

		async createEvenement(data: CreateEvenementInput): Promise<Evenement> {
			await ctx.delay();
			const db = await ctx.ready();
			const user = ctx.requireUser(db);
			if (user.role !== 'cure' && user.role !== 'directeur') {
				throw new ApiClientError(403, 'Seuls le curé et le directeur peuvent créer un événement');
			}
			const titre = data.est_retraite ? data.titre?.trim() || 'Retraite' : data.titre?.trim();
			if (!titre) throw new ApiClientError(422, 'Le nom de l\'événement est obligatoire');
			if (!data.debut) throw new ApiClientError(422, 'La date de début est obligatoire');
			const ev: Evenement = {
				id: db.nextIds.evenement++,
				year_id: currentYearId(db),
				est_retraite: data.est_retraite,
				titre,
				description: data.description,
				debut: data.debut,
				fin: data.fin,
				lieu: data.lieu,
				portee: {
					paroisse: data.portee.paroisse,
					site_ids: [...(data.portee.site_ids ?? [])],
					level_ids: [...(data.portee.level_ids ?? [])]
				},
				suivi_presence: data.est_retraite ? true : !!data.suivi_presence,
				obligatoire: data.est_retraite,
				cree_par: user.id,
				annule: false
			};
			db.evenements.push(ev);
			db.evenementPresences[ev.id] = [];
			notifyConcernedOfEvent(db, ev, 'cree');
			ctx.audit(db, user, 'evenement.create', ev.titre);
			await saveDb();
			return enrichEvenement(db, ev);
		},

		async updateEvenement(id: number, data: Partial<CreateEvenementInput>): Promise<Evenement> {
			await ctx.delay();
			const db = await ctx.ready();
			const user = ctx.requireUser(db);
			if (user.role !== 'cure' && user.role !== 'directeur') {
				throw new ApiClientError(403, 'Accès refusé');
			}
			const ev = db.evenements.find((x) => x.id === id);
			if (!ev) throw new ApiClientError(404, 'Événement introuvable');
			if (ev.annule) throw new ApiClientError(422, 'Un événement annulé ne peut plus être modifié');
			if (data.titre !== undefined) ev.titre = data.titre.trim();
			if (data.description !== undefined) ev.description = data.description;
			if (data.debut !== undefined) ev.debut = data.debut;
			if (data.fin !== undefined) ev.fin = data.fin;
			if (data.lieu !== undefined) ev.lieu = data.lieu;
			if (data.portee !== undefined) {
				ev.portee = {
					paroisse: data.portee.paroisse,
					site_ids: [...data.portee.site_ids],
					level_ids: [...data.portee.level_ids]
				};
			}
			if (data.suivi_presence !== undefined && !ev.est_retraite) {
				ev.suivi_presence = data.suivi_presence;
			}
			notifyConcernedOfEvent(db, ev, 'modifie');
			ctx.audit(db, user, 'evenement.update', String(id));
			await saveDb();
			return enrichEvenement(db, ev);
		},

		async annulerEvenement(id: number, motif: string): Promise<Evenement> {
			await ctx.delay();
			const db = await ctx.ready();
			const user = ctx.requireUser(db);
			if (user.role !== 'cure' && user.role !== 'directeur') {
				throw new ApiClientError(403, 'Accès refusé');
			}
			if (!motif?.trim()) throw new ApiClientError(422, 'Le motif d\'annulation est obligatoire');
			const ev = db.evenements.find((x) => x.id === id);
			if (!ev) throw new ApiClientError(404, 'Événement introuvable');
			ev.annule = true;
			ev.motif_annulation = motif.trim();
			notifyConcernedOfEvent(db, ev, 'annule', motif.trim());
			ctx.audit(db, user, 'evenement.annuler', `${id}: ${motif}`);
			await saveDb();
			return enrichEvenement(db, ev);
		},

		async previewEvenementPortee(yearId: number, portee: EvenementPortee): Promise<{ count: number }> {
			await ctx.delay();
			const db = await ctx.ready();
			ctx.requireUser(db);
			const count = getStoredEnrollments(db).filter(
				(e) => e.year_id === yearId && e.statut === 'active' && matchesPortee(e, portee)
			).length;
			return { count };
		},

		async getEvenementPresences(id: number, classId?: number): Promise<EvenementPresence[]> {
			await ctx.delay();
			const db = await ctx.ready();
			const user = ctx.requireUser(db);
			const ev = db.evenements.find((x) => x.id === id);
			if (!ev) throw new ApiClientError(404, 'Événement introuvable');
			if (!canSeeEvenement(db, user, ev)) throw new ApiClientError(403, 'Accès refusé');
			let items = [...(db.evenementPresences[id] ?? [])];
			if (classId !== undefined) {
				const ids = new Set(
					getStoredEnrollments(db)
						.filter((e) => e.class_id === classId)
						.map((e) => e.id)
				);
				items = items.filter((p) => ids.has(p.enrollment_id));
			}
			return items;
		},

		async putEvenementPresences(
			id: number,
			classId: number,
			items: EvenementPresence[],
			motif?: string
		): Promise<EvenementPresence[]> {
			await ctx.delay();
			const db = await ctx.ready();
			const user = ctx.requireUser(db);
			const ev = db.evenements.find((x) => x.id === id);
			if (!ev) throw new ApiClientError(404, 'Événement introuvable');
			if (!ev.suivi_presence) throw new ApiClientError(422, 'Cet événement ne suit pas la présence');
			if (ev.annule) throw new ApiClientError(422, 'Événement annulé');
			const cls = db.classes.find((c) => c.id === classId);
			if (!cls) throw new ApiClientError(404, 'Classe introuvable');
			if (user.role === 'catechiste' && user.class_id !== classId) {
				throw new ApiClientError(403, 'Accès refusé');
			}
			if (user.role === 'responsable_local' && user.site_id !== cls.site_id) {
				throw new ApiClientError(403, 'Accès refusé');
			}
			if (
				user.role !== 'catechiste' &&
				user.role !== 'responsable_local' &&
				user.role !== 'cure' &&
				user.role !== 'admin'
			) {
				throw new ApiClientError(403, 'Accès refusé');
			}
			validatePresenceItems(items);
			const existing = db.evenementPresences[id] ?? [];
			const classEnrollmentIds = new Set(
				getStoredEnrollments(db)
					.filter((e) => e.class_id === classId)
					.map((e) => e.id)
			);
			const already = existing.some((p) => classEnrollmentIds.has(p.enrollment_id));
			requireMotifIfCorrection(already, ev.debut, motif);
			const kept = existing.filter((p) => !classEnrollmentIds.has(p.enrollment_id));
			const next = items.map((i) => ({ ...i, evenement_id: id }));
			db.evenementPresences[id] = [...kept, ...next];
			for (const item of next) {
				if (item.statut === 'absent' || (ev.est_retraite && item.statut === 'absent_justifie')) {
					notifyAbsence(
						db,
						item.enrollment_id,
						`${ev.titre} du ${ev.debut.slice(0, 10)}`,
						ev.est_retraite
					);
				}
			}
			ctx.audit(db, user, 'evenement.presences', `${id}${motif ? `: ${motif}` : ''}`);
			await saveDb();
			return next;
		},

		async exportEvenementPresences(id: number): Promise<Blob> {
			await ctx.delay();
			const db = await ctx.ready();
			const user = ctx.requireUser(db);
			const ev = db.evenements.find((x) => x.id === id);
			if (!ev) throw new ApiClientError(404, 'Événement introuvable');
			if (!canSeeEvenement(db, user, ev)) throw new ApiClientError(403, 'Accès refusé');
			const concerned = concernedEnrollments(db, ev);
			const presences = db.evenementPresences[id] ?? [];
			const header = 'identifiant;nom;prenoms;station;niveau;statut;motif\n';
			const lines = concerned
				.map((e) => {
					const cat = db.catechumenes.find((c) => c.id === e.catechumene_id)!;
					const site = db.sites.find((s) => s.id === e.site_id);
					const att = presences.find((p) => p.enrollment_id === e.id);
					return `${cat.identifiant};${cat.nom};${cat.prenoms};${site?.nom ?? ''};${e.level_id};${att?.statut ?? ''};${att?.motif ?? ''}`;
				})
				.join('\n');
			return new Blob([header + lines], { type: 'text/csv;charset=utf-8' });
		},

		async getEvenementConcernes(id: number): Promise<Enrollment[]> {
			await ctx.delay();
			const db = await ctx.ready();
			const user = ctx.requireUser(db);
			const ev = db.evenements.find((x) => x.id === id);
			if (!ev) throw new ApiClientError(404, 'Événement introuvable');
			if (!canSeeEvenement(db, user, ev)) throw new ApiClientError(403, 'Accès refusé');
			let list = concernedEnrollments(db, ev);
			if (user.role === 'catechiste' && user.class_id) {
				list = list.filter((e) => e.class_id === user.class_id);
			}
			if (user.role === 'responsable_local' && user.site_id) {
				list = list.filter((e) => e.site_id === user.site_id);
			}
			return list.map((e) => hydrateEnrollment(db, e));
		},

		async getParents(params: { site_id?: number; q?: string } = {}): Promise<ParentAccount[]> {
			await ctx.delay();
			const db = await ctx.ready();
			const user = ctx.requireUser(db);
			if (
				user.role !== 'cure' &&
				user.role !== 'responsable_local' &&
				user.role !== 'admin' &&
				user.role !== 'catechiste' &&
				user.role !== 'secretaire'
			) {
				throw new ApiClientError(403, 'Accès refusé');
			}
			const q = params.q?.toLowerCase().trim();
			return db.users
				.filter((u) => u.role === 'parent')
				.map((u) => {
					const links = db.parentLinks.filter((l) => l.parent_id === u.id);
					const enfants = links.map((l) => {
						const cat = db.catechumenes.find((c) => c.id === l.catechumene_id)!;
						return {
							catechumene_id: cat.id,
							nom: cat.nom,
							prenoms: cat.prenoms,
							lien: l.lien
						};
					});
					return { ...u, enfants };
				})
				.filter((p) => {
					if (q) {
						const hay = `${p.nom} ${p.prenoms} ${p.email ?? ''} ${p.telephone ?? ''} ${p.identifiant}`.toLowerCase();
						if (!hay.includes(q)) return false;
					}
					if (params.site_id !== undefined || user.role === 'responsable_local') {
						const siteId = params.site_id ?? user.site_id;
						const ok = p.enfants.some((enf) => {
							const e = enrollmentForCatechumene(db, enf.catechumene_id);
							return e?.site_id === siteId;
						});
						if (!ok) return false;
					}
					if (user.role === 'catechiste' && user.class_id) {
						const ok = p.enfants.some((enf) => {
							const e = enrollmentForCatechumene(db, enf.catechumene_id);
							return e?.class_id === user.class_id;
						});
						if (!ok) return false;
					}
					return true;
				});
		},

		async searchParents(q: string): Promise<User[]> {
			await ctx.delay();
			const db = await ctx.ready();
			const user = ctx.requireUser(db);
			if (
				user.role !== 'secretaire' &&
				user.role !== 'cure' &&
				user.role !== 'admin'
			) {
				throw new ApiClientError(403, 'Accès refusé');
			}
			const needle = q.toLowerCase().trim();
			if (!needle) return [];
			return db.users
				.filter((u) => u.role === 'parent')
				.filter((u) => {
					const hay = `${u.email ?? ''} ${u.telephone ?? ''} ${u.identifiant} ${u.nom} ${u.prenoms}`.toLowerCase();
					return hay.includes(needle);
				})
				.map((u) => ({ ...u }));
		},

		async createParent(data: CreateParentInput): Promise<CreateParentResponse> {
			await ctx.delay();
			const db = await ctx.ready();
			const user = ctx.requireUser(db);
			if (user.role === 'catechiste') {
				throw new ApiClientError(403, 'Action réservée au secrétariat');
			}
			if (user.role !== 'secretaire' && user.role !== 'cure' && user.role !== 'admin') {
				throw new ApiClientError(403, 'Accès refusé');
			}
			if (!data.nom?.trim() || !data.prenoms?.trim() || !data.email?.trim()) {
				throw new ApiClientError(422, 'Nom, prénoms et e-mail sont obligatoires');
			}
			const existing = db.users.find(
				(u) => u.role === 'parent' && u.email?.toLowerCase() === data.email.trim().toLowerCase()
			);
			if (existing) {
				for (const catechumene_id of data.catechumene_ids) {
					if (!db.parentLinks.some((l) => l.parent_id === existing.id && l.catechumene_id === catechumene_id)) {
						db.parentLinks.push({
							parent_id: existing.id,
							catechumene_id,
							lien: data.lien
						});
					}
				}
				await saveDb();
				return { parent: { ...existing }, mot_de_passe_temporaire: '' };
			}
			const identifiant = `par${String(db.nextIds.user).padStart(3, '0')}`;
			const pwd = ctx.tempPassword();
			const parent: User = {
				id: db.nextIds.user++,
				nom: data.nom.trim(),
				prenoms: data.prenoms.trim(),
				identifiant,
				email: data.email.trim(),
				telephone: data.telephone,
				role: 'parent',
				must_change_password: true,
				actif: true
			};
			db.users.push(parent);
			db.passwords[identifiant] = pwd;
			for (const catechumene_id of data.catechumene_ids) {
				db.parentLinks.push({ parent_id: parent.id, catechumene_id, lien: data.lien });
			}
			sendSimulatedEmail(
				db,
				parent.email,
				'Compte parent créé',
				`Identifiant : ${identifiant} — mot de passe temporaire : ${pwd}`
			);
			ctx.audit(db, user, 'parent.create', identifiant);
			await saveDb();
			return { parent: { ...parent }, mot_de_passe_temporaire: pwd };
		},

		async linkParentEnfant(
			parentId: number,
			data: { catechumene_id: number; lien: ParentLien }
		): Promise<ParentLink> {
			await ctx.delay();
			const db = await ctx.ready();
			const user = ctx.requireUser(db);
			if (user.role !== 'catechiste' && user.role !== 'cure' && user.role !== 'admin') {
				throw new ApiClientError(403, 'Accès refusé');
			}
			const parent = db.users.find((u) => u.id === parentId && u.role === 'parent');
			if (!parent) throw new ApiClientError(404, 'Parent introuvable');
			const cat = db.catechumenes.find((c) => c.id === data.catechumene_id);
			if (!cat) throw new ApiClientError(404, 'Catéchumène introuvable');
			if (user.role === 'catechiste') {
				const e = enrollmentForCatechumene(db, cat.id);
				if (!e || e.class_id !== user.class_id) throw new ApiClientError(403, 'Accès refusé');
			}
			const existing = db.parentLinks.find(
				(l) => l.parent_id === parentId && l.catechumene_id === data.catechumene_id
			);
			if (existing) return { ...existing };
			const link: ParentLink = {
				parent_id: parentId,
				catechumene_id: data.catechumene_id,
				lien: data.lien
			};
			db.parentLinks.push(link);
			ctx.audit(db, user, 'parent.link', `${parentId}:${data.catechumene_id}`);
			await saveDb();
			return { ...link };
		},

		async getParentEnfants(): Promise<ParentDashboardEnfant[]> {
			await ctx.delay();
			const db = await ctx.ready();
			const user = ctx.requireUser(db);
			if (user.role !== 'parent') throw new ApiClientError(403, 'Accès réservé aux parents');
			const ids = db.parentLinks.filter((l) => l.parent_id === user.id).map((l) => l.catechumene_id);
			return ids.map((id) => parentDashboardEnfant(db, ctx, id));
		},

		async getParentDashboard(): Promise<ParentDashboard> {
			const enfants = await this.getParentEnfants();
			return { enfants };
		},

		async getParentEnfantPresences(catechumeneId: number): Promise<ParentEnfantPresences> {
			await ctx.delay();
			const db = await ctx.ready();
			const user = ctx.requireUser(db);
			if (user.role !== 'parent' || !parentOwnsChild(db, user, catechumeneId)) {
				throw new ApiClientError(403, 'Accès non autorisé');
			}
			const stored = enrollmentForCatechumene(db, catechumeneId);
			if (!stored) throw new ApiClientError(404, 'Inscription introuvable');
			const seances = await ctx.getAttendances(stored.id);
			const mouvementIds = db.mouvementMembres
				.filter((m) => m.enrollment_id === stored.id)
				.map((m) => m.mouvement_id);
			const mouvements = mouvementIds.map((mid) => {
				const mouvement = db.mouvements.find((m) => m.id === mid)!;
				const reps = db.repetitions.filter((r) => r.mouvement_id === mid);
				return {
					mouvement: { ...mouvement },
					taux: mouvementTauxForMember(db, mid, stored.id),
					items: reps.map((repetition) => {
						const att = (db.repetitionPresences[repetition.id] ?? []).find(
							(p) => p.enrollment_id === stored.id
						);
						return {
							repetition: { ...repetition },
							statut: att?.statut ?? null,
							motif: att?.motif ?? null
						};
					})
				};
			});
			const evenements = db.evenements
				.filter((ev) => ev.year_id === stored.year_id && matchesPortee(stored, ev.portee))
				.map((evenement) => {
					const att = (db.evenementPresences[evenement.id] ?? []).find(
						(p) => p.enrollment_id === stored.id
					);
					return {
						evenement: enrichEvenement(db, evenement),
						statut: att?.statut ?? null,
						motif: att?.motif ?? null
					};
				});
			return { seances, mouvements, evenements };
		},

		async getParentEnfantNotes(catechumeneId: number): Promise<GradeWithEvaluation[]> {
			await ctx.delay();
			const db = await ctx.ready();
			const user = ctx.requireUser(db);
			if (user.role !== 'parent' || !parentOwnsChild(db, user, catechumeneId)) {
				throw new ApiClientError(403, 'Accès non autorisé');
			}
			const stored = enrollmentForCatechumene(db, catechumeneId);
			if (!stored) throw new ApiClientError(404, 'Inscription introuvable');
			return ctx.getGrades(stored.id);
		},

		async getParentEnfantResultats(catechumeneId: number): Promise<ResultRow[]> {
			await ctx.delay();
			const db = await ctx.ready();
			const user = ctx.requireUser(db);
			if (user.role !== 'parent' || !parentOwnsChild(db, user, catechumeneId)) {
				throw new ApiClientError(403, 'Accès non autorisé');
			}
			return getStoredEnrollments(db)
				.filter((e) => e.catechumene_id === catechumeneId)
				.map((e) => ctx.buildResultRow(db, e));
		},

		async getParentCalendrier(): Promise<ParentCalendarItem[]> {
			await ctx.delay();
			const db = await ctx.ready();
			const user = ctx.requireUser(db);
			if (user.role !== 'parent') throw new ApiClientError(403, 'Accès réservé aux parents');
			const links = db.parentLinks.filter((l) => l.parent_id === user.id);
			const items: ParentCalendarItem[] = [];
			links.forEach((link, idx) => {
				const stored = enrollmentForCatechumene(db, link.catechumene_id);
				const cat = db.catechumenes.find((c) => c.id === link.catechumene_id);
				if (!stored || !cat) return;
				const couleur = CHILD_COLORS[idx % CHILD_COLORS.length]!;
				const nom = `${cat.prenoms} ${cat.nom}`;
				for (const ev of db.evaluations.filter(
					(e) => e.year_id === stored.year_id && e.level_ids.includes(stored.level_id)
				)) {
					items.push({
						id: `eval-${ev.id}-${cat.id}`,
						kind: 'evaluation',
						date: ev.date,
						titre: ev.intitule,
						catechumene_id: cat.id,
						catechumene_nom: nom,
						couleur
					});
				}
				for (const ev of db.evenements.filter(
					(e) => e.year_id === stored.year_id && !e.annule && matchesPortee(stored, e.portee)
				)) {
					items.push({
						id: `evt-${ev.id}-${cat.id}`,
						kind: 'evenement',
						date: ev.debut.slice(0, 10),
						titre: ev.titre,
						catechumene_id: cat.id,
						catechumene_nom: nom,
						couleur
					});
				}
				const mouvementIds = db.mouvementMembres
					.filter((m) => m.enrollment_id === stored.id)
					.map((m) => m.mouvement_id);
				for (const r of db.repetitions.filter((x) => mouvementIds.includes(x.mouvement_id))) {
					const m = db.mouvements.find((x) => x.id === r.mouvement_id);
					items.push({
						id: `rep-${r.id}-${cat.id}`,
						kind: 'repetition',
						date: r.date,
						titre: r.intitule || `Répétition ${m?.nom ?? ''}`,
						catechumene_id: cat.id,
						catechumene_nom: nom,
						couleur
					});
				}
			});
			return items.sort((a, b) => a.date.localeCompare(b.date));
		},

		async getCatechumeneActivites(catechumeneId: number): Promise<CatechumeneActivites> {
			await ctx.delay();
			const db = await ctx.ready();
			const user = ctx.requireUser(db);
			const stored = enrollmentForCatechumene(db, catechumeneId);
			if (!stored) throw new ApiClientError(404, 'Inscription introuvable');
			if (user.role === 'catechumene') {
				const cat = db.catechumenes.find((c) => c.identifiant === user.identifiant);
				if (!cat || cat.id !== catechumeneId) throw new ApiClientError(403, 'Accès refusé');
			} else if (user.role === 'parent') {
				if (!parentOwnsChild(db, user, catechumeneId)) throw new ApiClientError(403, 'Accès non autorisé');
			} else if (user.role === 'catechiste' && stored.class_id !== user.class_id) {
				throw new ApiClientError(403, 'Accès refusé');
			} else if (user.role === 'responsable_local' && stored.site_id !== user.site_id) {
				throw new ApiClientError(403, 'Accès refusé');
			} else if (user.role === 'responsable_mouvement') {
				throw new ApiClientError(403, 'Accès refusé');
			}
			const row = ctx.buildResultRow(db, stored);
			const mouvementIds = db.mouvementMembres
				.filter((m) => m.enrollment_id === stored.id)
				.map((m) => m.mouvement_id);
			return {
				mouvements: mouvementIds.map((id) => ({
					mouvement: { ...db.mouvements.find((m) => m.id === id)! },
					taux: mouvementTauxForMember(db, id, stored.id)
				})),
				evenements: db.evenements
					.filter((ev) => ev.year_id === stored.year_id && matchesPortee(stored, ev.portee))
					.map((evenement) => {
						const att = (db.evenementPresences[evenement.id] ?? []).find(
							(p) => p.enrollment_id === stored.id
						);
						return {
							evenement: enrichEvenement(db, evenement),
							statut: att?.statut ?? null,
							motif: att?.motif ?? null
						};
					}),
				taux_presence_catechese: row.taux_presence_catechese,
				taux_mouvements: row.taux_mouvements,
				poids_mouvements: row.poids_mouvements,
				taux_presence: row.taux_presence,
				retraite_ok: row.retraite_ok
			};
		},

		async getEmailOutbox() {
			await ctx.delay();
			const db = await ctx.ready();
			const user = ctx.requireUser(db);
			if (user.role !== 'admin') throw new ApiClientError(403, 'Accès refusé');
			return db.emailOutbox.map((e) => ({ ...e }));
		}
	};
}

export function mouvementsGeres(db: DemoDb, userId: number): number[] {
	return db.mouvements.filter((m) => m.responsable_id === userId && m.actif).map((m) => m.id);
}

export { catecheseRate, mouvementsRate, globalPresenceRate, poidsForEnrollment };
