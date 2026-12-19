import { ApiClientError } from '../client';
import { escapeHtml } from '../../utils/format';
import type {
	Api,
	Attendance,
	AttendanceGrid,
	AttendanceSyncPayload,
	AttendanceWithSession,
	CatechisteDashboard,
	CatechumeneDashboard,
	Classe,
	ClosureIssue,
	ClosureRecap,
	CreateCatechumeneResponse,
	CreateClassInput,
	CreateEvaluationInput,
	CreateSessionInput,
	CreateUserInput,
	CreateYearInput,
	CureDashboard,
	Decision,
	DirecteurDashboard,
	Enrollment,
	Evaluation,
	Grade,
	GradeSyncPayload,
	GradeWithEvaluation,
	LoginResponse,
	PaginatedResponse,
	PresenceStatus,
	PushSubscriptionPayload,
	ResultRow,
	Session,
	SiteDashboard,
	SyncItem,
	SyncResult,
	User,
	ValidationInput,
	Year,
	YearSettings
} from '../types';
import {
	getDb,
	getStoredEnrollments,
	hydrateEnrollment,
	loadDb,
	resetDb,
	saveDb,
	type DemoDb,
	type StoredEnrollment
} from './db';

let currentToken: string | null = null;

function delay(ms?: number): Promise<void> {
	const wait = ms ?? 200 + Math.floor(Math.random() * 300);
	return new Promise((resolve) => setTimeout(resolve, wait));
}

async function ready(): Promise<DemoDb> {
	await loadDb();
	return getDb();
}

function requireUser(db: DemoDb): User {
	if (!currentToken || !db.tokens[currentToken]) {
		throw new ApiClientError(401, 'Non authentifié');
	}
	const user = db.users.find((u) => u.id === db.tokens[currentToken!]);
	if (!user) throw new ApiClientError(401, 'Non authentifié');
	if (user.actif === false) throw new ApiClientError(403, 'Compte désactivé');
	return user;
}

function optionalUser(db: DemoDb): User | null {
	try {
		return requireUser(db);
	} catch {
		return null;
	}
}

function audit(
	db: DemoDb,
	user: User | null,
	action: string,
	details?: string
): void {
	db.auditLogs.unshift({
		id: db.nextIds.audit++,
		user_id: user?.id ?? 0,
		user_identifiant: user?.identifiant,
		action,
		details,
		created_at: new Date().toISOString()
	});
}

function tempPassword(): string {
	return `Tmp${Math.floor(1000 + Math.random() * 9000)}`;
}

function newToken(): string {
	return `mock_${crypto.randomUUID()}`;
}

function presenceRate(
	db: DemoDb,
	enrollmentId: number,
	coefSeance: number,
	coefMesse: number
): number {
	let weightedPresent = 0;
	let weightedTotal = 0;
	for (const session of db.sessions) {
		const items = db.attendances[session.id] ?? [];
		const att = items.find((a) => a.enrollment_id === enrollmentId);
		if (!att) continue;
		const coef = session.type === 'messe' ? coefMesse : coefSeance;
		weightedTotal += coef;
		if (att.statut === 'present' || att.statut === 'absent_justifie') {
			weightedPresent += coef;
		}
	}
	if (weightedTotal === 0) return 100;
	return Math.round((weightedPresent / weightedTotal) * 1000) / 10;
}

function moyenneFor(
	db: DemoDb,
	enrollmentId: number,
	yearId: number
): number | null {
	const enr = getStoredEnrollments(db).find((e) => e.id === enrollmentId);
	if (!enr) return null;
	const settings = db.yearSettings[yearId]?.find((s) => s.level_id === enr.level_id);
	const evals = db.evaluations.filter(
		(ev) => ev.year_id === yearId && ev.level_ids.includes(enr.level_id)
	);

	let sum = 0;
	let coefSum = 0;
	for (const ev of evals) {
		const grade = (db.grades[ev.id] ?? []).find((g) => g.enrollment_id === enrollmentId);
		if (!grade || grade.absent || grade.note === null) continue;
		const coef =
			settings?.evaluations_coefs?.[ev.id] ?? ev.coefficient ?? 1;
		sum += grade.note * coef;
		coefSum += coef;
	}
	if (coefSum === 0) return null;
	return Math.round((sum / coefSum) * 100) / 100;
}

function decisionAuto(
	moyenne: number | null,
	taux: number,
	seuilMoyenne: number,
	seuilPresence: number
): Decision {
	if (moyenne === null) return 'refuse';
	return moyenne >= seuilMoyenne && taux >= seuilPresence ? 'admis' : 'refuse';
}

function decisionFinale(
	auto: Decision,
	comite: Decision | null,
	cure: Decision | null
): Decision {
	if (cure) return cure;
	if (comite) return comite;
	return auto;
}

function buildResultRow(db: DemoDb, e: StoredEnrollment): ResultRow {
	const settings = db.yearSettings[e.year_id]?.find((s) => s.level_id === e.level_id);
	const coefSeance = settings?.coef_seance ?? 1;
	const coefMesse = settings?.coef_messe ?? 0.5;
	const seuilMoyenne = e.seuil_moyenne;
	const seuilPresence = e.seuil_presence;
	const moyenne = moyenneFor(db, e.id, e.year_id);
	const taux = presenceRate(db, e.id, coefSeance, coefMesse);
	const auto = decisionAuto(moyenne, taux, seuilMoyenne, seuilPresence);
	const delib = db.deliberations[e.id];
	const comite = delib?.decision_comite ?? null;
	const cure = delib?.decision_cure ?? null;
	const catechumene = db.catechumenes.find((c) => c.id === e.catechumene_id)!;
	const valide = db.validations.some(
		(v) =>
			v.year_id === e.year_id &&
			((v.scope === 'classe' && v.id === e.class_id) ||
				(v.scope === 'station' && v.id === e.site_id) ||
				(v.scope === 'paroisse' && v.id === 1))
	);

	return {
		enrollment_id: e.id,
		catechumene: {
			id: catechumene.id,
			nom: catechumene.nom,
			prenoms: catechumene.prenoms,
			photo_url: catechumene.photo_url
		},
		level_id: e.level_id,
		site_id: e.site_id,
		class_id: e.class_id,
		moyenne,
		taux_presence: taux,
		decision_auto: auto,
		decision_comite: comite,
		decision_cure: cure,
		decision_finale: decisionFinale(auto, comite, cure),
		motif_comite: delib?.motif_comite ?? null,
		motif_cure: delib?.motif_cure ?? null,
		date_reunion: delib?.date_reunion ?? null,
		valide
	};
}

function htmlBlob(title: string, body: string): Blob {
	const safeTitle = escapeHtml(title);
	const html = `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>${safeTitle}</title>
<style>body{font-family:Georgia,serif;max-width:720px;margin:2rem auto;padding:1rem;color:#1B2430}
h1{color:#1F3A5F} .meta{color:#6B7280;font-size:0.9rem}</style></head>
<body><h1>${safeTitle}</h1>${body}</body></html>`;
	return new Blob([html], { type: 'text/html' });
}

function refreshEffectifs(db: DemoDb): void {
	for (const cls of db.classes) {
		cls.effectif = getStoredEnrollments(db).filter(
			(e) => e.class_id === cls.id && e.statut !== 'archivee'
		).length;
	}
}

function findNextLevelId(db: DemoDb, levelId: number): number | null {
	const level = db.levels.find((l) => l.id === levelId);
	if (!level || level.numero >= 5) return null;
	const next = db.levels.find((l) => l.numero === ((level.numero + 1) as 1 | 2 | 3 | 4 | 5));
	return next?.id ?? null;
}

function findOrCreateClass(
	db: DemoDb,
	yearId: number,
	levelId: number,
	siteId: number
): Classe {
	let cls = db.classes.find(
		(c) => c.year_id === yearId && c.level_id === levelId && c.site_id === siteId
	);
	if (cls) return cls;
	const level = db.levels.find((l) => l.id === levelId)!;
	const site = db.sites.find((s) => s.id === siteId)!;
	cls = {
		id: db.nextIds.class++,
		year_id: yearId,
		level_id: levelId,
		site_id: siteId,
		nom: `${level.libelle} — ${site.nom}`,
		catechiste_id: null,
		effectif: 0
	};
	db.classes.push(cls);
	return cls;
}

export const mockApi: Api = {
	async login(identifiant, password): Promise<LoginResponse> {
		await delay();
		const db = await ready();
		const user = db.users.find((u) => u.identifiant === identifiant);
		if (!user || db.passwords[identifiant] !== password) {
			throw new ApiClientError(401, 'Identifiant ou mot de passe incorrect');
		}
		if (user.actif === false) {
			throw new ApiClientError(403, 'Compte désactivé');
		}
		const token = newToken();
		db.tokens[token] = user.id;
		currentToken = token;
		await saveDb();
		audit(db, user, 'auth.login');
		await saveDb();
		return { token, user: { ...user } };
	},

	async logout(): Promise<void> {
		await delay();
		const db = await ready();
		const user = optionalUser(db);
		if (currentToken) {
			delete db.tokens[currentToken];
			currentToken = null;
			await saveDb();
		}
		audit(db, user, 'auth.logout');
		await saveDb();
	},

	async me(): Promise<User> {
		await delay();
		const db = await ready();
		return { ...requireUser(db) };
	},

	async changePassword(currentPassword, newPassword): Promise<void> {
		await delay();
		const db = await ready();
		const user = requireUser(db);
		if (db.passwords[user.identifiant] !== currentPassword) {
			throw new ApiClientError(422, 'Mot de passe actuel incorrect', {
				current_password: ['Mot de passe actuel incorrect']
			});
		}
		if (!newPassword || newPassword.length < 8) {
			throw new ApiClientError(422, 'Nouveau mot de passe trop court', {
				new_password: ['Le mot de passe doit contenir au moins 8 caractères']
			});
		}
		db.passwords[user.identifiant] = newPassword;
		user.must_change_password = false;
		audit(db, user, 'auth.change_password');
		await saveDb();
	},

	async getSites() {
		await delay();
		const db = await ready();
		requireUser(db);
		return db.sites.map((s) => ({ ...s }));
	},

	async getLevels() {
		await delay();
		const db = await ready();
		requireUser(db);
		return db.levels.map((l) => ({ ...l }));
	},

	async getYears() {
		await delay();
		const db = await ready();
		requireUser(db);
		return db.years.map((y) => ({ ...y }));
	},

	async getYear(id) {
		await delay();
		const db = await ready();
		requireUser(db);
		const year = db.years.find((y) => y.id === id);
		if (!year) throw new ApiClientError(404, 'Année introuvable');
		return { ...year };
	},

	async createYear(data: CreateYearInput): Promise<Year> {
		await delay();
		const db = await ready();
		const user = requireUser(db);
		if (user.role !== 'directeur' && user.role !== 'cure' && user.role !== 'admin') {
			throw new ApiClientError(403, 'Accès refusé');
		}
		const year: Year = {
			id: db.nextIds.year++,
			libelle: data.libelle,
			date_debut: data.date_debut,
			date_fin: data.date_fin,
			statut: 'preparee'
		};
		db.years.push(year);
		const prev = [...db.years].filter((y) => y.id !== year.id).sort((a, b) => b.id - a.id)[0];
		db.yearSettings[year.id] = (prev ? db.yearSettings[prev.id] : undefined)?.map((s) => ({
			...s,
			evaluations_coefs: undefined
		})) ??
			db.levels.map((l) => ({
				level_id: l.id,
				seuil_moyenne: 10,
				seuil_presence: 75,
				coef_seance: 1,
				coef_messe: 0.5
			}));
		db.yearSettingsMeta[year.id] = {
			fige_le: null,
			repris_de: prev?.libelle ?? null
		};
		audit(db, user, 'year.create', year.libelle);
		await saveDb();
		return { ...year };
	},

	async getYearSettings(yearId): Promise<YearSettings> {
		await delay();
		const db = await ready();
		requireUser(db);
		const levels = db.yearSettings[yearId];
		if (!levels) throw new ApiClientError(404, 'Paramètres introuvables');
		const meta = db.yearSettingsMeta[yearId] ?? {};
		return {
			year_id: yearId,
			levels: levels.map((l) => ({ ...l, evaluations_coefs: l.evaluations_coefs ? { ...l.evaluations_coefs } : undefined })),
			fige_le: meta.fige_le ?? null,
			repris_de: meta.repris_de ?? null
		};
	},

	async updateYearSettings(yearId, levels): Promise<YearSettings> {
		await delay();
		const db = await ready();
		const user = requireUser(db);
		if (user.role !== 'directeur' && user.role !== 'admin') {
			throw new ApiClientError(403, 'Accès refusé');
		}
		const year = db.years.find((y) => y.id === yearId);
		if (!year) throw new ApiClientError(404, 'Année introuvable');
		if (year.statut !== 'preparee') {
			throw new ApiClientError(422, 'Les paramètres sont figés après le lancement', {
				statut: ['Année déjà lancée']
			});
		}
		db.yearSettings[yearId] = levels.map((l) => ({ ...l }));
		audit(db, user, 'year.settings_update', String(yearId));
		await saveDb();
		return mockApi.getYearSettings(yearId);
	},

	async launchYear(yearId): Promise<Year> {
		await delay();
		const db = await ready();
		const user = requireUser(db);
		if (user.role !== 'cure') throw new ApiClientError(403, 'Accès refusé');
		const year = db.years.find((y) => y.id === yearId);
		if (!year) throw new ApiClientError(404, 'Année introuvable');
		if (year.statut !== 'preparee') {
			throw new ApiClientError(422, 'Seule une année préparée peut être lancée');
		}
		year.statut = 'ouverte';
		db.yearSettingsMeta[yearId] = {
			...(db.yearSettingsMeta[yearId] ?? {}),
			fige_le: new Date().toISOString().slice(0, 10)
		};
		for (const e of getStoredEnrollments(db).filter((x) => x.year_id === yearId && x.statut === 'previsionnelle')) {
			e.statut = 'active';
		}
		audit(db, user, 'year.launch', year.libelle);
		await saveDb();
		return { ...year };
	},

	async openDeliberation(yearId): Promise<Year> {
		await delay();
		const db = await ready();
		const user = requireUser(db);
		if (user.role !== 'cure' && user.role !== 'directeur') {
			throw new ApiClientError(403, 'Accès refusé');
		}
		const year = db.years.find((y) => y.id === yearId);
		if (!year) throw new ApiClientError(404, 'Année introuvable');
		if (year.statut !== 'ouverte') {
			throw new ApiClientError(422, 'L\'année doit être ouverte');
		}
		year.statut = 'en_deliberation';
		audit(db, user, 'year.open_deliberation', year.libelle);
		await saveDb();
		return { ...year };
	},

	async closureCheck(yearId): Promise<ClosureIssue[]> {
		await delay();
		const db = await ready();
		requireUser(db);
		const issues: ClosureIssue[] = [];
		const yearClasses = db.classes.filter((c) => c.year_id === yearId);

		for (const session of db.sessions.filter((s) => yearClasses.some((c) => c.id === s.class_id))) {
			if (!session.presences_saisies) {
				issues.push({
					code: 'presences_manquantes',
					message: `Présences non saisies : ${session.intitule ?? session.date}`,
					session_id: session.id,
					class_id: session.class_id,
					link: `/sessions/${session.id}/presences`
				});
			}
		}

		const activeEnrs = getStoredEnrollments(db).filter(
			(e) => e.year_id === yearId && e.statut === 'active'
		);
		for (const ev of db.evaluations.filter((e) => e.year_id === yearId)) {
			const expected = activeEnrs.filter((e) => ev.level_ids.includes(e.level_id));
			const grades = db.grades[ev.id] ?? [];
			const missing = expected.filter(
				(e) => !grades.some((g) => g.enrollment_id === e.id && (g.absent || g.note !== null))
			);
			if (missing.length > 0) {
				issues.push({
					code: 'notes_manquantes',
					message: `${missing.length} note(s) manquante(s) pour « ${ev.intitule} »`,
					evaluation_id: ev.id,
					link: `/evaluations/${ev.id}/notes`
				});
			}
		}

		for (const cls of yearClasses) {
			const validated = db.validations.some(
				(v) => v.year_id === yearId && v.scope === 'classe' && v.id === cls.id
			);
			if (!validated) {
				issues.push({
					code: 'classe_non_validee',
					message: `Classe non validée : ${cls.nom}`,
					class_id: cls.id,
					link: `/validations?class_id=${cls.id}`
				});
			}
		}

		return issues;
	},

	async closeYear(yearId): Promise<ClosureRecap> {
		await delay();
		const db = await ready();
		const user = requireUser(db);
		if (user.role !== 'cure') throw new ApiClientError(403, 'Accès refusé');
		const year = db.years.find((y) => y.id === yearId);
		if (!year) throw new ApiClientError(404, 'Année introuvable');

		const issues = await mockApi.closureCheck(yearId);
		if (issues.length > 0) {
			throw new ApiClientError(422, 'Clôture impossible : anomalies restantes', {
				closure: issues.map((i) => i.message)
			});
		}

		const active = getStoredEnrollments(db).filter(
			(e) => e.year_id === yearId && e.statut === 'active'
		);

		let promus = 0;
		let maintenus = 0;
		let archives = 0;
		let attestations = 0;

		const nextYear = db.years.find((y) => y.id !== yearId && y.statut === 'preparee')
			?? db.years.filter((y) => y.id > yearId).sort((a, b) => a.id - b.id)[0];

		for (const e of active) {
			const row = buildResultRow(db, e);
			const level = db.levels.find((l) => l.id === e.level_id)!;

			if (row.decision_finale === 'admis' && level.numero === 5) {
				e.statut = 'archivee';
				archives++;
				attestations++;
			} else if (row.decision_finale === 'admis' && level.numero < 5) {
				e.statut = 'archivee';
				promus++;
				if (nextYear) {
					const nextLevelId = findNextLevelId(db, e.level_id);
					if (nextLevelId) {
						const cls = findOrCreateClass(db, nextYear.id, nextLevelId, e.site_id);
						const settings = db.yearSettings[nextYear.id]?.find((s) => s.level_id === nextLevelId);
						getStoredEnrollments(db).push({
							id: db.nextIds.enrollment++,
							catechumene_id: e.catechumene_id,
							class_id: cls.id,
							year_id: nextYear.id,
							level_id: nextLevelId,
							site_id: e.site_id,
							statut: 'previsionnelle',
							seuil_moyenne: settings?.seuil_moyenne ?? 10,
							seuil_presence: settings?.seuil_presence ?? 75
						});
					}
				}
			} else {
				e.statut = 'archivee';
				maintenus++;
				if (nextYear) {
					const cls = findOrCreateClass(db, nextYear.id, e.level_id, e.site_id);
					const settings = db.yearSettings[nextYear.id]?.find((s) => s.level_id === e.level_id);
					getStoredEnrollments(db).push({
						id: db.nextIds.enrollment++,
						catechumene_id: e.catechumene_id,
						class_id: cls.id,
						year_id: nextYear.id,
						level_id: e.level_id,
						site_id: e.site_id,
						statut: 'previsionnelle',
						seuil_moyenne: settings?.seuil_moyenne ?? 10,
						seuil_presence: settings?.seuil_presence ?? 75
					});
				}
			}
		}

		year.statut = 'cloturee';
		refreshEffectifs(db);
		audit(db, user, 'year.close', year.libelle);
		await saveDb();
		return { promus, maintenus, archives, attestations };
	},

	async getClasses(params = {}) {
		await delay();
		const db = await ready();
		requireUser(db);
		return db.classes
			.filter((c) => {
				if (params.year_id !== undefined && c.year_id !== params.year_id) return false;
				if (params.site_id !== undefined && c.site_id !== params.site_id) return false;
				if (params.level_id !== undefined && c.level_id !== params.level_id) return false;
				return true;
			})
			.map((c) => ({ ...c }));
	},

	async createClass(data: CreateClassInput): Promise<Classe> {
		await delay();
		const db = await ready();
		const user = requireUser(db);
		if (user.role !== 'cure' && user.role !== 'admin' && user.role !== 'directeur') {
			throw new ApiClientError(403, 'Accès refusé');
		}
		const cls: Classe = {
			id: db.nextIds.class++,
			year_id: data.year_id,
			level_id: data.level_id,
			site_id: data.site_id,
			nom: data.nom,
			catechiste_id: data.catechiste_id ?? null,
			effectif: 0
		};
		db.classes.push(cls);
		audit(db, user, 'class.create', cls.nom);
		await saveDb();
		return { ...cls };
	},

	async updateClass(id, data) {
		await delay();
		const db = await ready();
		const user = requireUser(db);
		const cls = db.classes.find((c) => c.id === id);
		if (!cls) throw new ApiClientError(404, 'Classe introuvable');
		Object.assign(cls, data);
		audit(db, user, 'class.update', String(id));
		await saveDb();
		return { ...cls };
	},

	async getUsers(params = {}) {
		await delay();
		const db = await ready();
		requireUser(db);
		return db.users
			.filter((u) => {
				if (params.role && u.role !== params.role) return false;
				if (params.site_id !== undefined && u.site_id !== params.site_id) return false;
				return true;
			})
			.map((u) => ({ ...u }));
	},

	async createUser(data: CreateUserInput): Promise<User> {
		await delay();
		const db = await ready();
		const actor = requireUser(db);
		if (actor.role !== 'admin' && actor.role !== 'cure') {
			throw new ApiClientError(403, 'Accès refusé');
		}
		if (db.users.some((u) => u.identifiant === data.identifiant)) {
			throw new ApiClientError(422, 'Identifiant déjà utilisé', {
				identifiant: ['Cet identifiant existe déjà']
			});
		}
		const user: User = {
			id: db.nextIds.user++,
			nom: data.nom,
			prenoms: data.prenoms,
			identifiant: data.identifiant,
			email: data.email,
			role: data.role,
			site_id: data.site_id ?? null,
			class_id: data.class_id ?? null,
			must_change_password: true,
			actif: true
		};
		db.users.push(user);
		db.passwords[user.identifiant] = tempPassword();
		audit(db, actor, 'user.create', user.identifiant);
		await saveDb();
		return { ...user };
	},

	async updateUser(id, data) {
		await delay();
		const db = await ready();
		const actor = requireUser(db);
		if (actor.role !== 'admin' && actor.role !== 'cure') {
			throw new ApiClientError(403, 'Accès refusé');
		}
		const user = db.users.find((u) => u.id === id);
		if (!user) throw new ApiClientError(404, 'Utilisateur introuvable');
		Object.assign(user, data);
		audit(db, actor, 'user.update', user.identifiant);
		await saveDb();
		return { ...user };
	},

	async resetPassword(userId) {
		await delay();
		const db = await ready();
		const actor = requireUser(db);
		if (actor.role !== 'admin' && actor.role !== 'cure') {
			throw new ApiClientError(403, 'Accès refusé');
		}
		const user = db.users.find((u) => u.id === userId);
		if (!user) throw new ApiClientError(404, 'Utilisateur introuvable');
		const pwd = tempPassword();
		db.passwords[user.identifiant] = pwd;
		user.must_change_password = true;
		audit(db, actor, 'user.reset_password', user.identifiant);
		await saveDb();
		return { mot_de_passe_temporaire: pwd };
	},

	async assignCatechiste(userId, classId) {
		await delay();
		const db = await ready();
		const actor = requireUser(db);
		if (actor.role !== 'cure') throw new ApiClientError(403, 'Accès refusé');
		const user = db.users.find((u) => u.id === userId);
		const cls = db.classes.find((c) => c.id === classId);
		if (!user || !cls) throw new ApiClientError(404, 'Ressource introuvable');
		if (user.role !== 'catechiste' && user.role !== 'responsable_local') {
			throw new ApiClientError(422, 'L\'utilisateur doit être catéchiste');
		}
		const other = db.classes.find(
			(c) => c.year_id === cls.year_id && c.catechiste_id === userId && c.id !== classId
		);
		if (other) {
			other.catechiste_id = null;
		}
		cls.catechiste_id = userId;
		user.class_id = classId;
		user.site_id = cls.site_id;
		db.assignmentHistory.push({
			id: db.nextIds.assignment++,
			user_id: userId,
			class_id: classId,
			assigned_at: new Date().toISOString(),
			assigned_by: actor.id
		});
		audit(db, actor, 'assignment.create', `${user.identifiant} → classe ${classId}`);
		await saveDb();
		return { ...cls };
	},

	async setSiteResponsable(siteId, userId) {
		await delay();
		const db = await ready();
		const actor = requireUser(db);
		if (actor.role !== 'cure') throw new ApiClientError(403, 'Accès refusé');
		const site = db.sites.find((s) => s.id === siteId);
		const user = db.users.find((u) => u.id === userId);
		if (!site || !user) throw new ApiClientError(404, 'Ressource introuvable');
		if (site.est_paroisse) {
			throw new ApiClientError(422, 'La paroisse n\'a pas de responsable local');
		}
		user.role = 'responsable_local';
		user.site_id = siteId;
		db.siteResponsables[siteId] = userId;
		audit(db, actor, 'site.responsable', `${site.nom} → ${user.identifiant}`);
		await saveDb();
	},

	async checkDuplicate(nom, date_naissance) {
		await delay();
		const db = await ready();
		requireUser(db);
		return db.catechumenes.some(
			(c) =>
				c.nom.toLowerCase() === nom.toLowerCase() && c.date_naissance === date_naissance
		);
	},

	async createCatechumene(data): Promise<CreateCatechumeneResponse> {
		await delay();
		const db = await ready();
		const user = requireUser(db);
		if (user.role !== 'catechiste' && user.role !== 'cure' && user.role !== 'admin') {
			throw new ApiClientError(403, 'Accès refusé');
		}
		const cls = db.classes.find((c) => c.id === data.class_id);
		if (!cls) throw new ApiClientError(404, 'Classe introuvable');

		const input = data.catechumene;
		const dup = db.catechumenes.find(
			(c) =>
				c.nom.toLowerCase() === input.nom.toLowerCase() &&
				c.date_naissance === input.date_naissance
		);
		if (dup && !data.force) {
			throw new ApiClientError(422, 'Un catéchumène similaire existe déjà', {
				nom: ['Doublon possible (même nom et date de naissance)']
			});
		}

		const identifiant = `kt${String(db.nextIds.catechumene).padStart(3, '0')}`;
		const pwd = tempPassword();
		const catechumene = {
			id: db.nextIds.catechumene++,
			nom: input.nom,
			prenoms: input.prenoms,
			date_naissance: input.date_naissance,
			lieu_naissance: input.lieu_naissance,
			sexe: input.sexe,
			contact_tuteur: input.contact_tuteur,
			email: input.email,
			est_baptise: input.est_baptise,
			date_bapteme: input.date_bapteme ?? null,
			paroisse_bapteme: input.paroisse_bapteme ?? null,
			photo_url: input.photo_url ?? null,
			identifiant
		};
		db.catechumenes.push(catechumene);

		const settings = db.yearSettings[cls.year_id]?.find((s) => s.level_id === cls.level_id);
		const stored: StoredEnrollment = {
			id: db.nextIds.enrollment++,
			catechumene_id: catechumene.id,
			class_id: cls.id,
			year_id: cls.year_id,
			level_id: cls.level_id,
			site_id: cls.site_id,
			statut: 'active',
			seuil_moyenne: settings?.seuil_moyenne ?? 10,
			seuil_presence: settings?.seuil_presence ?? 75
		};
		db.enrollments.push(stored);

		const account: User = {
			id: db.nextIds.user++,
			nom: catechumene.nom,
			prenoms: catechumene.prenoms,
			identifiant,
			email: input.email,
			role: 'catechumene',
			site_id: cls.site_id,
			class_id: cls.id,
			must_change_password: true
		};
		db.users.push(account);
		db.passwords[identifiant] = pwd;
		refreshEffectifs(db);
		audit(db, user, 'catechumene.create', identifiant);
		await saveDb();

		const enrollment = hydrateEnrollment(db, stored);
		return { catechumene, enrollment, mot_de_passe_temporaire: pwd };
	},

	async getEnrollments(params = {}): Promise<PaginatedResponse<Enrollment>> {
		await delay();
		const db = await ready();
		requireUser(db);
		const page = params.page ?? 1;
		const per_page = params.per_page ?? 50;
		const q = params.q?.toLowerCase().trim();

		let list = getStoredEnrollments(db).filter((e) => {
			if (params.year_id !== undefined && e.year_id !== params.year_id) return false;
			if (params.class_id !== undefined && e.class_id !== params.class_id) return false;
			if (params.site_id !== undefined && e.site_id !== params.site_id) return false;
			if (params.level_id !== undefined && e.level_id !== params.level_id) return false;
			if (q) {
				const c = db.catechumenes.find((x) => x.id === e.catechumene_id);
				if (!c) return false;
				const hay = `${c.nom} ${c.prenoms} ${c.identifiant}`.toLowerCase();
				if (!hay.includes(q)) return false;
			}
			return true;
		});

		const total = list.length;
		const start = (page - 1) * per_page;
		list = list.slice(start, start + per_page);

		return {
			data: list.map((e) => hydrateEnrollment(db, e)),
			meta: { page, per_page, total }
		};
	},

	async getCatechumene(id) {
		await delay();
		const db = await ready();
		requireUser(db);
		const c = db.catechumenes.find((x) => x.id === id);
		if (!c) throw new ApiClientError(404, 'Catéchumène introuvable');
		return { ...c };
	},

	async getCatechumeneHistory(id) {
		await delay();
		const db = await ready();
		requireUser(db);
		return getStoredEnrollments(db)
			.filter((e) => e.catechumene_id === id)
			.map((e) => buildResultRow(db, e));
	},

	async transferEnrollment(id, classId, motif) {
		await delay();
		const db = await ready();
		const user = requireUser(db);
		if (!motif?.trim()) {
			throw new ApiClientError(422, 'Motif obligatoire', {
				motif: ['Le motif est obligatoire']
			});
		}
		const e = getStoredEnrollments(db).find((x) => x.id === id);
		const cls = db.classes.find((c) => c.id === classId);
		if (!e || !cls) throw new ApiClientError(404, 'Ressource introuvable');
		e.class_id = classId;
		e.level_id = cls.level_id;
		e.site_id = cls.site_id;
		refreshEffectifs(db);
		audit(db, user, 'enrollment.transfer', `enr ${id} → ${classId}: ${motif}`);
		await saveDb();
		return hydrateEnrollment(db, e);
	},

	async getSessions(params = {}) {
		await delay();
		const db = await ready();
		requireUser(db);
		return db.sessions
			.filter((s) => {
				if (params.class_id !== undefined && s.class_id !== params.class_id) return false;
				if (params.type && s.type !== params.type) return false;
				if (params.from && s.date < params.from) return false;
				if (params.to && s.date > params.to) return false;
				return true;
			})
			.sort((a, b) => a.date.localeCompare(b.date))
			.map((s) => ({ ...s }));
	},

	async createSession(data: CreateSessionInput): Promise<Session> {
		await delay();
		const db = await ready();
		const user = requireUser(db);
		const session: Session = {
			id: db.nextIds.session++,
			class_id: data.class_id,
			date: data.date,
			type: data.type,
			intitule: data.intitule,
			presences_saisies: false
		};
		db.sessions.push(session);
		db.attendances[session.id] = [];
		audit(db, user, 'session.create', session.date);
		await saveDb();
		return { ...session };
	},

	async getSessionAttendances(sessionId) {
		await delay();
		const db = await ready();
		requireUser(db);
		return [...(db.attendances[sessionId] ?? [])];
	},

	async putSessionAttendances(sessionId, items, motif?) {
		await delay();
		const db = await ready();
		const user = requireUser(db);
		const session = db.sessions.find((s) => s.id === sessionId);
		if (!session) throw new ApiClientError(404, 'Séance introuvable');

		for (const item of items) {
			if (item.statut === 'absent_justifie' && !item.motif?.trim()) {
				throw new ApiClientError(422, 'Motif requis pour une absence justifiée', {
					motif: ['Motif obligatoire']
				});
			}
		}

		const daysOld =
			(Date.now() - new Date(session.date).getTime()) / (1000 * 60 * 60 * 24);
		if (session.presences_saisies && daysOld > 7 && !motif?.trim()) {
			throw new ApiClientError(422, 'Motif requis pour une correction au-delà de 7 jours', {
				motif: ['Motif obligatoire']
			});
		}

		db.attendances[sessionId] = items.map((i) => ({ ...i }));
		session.presences_saisies = true;
		audit(db, user, 'attendance.update', `session ${sessionId}${motif ? `: ${motif}` : ''}`);
		await saveDb();
		return [...items];
	},

	async getAttendances(enrollmentId): Promise<AttendanceWithSession[]> {
		await delay();
		const db = await ready();
		requireUser(db);
		const result: AttendanceWithSession[] = [];
		for (const session of db.sessions) {
			const att = (db.attendances[session.id] ?? []).find(
				(a) => a.enrollment_id === enrollmentId
			);
			if (att) {
				result.push({
					...att,
					session_id: session.id,
					date: session.date,
					type: session.type,
					intitule: session.intitule
				});
			}
		}
		return result.sort((a, b) => a.date.localeCompare(b.date));
	},

	async getAttendanceGrid(classId): Promise<AttendanceGrid> {
		await delay();
		const db = await ready();
		requireUser(db);
		const sessions = db.sessions
			.filter((s) => s.class_id === classId)
			.sort((a, b) => a.date.localeCompare(b.date));
		const enrs = getStoredEnrollments(db).filter(
			(e) => e.class_id === classId && e.statut === 'active'
		);
		const enrollments = enrs.map((e) => {
			const c = db.catechumenes.find((x) => x.id === e.catechumene_id)!;
			return { id: e.id, nom: c.nom, prenoms: c.prenoms };
		});
		const cells: Record<string, PresenceStatus | null> = {};
		for (const e of enrs) {
			for (const s of sessions) {
				const att = (db.attendances[s.id] ?? []).find((a) => a.enrollment_id === e.id);
				cells[`${e.id}:${s.id}`] = att?.statut ?? null;
			}
		}
		return {
			enrollments,
			sessions: sessions.map((s) => ({ ...s })),
			cells
		};
	},

	async getEvaluations(params = {}) {
		await delay();
		const db = await ready();
		requireUser(db);
		return db.evaluations
			.filter((ev) => {
				if (params.year_id !== undefined && ev.year_id !== params.year_id) return false;
				if (params.level_id !== undefined && !ev.level_ids.includes(params.level_id)) return false;
				return true;
			})
			.map((ev) => ({ ...ev, level_ids: [...ev.level_ids] }));
	},

	async createEvaluation(data: CreateEvaluationInput): Promise<Evaluation> {
		await delay();
		const db = await ready();
		const user = requireUser(db);
		if (user.role !== 'directeur') throw new ApiClientError(403, 'Accès refusé');
		const ev: Evaluation = {
			id: db.nextIds.evaluation++,
			year_id: data.year_id,
			intitule: data.intitule,
			date: data.date,
			level_ids: [...data.level_ids],
			coefficient: data.coefficient,
			notes_saisies: 0,
			notes_total: getStoredEnrollments(db).filter(
				(e) =>
					e.year_id === data.year_id &&
					e.statut === 'active' &&
					data.level_ids.includes(e.level_id)
			).length
		};
		db.evaluations.push(ev);
		db.grades[ev.id] = [];

		const settings = db.yearSettings[data.year_id] ?? [];
		for (const ls of settings) {
			if (data.level_ids.includes(ls.level_id)) {
				ls.evaluations_coefs = {
					...(ls.evaluations_coefs ?? {}),
					[ev.id]: data.coefficient
				};
			}
		}

		for (const u of db.users.filter(
			(x) => x.role === 'catechiste' || x.role === 'responsable_local'
		)) {
			const list = db.notifications[u.id] ?? (db.notifications[u.id] = []);
			list.unshift({
				id: db.nextIds.notification++,
				titre: 'Nouvelle évaluation',
				message: `L'évaluation « ${ev.intitule} » est planifiée le ${ev.date}.`,
				type: 'evaluation',
				date: new Date().toISOString().slice(0, 10),
				lu: false,
				evaluation_id: ev.id
			});
		}

		audit(db, user, 'evaluation.create', ev.intitule);
		await saveDb();
		return { ...ev, level_ids: [...ev.level_ids] };
	},

	async updateEvaluation(id, data) {
		await delay();
		const db = await ready();
		const user = requireUser(db);
		if (user.role !== 'directeur') throw new ApiClientError(403, 'Accès refusé');
		const ev = db.evaluations.find((e) => e.id === id);
		if (!ev) throw new ApiClientError(404, 'Évaluation introuvable');
		if (data.intitule !== undefined) ev.intitule = data.intitule;
		if (data.date !== undefined) ev.date = data.date;
		if (data.level_ids !== undefined) ev.level_ids = [...data.level_ids];
		if (data.coefficient !== undefined) ev.coefficient = data.coefficient;
		if (data.year_id !== undefined) ev.year_id = data.year_id;
		audit(db, user, 'evaluation.update', String(id));
		await saveDb();
		return { ...ev, level_ids: [...ev.level_ids] };
	},

	async deleteEvaluation(id) {
		await delay();
		const db = await ready();
		const user = requireUser(db);
		if (user.role !== 'directeur') throw new ApiClientError(403, 'Accès refusé');
		const idx = db.evaluations.findIndex((e) => e.id === id);
		if (idx < 0) throw new ApiClientError(404, 'Évaluation introuvable');
		db.evaluations.splice(idx, 1);
		delete db.grades[id];
		audit(db, user, 'evaluation.delete', String(id));
		await saveDb();
	},

	async getEvaluationGrades(evaluationId, classId?) {
		await delay();
		const db = await ready();
		requireUser(db);
		let grades = [...(db.grades[evaluationId] ?? [])];
		if (classId !== undefined) {
			const enrIds = new Set(
				getStoredEnrollments(db)
					.filter((e) => e.class_id === classId)
					.map((e) => e.id)
			);
			grades = grades.filter((g) => enrIds.has(g.enrollment_id));
		}
		return grades;
	},

	async putEvaluationGrades(evaluationId, classId, items) {
		await delay();
		const db = await ready();
		const user = requireUser(db);
		const ev = db.evaluations.find((e) => e.id === evaluationId);
		if (!ev) throw new ApiClientError(404, 'Évaluation introuvable');

		for (const item of items) {
			if (!item.absent && item.note !== null) {
				if (item.note < 0 || item.note > 20) {
					throw new ApiClientError(422, 'Note hors intervalle 0–20', {
						note: ['La note doit être entre 0 et 20']
					});
				}
			}
		}

		const enrIds = new Set(
			getStoredEnrollments(db)
				.filter((e) => e.class_id === classId)
				.map((e) => e.id)
		);
		const others = (db.grades[evaluationId] ?? []).filter(
			(g) => !enrIds.has(g.enrollment_id)
		);
		db.grades[evaluationId] = [...others, ...items.map((i) => ({ ...i }))];

		const expected = getStoredEnrollments(db).filter(
			(e) =>
				e.year_id === ev.year_id &&
				e.statut === 'active' &&
				ev.level_ids.includes(e.level_id)
		);
		const all = db.grades[evaluationId] ?? [];
		ev.notes_saisies = all.filter((g) => g.absent || g.note !== null).length;
		ev.notes_total = expected.length;

		audit(db, user, 'grades.update', `eval ${evaluationId} class ${classId}`);
		await saveDb();
		return items.map((i) => ({ ...i }));
	},

	async getGrades(enrollmentId): Promise<GradeWithEvaluation[]> {
		await delay();
		const db = await ready();
		requireUser(db);
		const result: GradeWithEvaluation[] = [];
		for (const ev of db.evaluations) {
			const g = (db.grades[ev.id] ?? []).find((x) => x.enrollment_id === enrollmentId);
			if (g) {
				result.push({
					...g,
					evaluation_id: ev.id,
					intitule: ev.intitule,
					coefficient: ev.coefficient,
					date: ev.date
				});
			}
		}
		return result.sort((a, b) => a.date.localeCompare(b.date));
	},

	async getNotifications() {
		await delay();
		const db = await ready();
		const user = requireUser(db);
		return [...(db.notifications[user.id] ?? [])];
	},

	async markNotificationRead(id) {
		await delay();
		const db = await ready();
		const user = requireUser(db);
		const list = db.notifications[user.id] ?? [];
		const n = list.find((x) => x.id === id);
		if (n) n.lu = true;
		await saveDb();
	},

	async subscribePush(subscription: PushSubscriptionPayload) {
		await delay();
		const db = await ready();
		const user = requireUser(db);
		db.pushSubscriptions[user.id] = { endpoint: subscription.endpoint };
		await saveDb();
	},

	async getResults(params = {}) {
		await delay();
		const db = await ready();
		requireUser(db);
		return getStoredEnrollments(db)
			.filter((e) => {
				if (params.year_id !== undefined && e.year_id !== params.year_id) return false;
				if (params.level_id !== undefined && e.level_id !== params.level_id) return false;
				if (params.site_id !== undefined && e.site_id !== params.site_id) return false;
				if (params.class_id !== undefined && e.class_id !== params.class_id) return false;
				return e.statut === 'active' || e.statut === 'archivee';
			})
			.map((e) => buildResultRow(db, e));
	},

	async putDeliberation(enrollmentId, data) {
		await delay();
		const db = await ready();
		const user = requireUser(db);
		if (user.role !== 'directeur') throw new ApiClientError(403, 'Accès refusé');
		const e = getStoredEnrollments(db).find((x) => x.id === enrollmentId);
		if (!e) throw new ApiClientError(404, 'Inscription introuvable');
		const row = buildResultRow(db, e);
		if (data.decision !== row.decision_auto && !data.motif?.trim()) {
			throw new ApiClientError(422, 'Motif obligatoire en cas de modification', {
				motif: ['Le motif est obligatoire']
			});
		}
		db.deliberations[enrollmentId] = {
			...(db.deliberations[enrollmentId] ?? {
				decision_comite: null,
				decision_cure: null
			}),
			decision_comite: data.decision,
			motif_comite: data.motif ?? null,
			date_reunion: data.date_reunion
		};
		audit(db, user, 'deliberation.update', String(enrollmentId));
		await saveDb();
		return buildResultRow(db, e);
	},

	async putCureDecision(enrollmentId, data) {
		await delay();
		const db = await ready();
		const user = requireUser(db);
		if (user.role !== 'cure') throw new ApiClientError(403, 'Accès refusé');
		if (!data.motif?.trim()) {
			throw new ApiClientError(422, 'Motif obligatoire', {
				motif: ['Le motif est obligatoire pour un recalage']
			});
		}
		const e = getStoredEnrollments(db).find((x) => x.id === enrollmentId);
		if (!e) throw new ApiClientError(404, 'Inscription introuvable');
		db.deliberations[enrollmentId] = {
			...(db.deliberations[enrollmentId] ?? {
				decision_comite: null,
				decision_cure: null
			}),
			decision_cure: data.decision,
			motif_cure: data.motif
		};
		audit(db, user, 'cure.decision', String(enrollmentId));
		await saveDb();
		return buildResultRow(db, e);
	},

	async validateScope(data: ValidationInput) {
		await delay();
		const db = await ready();
		const user = requireUser(db);
		if (user.role !== 'cure') throw new ApiClientError(403, 'Accès refusé');
		db.validations = db.validations.filter(
			(v) =>
				!(v.scope === data.scope && v.id === data.id && v.year_id === data.year_id)
		);
		db.validations.push({
			...data,
			validated_at: new Date().toISOString(),
			user_id: user.id
		});
		audit(db, user, 'validation.create', `${data.scope}:${data.id}`);
		await saveDb();
	},

	async confirmAutoDecisions(enrollmentIds, date_reunion) {
		await delay();
		const db = await ready();
		const user = requireUser(db);
		if (user.role !== 'directeur') throw new ApiClientError(403, 'Accès refusé');
		for (const id of enrollmentIds) {
			const e = getStoredEnrollments(db).find((x) => x.id === id);
			if (!e) continue;
			const row = buildResultRow(db, e);
			db.deliberations[id] = {
				...(db.deliberations[id] ?? { decision_comite: null, decision_cure: null }),
				decision_comite: row.decision_auto,
				motif_comite: 'Confirmation de la décision automatique',
				date_reunion
			};
		}
		audit(db, user, 'deliberation.confirm_auto', String(enrollmentIds.length));
		await saveDb();
	},

	async publishDecisions(yearId) {
		await delay();
		const db = await ready();
		const user = requireUser(db);
		if (user.role !== 'directeur' && user.role !== 'cure') {
			throw new ApiClientError(403, 'Accès refusé');
		}
		const year = db.years.find((y) => y.id === yearId);
		if (year && year.statut === 'ouverte') {
			year.statut = 'en_deliberation';
		}
		for (const u of db.users.filter((x) => x.role === 'catechumene')) {
			const list = db.notifications[u.id] ?? (db.notifications[u.id] = []);
			list.unshift({
				id: db.nextIds.notification++,
				titre: 'Décisions publiées',
				message: 'Les décisions de délibération sont disponibles.',
				type: 'systeme',
				date: new Date().toISOString().slice(0, 10),
				lu: false
			});
		}
		audit(db, user, 'deliberation.publish', String(yearId));
		await saveDb();
	},

	async getCureDashboard(): Promise<CureDashboard> {
		await delay();
		const db = await ready();
		requireUser(db);
		const year =
			db.years.find((y) => y.statut === 'ouverte' || y.statut === 'en_deliberation') ??
			db.years[db.years.length - 1]!;
		const active = getStoredEnrollments(db).filter(
			(e) => e.year_id === year.id && e.statut === 'active'
		);
		const rows = active.map((e) => buildResultRow(db, e));
		const presence_moyenne =
			rows.length === 0
				? 0
				: Math.round(
						(rows.reduce((s, r) => s + r.taux_presence, 0) / rows.length) * 10
					) / 10;
		const admis = rows.filter((r) => r.decision_finale === 'admis').length;
		const taux_admission =
			rows.length === 0 ? 0 : Math.round((admis / rows.length) * 1000) / 10;

		const repartition_stations = db.sites.map((site) => {
			const siteRows = rows.filter((r) => r.site_id === site.id);
			const presence =
				siteRows.length === 0
					? 0
					: Math.round(
							(siteRows.reduce((s, r) => s + r.taux_presence, 0) / siteRows.length) * 10
						) / 10;
			return {
				site_id: site.id,
				nom: site.nom,
				effectif: siteRows.length,
				presence
			};
		});

		const yearClasses = db.classes.filter((c) => c.year_id === year.id);
		const classes_sans_saisie = yearClasses
			.filter((c) =>
				db.sessions.some((s) => s.class_id === c.id && !s.presences_saisies)
			)
			.map((c) => {
				const cat = db.users.find((u) => u.id === c.catechiste_id);
				return {
					class_id: c.id,
					nom: c.nom,
					catechiste: cat ? `${cat.prenoms} ${cat.nom}` : undefined
				};
			});

		const issues = await mockApi.closureCheck(year.id);
		const maxIssues = Math.max(issues.length, 1);
		const pct = Math.max(0, Math.min(100, Math.round((1 - issues.length / (maxIssues + 5)) * 100)));

		return {
			kpis: {
				inscrits: active.length,
				presence_moyenne,
				taux_admission
			},
			repartition_stations,
			classes_sans_saisie,
			avancement_cloture: { pct, statut: year.statut },
			alertes: issues.slice(0, 5).map((i) => ({
				type: i.code,
				message: i.message,
				link: i.link
			}))
		};
	},

	async getSiteDashboard(siteId): Promise<SiteDashboard> {
		await delay();
		const db = await ready();
		requireUser(db);
		const year =
			db.years.find((y) => y.statut === 'ouverte' || y.statut === 'en_deliberation') ??
			db.years[db.years.length - 1]!;
		const classes = db.classes.filter((c) => c.year_id === year.id && c.site_id === siteId);

		const presence_par_classe = classes.map((c) => {
			const enrs = getStoredEnrollments(db).filter(
				(e) => e.class_id === c.id && e.statut === 'active'
			);
			const rows = enrs.map((e) => buildResultRow(db, e));
			const presence =
				rows.length === 0
					? 0
					: Math.round(
							(rows.reduce((s, r) => s + r.taux_presence, 0) / rows.length) * 10
						) / 10;
			return { class_id: c.id, nom: c.nom, presence, effectif: enrs.length };
		});

		const saisies_manquantes = classes
			.map((c) => {
				const manquants = db.sessions.filter(
					(s) => s.class_id === c.id && !s.presences_saisies
				).length;
				const cat = db.users.find((u) => u.id === c.catechiste_id);
				return {
					catechiste: cat ? `${cat.prenoms} ${cat.nom}` : 'Non assigné',
					class_id: c.id,
					manquants
				};
			})
			.filter((x) => x.manquants > 0);

		const rows = getStoredEnrollments(db)
			.filter((e) => e.year_id === year.id && e.site_id === siteId && e.statut === 'active')
			.map((e) => buildResultRow(db, e));
		const resultats_provisoires = {
			admis: rows.filter((r) => r.decision_finale === 'admis').length,
			refuses: rows.filter((r) => r.decision_finale === 'refuse').length
		};

		return { presence_par_classe, saisies_manquantes, resultats_provisoires };
	},

	async getCatechisteDashboard(): Promise<CatechisteDashboard> {
		await delay();
		const db = await ready();
		const user = requireUser(db);
		const classe =
			db.classes.find((c) => c.id === user.class_id) ??
			db.classes.find((c) => c.catechiste_id === user.id && c.year_id === 2) ??
			null;

		const today = new Date().toISOString().slice(0, 10);
		const prochaine_evaluation =
			db.evaluations
				.filter((ev) => ev.date >= today)
				.sort((a, b) => a.date.localeCompare(b.date))[0] ?? null;

		const seances_a_saisir = classe
			? db.sessions.filter((s) => s.class_id === classe.id && !s.presences_saisies)
			: [];

		const alertes_absenteisme: CatechisteDashboard['alertes_absenteisme'] = [];
		if (classe) {
			const enrs = getStoredEnrollments(db).filter(
				(e) => e.class_id === classe.id && e.statut === 'active'
			);
			for (const e of enrs) {
				const row = buildResultRow(db, e);
				if (row.taux_presence < e.seuil_presence) {
					alertes_absenteisme.push({
						enrollment_id: e.id,
						nom: `${row.catechumene.prenoms} ${row.catechumene.nom}`,
						taux: row.taux_presence
					});
				}
			}
		}

		const notifications_count = (db.notifications[user.id] ?? []).filter((n) => !n.lu).length;

		return {
			classe: classe ? { ...classe } : null,
			prochaine_evaluation: prochaine_evaluation
				? { ...prochaine_evaluation, level_ids: [...prochaine_evaluation.level_ids] }
				: null,
			seances_a_saisir: seances_a_saisir.map((s) => ({ ...s })),
			alertes_absenteisme,
			notifications_count
		};
	},

	async getDirecteurDashboard(): Promise<DirecteurDashboard> {
		await delay();
		const db = await ready();
		requireUser(db);
		const year =
			db.years.find((y) => y.statut === 'ouverte' || y.statut === 'en_deliberation') ??
			db.years[db.years.length - 1]!;
		const today = new Date().toISOString().slice(0, 10);

		const notes_par_evaluation = db.evaluations
			.filter((ev) => ev.year_id === year.id)
			.map((ev) => {
				const notes_saisies = ev.notes_saisies ?? 0;
				const notes_total = ev.notes_total ?? 0;
				const pct =
					notes_total === 0 ? 0 : Math.round((notes_saisies / notes_total) * 100);
				return {
					evaluation_id: ev.id,
					intitule: ev.intitule,
					notes_saisies,
					notes_total,
					pct
				};
			});

		const calendrier_a_venir = db.evaluations
			.filter((ev) => ev.year_id === year.id && ev.date >= today)
			.sort((a, b) => a.date.localeCompare(b.date))
			.map((ev) => ({ ...ev, level_ids: [...ev.level_ids] }));

		const deliberation_par_niveau = db.levels.map((level) => {
			const enrs = getStoredEnrollments(db).filter(
				(e) => e.year_id === year.id && e.level_id === level.id && e.statut === 'active'
			);
			if (enrs.length === 0) return { level_id: level.id, libelle: level.libelle, pct: 0 };
			const withComite = enrs.filter((e) => db.deliberations[e.id]?.decision_comite).length;
			return {
				level_id: level.id,
				libelle: level.libelle,
				pct: Math.round((withComite / enrs.length) * 100)
			};
		});

		return { notes_par_evaluation, calendrier_a_venir, deliberation_par_niveau };
	},

	async getCatechumeneDashboard(): Promise<CatechumeneDashboard> {
		await delay();
		const db = await ready();
		const user = requireUser(db);
		if (user.role !== 'catechumene') {
			throw new ApiClientError(403, 'Accès réservé aux catéchumènes');
		}
		const cat = db.catechumenes.find((c) => c.identifiant === user.identifiant);
		if (!cat) throw new ApiClientError(404, 'Profil introuvable');
		const e =
			getStoredEnrollments(db).find(
				(x) => x.catechumene_id === cat.id && x.statut === 'active'
			) ?? getStoredEnrollments(db).find((x) => x.catechumene_id === cat.id);
		if (!e) throw new ApiClientError(404, 'Inscription introuvable');

		const classe = db.classes.find((c) => c.id === e.class_id)!;
		const niveau = db.levels.find((l) => l.id === e.level_id)!;
		const catechiste = db.users.find((u) => u.id === classe.catechiste_id);
		const row = buildResultRow(db, e);
		const today = new Date().toISOString().slice(0, 10);
		const prochaine_evaluation =
			db.evaluations
				.filter((ev) => ev.level_ids.includes(e.level_id) && ev.date >= today)
				.sort((a, b) => a.date.localeCompare(b.date))[0] ?? null;

		return {
			niveau: niveau.libelle,
			classe: classe.nom,
			catechiste_nom: catechiste ? `${catechiste.prenoms} ${catechiste.nom}` : '—',
			presence_pct: row.taux_presence,
			moyenne: row.moyenne,
			prochaine_evaluation: prochaine_evaluation
				? { ...prochaine_evaluation, level_ids: [...prochaine_evaluation.level_ids] }
				: null,
			decision_finale: row.decision_finale
		};
	},

	async downloadBulletin(enrollmentId) {
		await delay();
		const db = await ready();
		requireUser(db);
		const e = getStoredEnrollments(db).find((x) => x.id === enrollmentId);
		if (!e) throw new ApiClientError(404, 'Inscription introuvable');
		const row = buildResultRow(db, e);
		const year = db.years.find((y) => y.id === e.year_id);
		return htmlBlob(
			'Bulletin de catéchèse',
			`<p class="meta">${escapeHtml(year?.libelle ?? '')} — ${escapeHtml(row.catechumene.prenoms)} ${escapeHtml(row.catechumene.nom)}</p>
			<p>Moyenne : <strong>${escapeHtml(row.moyenne ?? '—')}</strong> / 20</p>
			<p>Présence : <strong>${escapeHtml(row.taux_presence)} %</strong></p>
			<p>Décision : <strong>${escapeHtml(row.decision_finale)}</strong></p>`
		);
	},

	async downloadAttestation(catechumeneId) {
		await delay();
		const db = await ready();
		requireUser(db);
		const c = db.catechumenes.find((x) => x.id === catechumeneId);
		if (!c) throw new ApiClientError(404, 'Catéchumène introuvable');
		return htmlBlob(
			'Attestation de fin de parcours',
			`<p>Je soussigné, curé de la Paroisse Saint-Joseph, certifie que</p>
			<p><strong>${escapeHtml(c.prenoms)} ${escapeHtml(c.nom)}</strong></p>
			<p>a achevé avec succès le parcours de catéchèse (niveau 5).</p>
			<p class="meta">Document généré en mode démo.</p>`
		);
	},

	async downloadResultsExport(params = {}) {
		await delay();
		const rows = await mockApi.getResults(params);
		const header = 'enrollment_id;nom;prenoms;moyenne;presence;decision\n';
		const lines = rows
			.map(
				(r) =>
					`${r.enrollment_id};${r.catechumene.nom};${r.catechumene.prenoms};${r.moyenne ?? ''};${r.taux_presence};${r.decision_finale}`
			)
			.join('\n');
		return new Blob([header + lines], {
			type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
		});
	},

	async sync(items: SyncItem[]): Promise<SyncResult> {
		await delay();
		const db = await ready();
		requireUser(db);
		const results: SyncResult['results'] = [];

		for (const item of items) {
			try {
				if (item.type === 'attendance') {
					const payload = item.payload as AttendanceSyncPayload;
					await mockApi.putSessionAttendances(payload.session_id, payload.items);
				} else {
					const payload = item.payload as GradeSyncPayload;
					await mockApi.putEvaluationGrades(
						payload.evaluation_id,
						payload.class_id,
						payload.items
					);
				}
				results.push({ client_id: item.client_id, ok: true });
			} catch (err) {
				const message =
					err instanceof ApiClientError ? err.message : 'Erreur de synchronisation';
				results.push({ client_id: item.client_id, ok: false, error: message });
			}
		}
		return { results };
	},

	async getAuditLogs(params = {}) {
		await delay();
		const db = await ready();
		const user = requireUser(db);
		if (user.role !== 'admin') throw new ApiClientError(403, 'Accès refusé');
		const page = params.page ?? 1;
		const per_page = params.per_page ?? 50;
		let list = [...db.auditLogs];
		if (params.user_id !== undefined) {
			list = list.filter((l) => l.user_id === params.user_id);
		}
		if (params.action) {
			list = list.filter((l) => l.action.includes(params.action!));
		}
		if (params.from) {
			list = list.filter((l) => l.created_at >= params.from!);
		}
		if (params.to) {
			list = list.filter((l) => l.created_at <= params.to!);
		}
		const total = list.length;
		const start = (page - 1) * per_page;
		return {
			data: list.slice(start, start + per_page),
			meta: { page, per_page, total }
		};
	},

	async sendReminder(classId) {
		await delay();
		const db = await ready();
		const user = requireUser(db);
		const cls = db.classes.find((c) => c.id === classId);
		const targetId = cls?.catechiste_id ?? undefined;
		if (targetId) {
			const list = db.notifications[targetId] ?? (db.notifications[targetId] = []);
			list.unshift({
				id: db.nextIds.notification++,
				titre: 'Relance',
				message: 'Merci de compléter vos saisies en attente.',
				type: 'systeme',
				date: new Date().toISOString().slice(0, 10),
				lu: false
			});
		}
		audit(db, user, 'reminder.send', `class ${classId}`);
		await saveDb();
	},

	async resetDemoData() {
		await delay();
		currentToken = null;
		await resetDb();
	}
};

/** Permet au store auth d'injecter le token mock après restauration. */
export function setMockToken(token: string | null): void {
	currentToken = token;
}

export function getMockToken(): string | null {
	return currentToken;
}
