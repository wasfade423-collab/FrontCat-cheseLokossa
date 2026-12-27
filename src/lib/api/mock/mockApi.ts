import { ApiClientError } from '../client';
import { escapeHtml } from '../../utils/format';
import { FUTURE_SESSION_MESSAGE, catechumeneDatesError, isFutureIso, todayIso } from '../../utils/dates';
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
	CancelValidationInput,
	ClassLockInfo,
	CreateCatechumeneResponse,
	CreateClassInput,
	CreateEvaluationInput,
	CreateSessionInput,
	CreateUserInput,
	CreateUserResponse,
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
	UpdateCatechumeneContactInput,
	UpdateProfileInput,
	User,
	ValidationInput,
	ValidationRecord,
	Year,
	YearSettings,
	NotificationPreferences,
	LaunchYearResult
} from '../types';
import { isBlockingClosureIssue } from '../types';
import {
	enrollmentInscriptionDate,
	getDb,
	getStoredEnrollments,
	hydrateEnrollment,
	loadDb,
	resetDb,
	saveDb,
	type DemoDb,
	type StoredEnrollment
} from './db';
import {
	catecheseRate,
	decisionAuto as decisionAutoCalc,
	globalPresenceRate,
	mouvementsRate,
	poidsForEnrollment,
	retraiteStatus
} from './presence';
import { notifyAbsence, notifyEvaluationCreated, notifyParentsOfType, prefsFor } from './notify';
import { createPhase2Api, mouvementsGeres } from './phase2';
import { createPhase3Api, ensureTarifs, launchYearPaymentRecap } from './phase3';
import {
	assertCanAccessCatechumene,
	assertCanAccessClass,
	assertCanAccessEnrollment,
	assertRole,
	canSeePaymentAmounts,
	enrollmentVisibleInList,
	publicDirectoryUser
} from './access';
import {
	assertRateLimit,
	RATE_LIMIT_LOGIN_MESSAGE,
	RATE_LIMIT_PASSWORD_MESSAGE
} from '../rateLimit';

let currentToken: string | null = null;

function delay(ms?: number): Promise<void> {
	if (import.meta.env.MODE === 'test') return Promise.resolve();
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
	return catecheseRate(db, enrollmentId, coefSeance, coefMesse);
}

function publicUser(db: DemoDb, user: User): User {
	return { ...user, mouvements_geres: mouvementsGeres(db, user.id) };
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
	seuilPresence: number,
	retraiteOk: boolean | null = null
): Decision {
	return decisionAutoCalc(moyenne, taux, seuilMoyenne, seuilPresence, retraiteOk).decision;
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

function classLockReason(db: DemoDb, classId: number): string | null {
	const cls = db.classes.find((c) => c.id === classId);
	if (!cls) return null;
	const year = db.years.find((y) => y.id === cls.year_id);
	if (year?.statut === 'cloturee') return 'Année clôturée — verrouillée';
	if (db.validations.some((v) => v.year_id === cls.year_id && v.scope === 'paroisse')) {
		return 'Validé — verrouillé (paroisse)';
	}
	if (
		db.validations.some(
			(v) => v.year_id === cls.year_id && v.scope === 'station' && v.id === cls.site_id
		)
	) {
		return 'Validé — verrouillé (station)';
	}
	if (
		db.validations.some((v) => v.year_id === cls.year_id && v.scope === 'classe' && v.id === cls.id)
	) {
		return 'Validé — verrouillé (classe)';
	}
	return null;
}

function assertCanAccessSession(
	db: DemoDb,
	user: User,
	session: { class_id: number }
): void {
	if (user.role === 'catechiste' && user.class_id && session.class_id !== user.class_id) {
		throw new ApiClientError(403, 'Accès non autorisé');
	}
	if (user.role === 'responsable_local' && user.site_id) {
		const cls = db.classes.find((c) => c.id === session.class_id);
		if (cls && cls.site_id !== user.site_id) {
			throw new ApiClientError(403, 'Accès non autorisé');
		}
	}
	if (
		user.role !== 'catechiste' &&
		user.role !== 'responsable_local' &&
		user.role !== 'cure' &&
		user.role !== 'admin' &&
		user.role !== 'directeur'
	) {
		throw new ApiClientError(403, 'Accès non autorisé');
	}
}

function assertClassUnlocked(db: DemoDb, classId: number): void {
	const reason = classLockReason(db, classId);
	if (reason) throw new ApiClientError(423, reason);
}

function concernedReaderIds(db: DemoDb, ev: Evaluation): number[] {
	const yearClasses = db.classes.filter(
		(c) => c.year_id === ev.year_id && ev.level_ids.includes(c.level_id)
	);
	const ids = new Set<number>();
	for (const c of yearClasses) {
		if (c.catechiste_id) ids.add(c.catechiste_id);
		const resp = db.siteResponsables[c.site_id];
		if (resp) ids.add(resp);
	}
	return [...ids];
}

function enrichEvaluation(db: DemoDb, ev: Evaluation): Evaluation {
	const concerned = concernedReaderIds(db, ev);
	const reads = db.evaluationReads?.[ev.id] ?? [];
	return {
		...ev,
		level_ids: [...ev.level_ids],
		lus_catechistes: concerned.filter((id) => reads.includes(id)).length,
		total_catechistes: concerned.length
	};
}

function sortDesc<T>(items: T[], get: (item: T) => string): T[] {
	return [...items].sort((a, b) => get(b).localeCompare(get(a)));
}

function buildResultRow(db: DemoDb, e: StoredEnrollment): ResultRow {
	const settings = db.yearSettings[e.year_id]?.find((s) => s.level_id === e.level_id);
	const coefSeance = settings?.coef_seance ?? 1;
	const coefMesse = settings?.coef_messe ?? 0.5;
	const seuilMoyenne = e.seuil_moyenne;
	const seuilPresence = e.seuil_presence;
	const moyenne = moyenneFor(db, e.id, e.year_id);
	const tauxCatechese = presenceRate(db, e.id, coefSeance, coefMesse);
	const tauxMvt = mouvementsRate(db, e.id);
	const poids = poidsForEnrollment(db, e);
	const global = globalPresenceRate(tauxCatechese, tauxMvt, poids);
	const taux = global.taux;
	const retraiteOk = retraiteStatus(db, e);
	const autoCalc = decisionAutoCalc(moyenne, taux, seuilMoyenne, seuilPresence, retraiteOk);
	const auto = autoCalc.decision;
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
		valide,
		taux_presence_catechese: tauxCatechese,
		taux_mouvements: tauxMvt,
		poids_mouvements: global.poids_applique,
		retraite_ok: retraiteOk,
		motif_auto: autoCalc.motif_auto
	};
}

function htmlBlob(title: string, body: string, extraCss = ''): Blob {
	const safeTitle = escapeHtml(title);
	const html = `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>${safeTitle}</title>
<style>
body{font-family:Georgia,serif;max-width:800px;margin:2rem auto;padding:1.25rem;color:#1B2430;background:#fff}
h1{color:#1F3A5F;margin:0 0 .25rem} .meta{color:#6B7280;font-size:0.9rem}
table{width:100%;border-collapse:collapse;margin:1rem 0} th,td{border:1px solid #d9d1c3;padding:.45rem .6rem;text-align:left}
th{background:#f4efe6;font-size:.8rem;text-transform:uppercase;letter-spacing:.04em}
.badge{display:inline-block;padding:.2rem .7rem;border-radius:999px;font-weight:700}
.admis{background:#e7f4ee;color:#2e7d5b} .refuse{background:#f8eaea;color:#b83a3a}
.sign{margin-top:2.5rem;display:flex;justify-content:space-between;gap:2rem}
.sign div{width:45%;border-top:1px solid #1F3A5F;padding-top:.5rem;text-align:center;font-size:.9rem}
.print-btn{margin:1rem 0;padding:.6rem 1rem;background:#1F3A5F;color:#fff;border:0;border-radius:.6rem;cursor:pointer}
@media print { .print-btn{display:none} body{margin:0;max-width:none} }
${extraCss}
</style></head>
<body>
<button class="print-btn" onclick="window.print()">Imprimer / Enregistrer en PDF</button>
${body}
</body></html>`;
	return new Blob([html], { type: 'text/html' });
}

function refreshEffectifs(db: DemoDb): void {
	for (const cls of db.classes) {
		cls.effectif = getStoredEnrollments(db).filter(
			(e) => e.class_id === cls.id && e.statut === 'active'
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
	const previous = db.classes.find(
		(c) => c.year_id !== yearId && c.level_id === levelId && c.site_id === siteId
	);
	cls = {
		id: db.nextIds.class++,
		year_id: yearId,
		level_id: levelId,
		site_id: siteId,
		nom: `${level.libelle} — ${site.nom}`,
		catechiste_id: previous?.catechiste_id ?? null,
		effectif: 0
	};
	db.classes.push(cls);
	return cls;
}

export const mockApi: Api = {
	async login(identifiant, password): Promise<LoginResponse> {
		await delay();
		assertRateLimit(`login:${identifiant.trim().toLowerCase()}`, RATE_LIMIT_LOGIN_MESSAGE);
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
		return { token, user: publicUser(db, user) };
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
		return publicUser(db, requireUser(db));
	},

	async changePassword(currentPassword, newPassword): Promise<void> {
		await delay();
		const db = await ready();
		const user = requireUser(db);
		assertRateLimit(`change-password:${user.id}`, RATE_LIMIT_PASSWORD_MESSAGE);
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

	async updateProfile(data: UpdateProfileInput): Promise<User> {
		await delay();
		const db = await ready();
		const user = requireUser(db);
		if (!data.nom?.trim() || !data.prenoms?.trim()) {
			throw new ApiClientError(422, 'Nom et prénoms obligatoires', {
				nom: !data.nom?.trim() ? ['Le nom est obligatoire'] : [],
				prenoms: !data.prenoms?.trim() ? ['Les prénoms sont obligatoires'] : []
			});
		}
		user.nom = data.nom.trim();
		user.prenoms = data.prenoms.trim();
		const cat = db.catechumenes.find((c) => c.identifiant === user.identifiant);
		if (cat) {
			cat.nom = user.nom;
			cat.prenoms = user.prenoms;
		}
		audit(db, user, 'auth.update_profile');
		await saveDb();
		return { ...user };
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
			repris_de: prev?.libelle ?? null,
			poids_mouvements: prev
				? (db.yearSettingsMeta[prev.id]?.poids_mouvements ?? 10)
				: 10
		};
		ensureTarifs(db, year.id);
		audit(db, user, 'year.create', year.libelle);
		await saveDb();
		return { ...year };
	},

	async getYearSettings(yearId): Promise<YearSettings> {
		await delay();
		const db = await ready();
		const user = requireUser(db);
		assertRole(user, ['directeur', 'cure', 'admin']);
		const levels = db.yearSettings[yearId];
		if (!levels) throw new ApiClientError(404, 'Paramètres introuvables');
		const meta = db.yearSettingsMeta[yearId] ?? {};
		return {
			year_id: yearId,
			levels: levels.map((l) => ({ ...l, evaluations_coefs: l.evaluations_coefs ? { ...l.evaluations_coefs } : undefined })),
			poids_mouvements: meta.poids_mouvements ?? 10,
			fige_le: meta.fige_le ?? null,
			repris_de: meta.repris_de ?? null,
			tarifs: canSeePaymentAmounts(user.role) ? { ...ensureTarifs(db, yearId) } : undefined
		};
	},

	async updateYearSettings(yearId, levels, poids_mouvements?): Promise<YearSettings> {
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
		if (poids_mouvements !== undefined) {
			const poids = Math.min(100, Math.max(0, Number(poids_mouvements)));
			db.yearSettingsMeta[yearId] = {
				...(db.yearSettingsMeta[yearId] ?? {}),
				poids_mouvements: poids
			};
		}
		audit(db, user, 'year.settings_update', String(yearId));
		await saveDb();
		return mockApi.getYearSettings(yearId);
	},

	async launchYear(yearId): Promise<LaunchYearResult> {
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
		const poids = db.yearSettingsMeta[yearId]?.poids_mouvements ?? 10;
		for (const e of getStoredEnrollments(db).filter((x) => x.year_id === yearId)) {
			e.poids_mouvements = poids;
		}
		refreshEffectifs(db);
		const recap = launchYearPaymentRecap(db, yearId);
		audit(
			db,
			user,
			'year.launch',
			`${year.libelle} · ${recap.reinscriptions_payees} réinscriptions payées, ${recap.reinscriptions_en_attente} en attente`
		);
		await saveDb();
		return { year: { ...year }, ...recap };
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
		const user = requireUser(db);
		assertRole(user, ['cure', 'directeur', 'admin']);
		const issues: ClosureIssue[] = [];
		const yearClasses = db.classes.filter((c) => c.year_id === yearId);

		for (const session of db.sessions.filter((s) => yearClasses.some((c) => c.id === s.class_id))) {
			if (!session.presences_saisies) {
				issues.push({
					code: 'presences_manquantes',
					message: `Présences non saisies : ${session.intitule ?? session.date}`,
					session_id: session.id,
					class_id: session.class_id,
					link: `/app/presences/${session.id}`
				});
			}
		}

		const activeEnrs = getStoredEnrollments(db).filter(
			(e) => e.year_id === yearId && e.statut === 'active'
		);
		for (const ev of db.evaluations.filter((e) => e.year_id === yearId)) {
			// Un élève inscrit après l'évaluation n'est pas attendu à cette note.
			const expected = activeEnrs.filter(
				(e) =>
					ev.level_ids.includes(e.level_id) && enrollmentInscriptionDate(db, e) <= ev.date
			);
			const grades = db.grades[ev.id] ?? [];
			const missing = expected.filter(
				(e) => !grades.some((g) => g.enrollment_id === e.id && (g.absent || g.note !== null))
			);
			if (missing.length > 0) {
				issues.push({
					code: 'notes_manquantes',
					message: `${missing.length} note(s) manquante(s) pour « ${ev.intitule} »`,
					evaluation_id: ev.id,
					link: `/app/notes?evaluation_id=${ev.id}`,
					bloquant: false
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
					link: `/app/validations?class_id=${cls.id}`
				});
			}
		}

		const today = new Date().toISOString().slice(0, 10);
		for (const ev of db.evenements.filter(
			(e) => e.year_id === yearId && e.est_retraite && !e.annule && e.debut.slice(0, 10) <= today
		)) {
			const retraiteDate = ev.debut.slice(0, 10);
			const concerned = getStoredEnrollments(db).filter(
				(e) =>
					e.year_id === yearId &&
					e.statut === 'active' &&
					enrollmentInscriptionDate(db, e) <= retraiteDate &&
					(ev.portee.paroisse ||
						ev.portee.site_ids.length === 0 ||
						ev.portee.site_ids.includes(e.site_id)) &&
					(ev.portee.level_ids.length === 0 || ev.portee.level_ids.includes(e.level_id))
			);
			const presences = db.evenementPresences[ev.id] ?? [];
			const missing = concerned.filter((e) => !presences.some((p) => p.enrollment_id === e.id));
			if (missing.length > 0) {
				issues.push({
					code: 'evenement_presence_manquante',
					message: `Présences de retraite manquantes : « ${ev.titre} » (${missing.length})`,
					evenement_id: ev.id,
					link: `/app/evenements/${ev.id}`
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
		const blocking = issues.filter(isBlockingClosureIssue);
		if (blocking.length > 0) {
			throw new ApiClientError(422, 'Clôture impossible : anomalies restantes', {
				closure: blocking.map((i) => i.message)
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
							statut: 'en_attente_paiement',
							seuil_moyenne: settings?.seuil_moyenne ?? 10,
							seuil_presence: settings?.seuil_presence ?? 75,
							poids_mouvements: db.yearSettingsMeta[nextYear.id]?.poids_mouvements ?? 10,
							date_inscription: nextYear.date_debut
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
						statut: 'en_attente_paiement',
						seuil_moyenne: settings?.seuil_moyenne ?? 10,
						seuil_presence: settings?.seuil_presence ?? 75,
						poids_mouvements: db.yearSettingsMeta[nextYear.id]?.poids_mouvements ?? 10,
						date_inscription: nextYear.date_debut
					});
				}
			}
		}

		if (nextYear) {
			const pendingClosed = getStoredEnrollments(db).filter(
				(e) => e.year_id === yearId && e.statut === 'en_attente_paiement'
			);
			for (const e of pendingClosed) {
				const already = getStoredEnrollments(db).some(
					(n) => n.catechumene_id === e.catechumene_id && n.year_id === nextYear.id
				);
				if (!already) {
					const cls = findOrCreateClass(db, nextYear.id, e.level_id, e.site_id);
					const settings = db.yearSettings[nextYear.id]?.find((s) => s.level_id === e.level_id);
					const nextId = db.nextIds.enrollment++;
					getStoredEnrollments(db).push({
						id: nextId,
						catechumene_id: e.catechumene_id,
						class_id: cls.id,
						year_id: nextYear.id,
						level_id: e.level_id,
						site_id: e.site_id,
						statut: 'en_attente_paiement',
						seuil_moyenne: settings?.seuil_moyenne ?? 10,
						seuil_presence: settings?.seuil_presence ?? 75,
						poids_mouvements: db.yearSettingsMeta[nextYear.id]?.poids_mouvements ?? 10,
						date_inscription: nextYear.date_debut
					});
					for (const d of db.derogations) {
						if (d.enrollment_id === e.id && d.statut === 'en_attente') d.enrollment_id = nextId;
					}
				}
				e.statut = 'archivee';
			}
		}

		year.statut = 'cloturee';
		if (nextYear) {
			for (const u of db.users.filter((x) => x.role === 'catechiste')) {
				const nextCls = db.classes.find(
					(c) => c.year_id === nextYear.id && c.catechiste_id === u.id
				);
				if (nextCls) {
					u.class_id = nextCls.id;
					u.site_id = nextCls.site_id;
				}
			}
		}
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
		assertRole(user, ['cure', 'admin', 'directeur']);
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
		const actor = requireUser(db);
		assertRole(actor, [
			'cure',
			'directeur',
			'admin',
			'responsable_local',
			'catechiste',
			'secretaire'
		]);
		return db.users
			.filter((u) => {
				if (params.role && u.role !== params.role) return false;
				if (params.site_id !== undefined && u.site_id !== params.site_id) return false;
				return true;
			})
			.map((u) => publicDirectoryUser(u, actor));
	},

	async createUser(data: CreateUserInput): Promise<CreateUserResponse> {
		await delay();
		const db = await ready();
		const actor = requireUser(db);
		if (actor.role !== 'admin' && actor.role !== 'cure') {
			throw new ApiClientError(403, 'Accès refusé');
		}
		const errors: Record<string, string[]> = {};
		if (!data.nom?.trim()) errors.nom = ['Le nom est obligatoire'];
		if (!data.prenoms?.trim()) errors.prenoms = ['Les prénoms sont obligatoires'];
		if (!data.identifiant?.trim()) errors.identifiant = ['L\'identifiant est obligatoire'];
		if (data.role === 'admin' && actor.role !== 'admin') {
			errors.role = ['Seul un administrateur peut créer un compte administrateur'];
		}
		const needsSite =
			data.role === 'responsable_local' ||
			data.role === 'catechiste' ||
			data.role === 'catechumene' ||
			data.role === 'responsable_mouvement';
		const needsClass = data.role === 'catechiste' || data.role === 'catechumene';
		if (needsSite && !data.site_id) errors.site_id = ['Le site est obligatoire'];
		if (needsClass && !data.class_id) errors.class_id = ['La classe est obligatoire'];
		if (data.identifiant && db.users.some((u) => u.identifiant === data.identifiant.trim())) {
			errors.identifiant = ['Cet identifiant existe déjà'];
		}
		if (data.class_id) {
			const cls = db.classes.find((c) => c.id === data.class_id);
			if (!cls) errors.class_id = ['Classe introuvable'];
			else if (data.site_id && cls.site_id !== data.site_id) {
				errors.class_id = ['La classe ne correspond pas au site sélectionné'];
			}
		}
		if (Object.keys(errors).length) {
			throw new ApiClientError(422, 'Données invalides', errors);
		}

		const identifiant = data.identifiant.trim();
		const user: User = {
			id: db.nextIds.user++,
			nom: data.nom.trim(),
			prenoms: data.prenoms.trim(),
			identifiant,
			email: data.email?.trim() || undefined,
			role: data.role,
			site_id: data.site_id ?? null,
			class_id: data.class_id ?? null,
			must_change_password: true,
			actif: true
		};
		const pwd = tempPassword();
		db.users.push(user);
		db.passwords[user.identifiant] = pwd;

		if (data.role === 'catechiste' && data.class_id) {
			const cls = db.classes.find((c) => c.id === data.class_id)!;
			if (cls.catechiste_id && cls.catechiste_id !== user.id) {
				const prev = db.users.find((u) => u.id === cls.catechiste_id);
				if (prev && prev.class_id === cls.id) prev.class_id = null;
			}
			cls.catechiste_id = user.id;
			user.class_id = cls.id;
			user.site_id = cls.site_id;
			db.assignmentHistory.push({
				id: db.nextIds.assignment++,
				user_id: user.id,
				class_id: cls.id,
				assigned_at: new Date().toISOString(),
				assigned_by: actor.id
			});
		}

		if (data.role === 'responsable_local' && data.site_id) {
			db.siteResponsables[data.site_id] = user.id;
			user.site_id = data.site_id;
		}

		if (data.role === 'catechumene' && data.class_id) {
			const cls = db.classes.find((c) => c.id === data.class_id)!;
			const catechumene = {
				id: db.nextIds.catechumene++,
				nom: user.nom,
				prenoms: user.prenoms,
				date_naissance: '2014-01-01',
				lieu_naissance: '—',
				sexe: 'M' as const,
				contact_tuteur: '—',
				email: user.email,
				est_baptise: false,
				date_bapteme: null,
				paroisse_bapteme: null,
				photo_url: null,
				identifiant
			};
			db.catechumenes.push(catechumene);
			const settings = db.yearSettings[cls.year_id]?.find((s) => s.level_id === cls.level_id);
			db.enrollments.push({
				id: db.nextIds.enrollment++,
				catechumene_id: catechumene.id,
				class_id: cls.id,
				year_id: cls.year_id,
				level_id: cls.level_id,
				site_id: cls.site_id,
				statut: 'active',
				seuil_moyenne: settings?.seuil_moyenne ?? 10,
				seuil_presence: settings?.seuil_presence ?? 75,
				poids_mouvements: db.yearSettingsMeta[cls.year_id]?.poids_mouvements ?? 10,
				date_inscription: todayIso()
			});
			user.site_id = cls.site_id;
			user.class_id = cls.id;
			refreshEffectifs(db);
		}

		audit(db, actor, 'user.create', user.identifiant);
		await saveDb();
		return { user: { ...user }, mot_de_passe_temporaire: pwd };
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
		const uid = Number(userId);
		const cid = Number(classId);
		const user = db.users.find((u) => u.id === uid);
		const cls = db.classes.find((c) => c.id === cid);
		if (!user || !cls) throw new ApiClientError(404, 'Ressource introuvable');
		if (user.role !== 'catechiste' && user.role !== 'responsable_local') {
			throw new ApiClientError(422, 'L\'utilisateur doit être catéchiste');
		}
		const other = db.classes.find(
			(c) => c.year_id === cls.year_id && c.catechiste_id === uid && c.id !== cid
		);
		if (other) {
			other.catechiste_id = null;
		}
		cls.catechiste_id = uid;
		user.class_id = cid;
		user.site_id = cls.site_id;
		db.assignmentHistory.push({
			id: db.nextIds.assignment++,
			user_id: uid,
			class_id: cid,
			assigned_at: new Date().toISOString(),
			assigned_by: actor.id
		});
		audit(db, actor, 'assignment.create', `${user.identifiant} → classe ${cid}`);
		await saveDb();
		return { ...cls };
	},

	async setSiteResponsable(siteId, userId) {
		await delay();
		const db = await ready();
		const actor = requireUser(db);
		if (actor.role !== 'cure') throw new ApiClientError(403, 'Accès refusé');
		const sid = Number(siteId);
		const uid = Number(userId);
		const site = db.sites.find((s) => s.id === sid);
		const user = db.users.find((u) => u.id === uid);
		if (!site || !user) throw new ApiClientError(404, 'Ressource introuvable');
		if (site.est_paroisse) {
			throw new ApiClientError(422, 'La paroisse n\'a pas de responsable local');
		}
		user.role = 'responsable_local';
		user.site_id = sid;
		db.siteResponsables[sid] = uid;
		audit(db, actor, 'site.responsable', `${site.nom} → ${user.identifiant}`);
		await saveDb();
	},

	async checkDuplicate(nom, date_naissance) {
		await delay();
		const db = await ready();
		const user = requireUser(db);
		assertRole(user, ['secretaire', 'cure', 'admin']);
		return db.catechumenes.some(
			(c) =>
				c.nom.toLowerCase() === nom.toLowerCase() && c.date_naissance === date_naissance
		);
	},

	async createCatechumene(data): Promise<CreateCatechumeneResponse> {
		await delay();
		const db = await ready();
		const user = requireUser(db);
		if (user.role === 'catechiste') {
			throw new ApiClientError(403, 'Action réservée au secrétariat');
		}
		if (user.role !== 'cure' && user.role !== 'admin') {
			throw new ApiClientError(403, 'Accès refusé');
		}
		const cls = db.classes.find((c) => c.id === data.class_id);
		if (!cls) throw new ApiClientError(404, 'Classe introuvable');

		const input = data.catechumene;
		const datesError = catechumeneDatesError({
			date_naissance: input.date_naissance,
			date_bapteme: input.date_bapteme,
			est_baptise: input.est_baptise
		});
		if (datesError) throw new ApiClientError(422, datesError);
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
			seuil_presence: settings?.seuil_presence ?? 75,
			poids_mouvements: db.yearSettingsMeta[cls.year_id]?.poids_mouvements ?? 10,
			date_inscription: todayIso()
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
		const user = requireUser(db);
		const page = params.page ?? 1;
		const per_page = params.per_page ?? 50;
		const q = params.q?.toLowerCase().trim();

		let list = getStoredEnrollments(db).filter((e) => {
			if (!enrollmentVisibleInList(db, user, e)) return false;
			if (params.year_id !== undefined && e.year_id !== params.year_id) return false;
			if (params.class_id !== undefined && e.class_id !== params.class_id) return false;
			if (params.site_id !== undefined && e.site_id !== params.site_id) return false;
			if (params.level_id !== undefined && e.level_id !== params.level_id) return false;
			if (params.statut !== undefined && e.statut !== params.statut) return false;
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
		const user = requireUser(db);
		if (user.role === 'catechiste') {
			const ok = getStoredEnrollments(db).some(
				(e) =>
					e.catechumene_id === id && e.class_id === user.class_id && e.statut === 'active'
			);
			if (!ok) throw new ApiClientError(403, 'Accès refusé');
		} else if (user.role === 'responsable_local') {
			const ok = getStoredEnrollments(db).some(
				(e) => e.catechumene_id === id && e.site_id === user.site_id && e.statut === 'active'
			);
			if (!ok) throw new ApiClientError(403, 'Accès refusé');
		} else if (user.role === 'catechumene' && user.identifiant !== c.identifiant) {
			throw new ApiClientError(403, 'Accès refusé');
		} else if (user.role === 'parent' || user.role === 'responsable_mouvement') {
			throw new ApiClientError(403, 'Accès refusé');
		}
		return { ...c };
	},

	async updateCatechumeneContact(id: number, data: UpdateCatechumeneContactInput) {
		await delay();
		const db = await ready();
		const user = requireUser(db);
		const c = db.catechumenes.find((x) => x.id === id);
		if (!c) throw new ApiClientError(404, 'Catéchumène introuvable');
		if (user.role === 'catechiste') {
			const enr = getStoredEnrollments(db).find(
				(e) => e.catechumene_id === id && e.class_id === user.class_id
			);
			if (!enr) throw new ApiClientError(403, 'Accès refusé');
		} else if (user.role === 'responsable_local') {
			const enr = getStoredEnrollments(db).find(
				(e) => e.catechumene_id === id && e.site_id === user.site_id
			);
			if (!enr) throw new ApiClientError(403, 'Accès refusé');
		} else if (user.role !== 'cure' && user.role !== 'admin') {
			throw new ApiClientError(403, 'Accès refusé');
		}
		if (data.contact_tuteur !== undefined) c.contact_tuteur = data.contact_tuteur;
		if (data.email !== undefined) c.email = data.email;
		audit(db, user, 'catechumene.contact', c.identifiant);
		await saveDb();
		return { ...c };
	},

	async getCatechumeneHistory(id) {
		await delay();
		const db = await ready();
		const user = requireUser(db);
		assertCanAccessCatechumene(db, user, id);
		return sortDesc(
			getStoredEnrollments(db)
				.filter((e) => e.catechumene_id === id)
				.map((e) => buildResultRow(db, e)),
			(r) => String(r.enrollment_id).padStart(8, '0')
		).sort((a, b) => {
			const ya = db.classes.find((c) => c.id === a.class_id)?.year_id ?? 0;
			const yb = db.classes.find((c) => c.id === b.class_id)?.year_id ?? 0;
			return yb - ya;
		});
	},

	async transferEnrollment(id, classId, motif) {
		await delay();
		const db = await ready();
		const user = requireUser(db);
		assertRole(user, ['cure', 'admin']);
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
		const user = requireUser(db);
		if (
			user.role === 'catechiste' &&
			user.class_id &&
			params.class_id !== undefined &&
			params.class_id !== user.class_id
		) {
			throw new ApiClientError(403, 'Accès non autorisé');
		}
		if (params.class_id !== undefined) {
			assertCanAccessClass(db, user, params.class_id);
		}
		return db.sessions
			.filter((s) => {
				if (user.role === 'catechiste' && user.class_id && s.class_id !== user.class_id) {
					return false;
				}
				if (user.role === 'responsable_local' && user.site_id) {
					const cls = db.classes.find((c) => c.id === s.class_id);
					if (!cls || cls.site_id !== user.site_id) return false;
				}
				if (
					user.role !== 'catechiste' &&
					user.role !== 'responsable_local' &&
					user.role !== 'cure' &&
					user.role !== 'directeur' &&
					user.role !== 'admin'
				) {
					return false;
				}
				if (params.class_id !== undefined && s.class_id !== params.class_id) return false;
				if (params.type && s.type !== params.type) return false;
				if (params.from && s.date < params.from) return false;
				if (params.to && s.date > params.to) return false;
				return true;
			})
			.sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id)
			.map((s) => ({ ...s }));
	},

	async createSession(data: CreateSessionInput): Promise<Session> {
		await delay();
		const db = await ready();
		const user = requireUser(db);
		if (user.role === 'catechiste') {
			if (!user.class_id || data.class_id !== user.class_id) {
				throw new ApiClientError(403, 'Accès non autorisé');
			}
		} else if (user.role !== 'cure' && user.role !== 'admin') {
			throw new ApiClientError(403, 'Accès refusé');
		}
		if (isFutureIso(data.date)) {
			throw new ApiClientError(422, FUTURE_SESSION_MESSAGE, {
				date: ['La date doit être antérieure ou égale à aujourd’hui']
			});
		}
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
		const user = requireUser(db);
		const session = db.sessions.find((s) => s.id === sessionId);
		if (!session) throw new ApiClientError(404, 'Séance introuvable');
		assertCanAccessSession(db, user, session);
		return [...(db.attendances[sessionId] ?? [])];
	},

	async putSessionAttendances(sessionId, items, motif?) {
		await delay();
		const db = await ready();
		const user = requireUser(db);
		const session = db.sessions.find((s) => s.id === sessionId);
		if (!session) throw new ApiClientError(404, 'Séance introuvable');
		assertClassUnlocked(db, session.class_id);
		assertCanAccessSession(db, user, session);
		if (user.role === 'responsable_local') {
			throw new ApiClientError(403, 'Le responsable local consulte les présences en lecture seule');
		}
		if (user.role !== 'catechiste' && user.role !== 'cure' && user.role !== 'admin') {
			throw new ApiClientError(403, 'Accès refusé');
		}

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

		const previous = db.attendances[sessionId] ?? [];
		db.attendances[sessionId] = items.map((i) => ({ ...i }));
		session.presences_saisies = true;
		for (const item of items) {
			if (item.statut === 'absent') {
				const prev = previous.find((p) => p.enrollment_id === item.enrollment_id);
				if (!prev || prev.statut !== 'absent') {
					notifyAbsence(
						db,
						item.enrollment_id,
						`${session.type === 'messe' ? 'messe' : 'séance'} du ${session.date}`
					);
				}
			}
		}
		audit(db, user, 'attendance.update', `session ${sessionId}${motif ? `: ${motif}` : ''}`);
		await saveDb();
		return [...items];
	},

	async getAttendances(enrollmentId): Promise<AttendanceWithSession[]> {
		await delay();
		const db = await ready();
		const user = requireUser(db);
		assertCanAccessEnrollment(db, user, enrollmentId);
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
		return result.sort((a, b) => b.date.localeCompare(a.date) || b.session_id - a.session_id);
	},

	async getAttendanceGrid(classId): Promise<AttendanceGrid> {
		await delay();
		const db = await ready();
		const user = requireUser(db);
		assertCanAccessClass(db, user, classId);
		const sessions = db.sessions
			.filter((s) => s.class_id === classId)
			.sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);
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
		const user = requireUser(db);
		let yearId = params.year_id;
		let levelId = params.level_id;
		if (user.role === 'catechiste' && user.class_id) {
			const cls = db.classes.find((c) => c.id === user.class_id);
			if (cls) {
				yearId = cls.year_id;
				levelId = cls.level_id;
			}
		}
		return db.evaluations
			.filter((ev) => {
				if (yearId !== undefined && ev.year_id !== yearId) return false;
				if (levelId !== undefined && !ev.level_ids.includes(levelId)) return false;
				return true;
			})
			.sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id)
			.map((ev) => enrichEvaluation(db, ev));
	},

	async acknowledgeEvaluation(evaluationId: number) {
		await delay();
		const db = await ready();
		const user = requireUser(db);
		const ev = db.evaluations.find((e) => e.id === evaluationId);
		if (!ev) throw new ApiClientError(404, 'Évaluation introuvable');
		if (!db.evaluationReads) db.evaluationReads = {};
		const list = db.evaluationReads[evaluationId] ?? (db.evaluationReads[evaluationId] = []);
		if (!list.includes(user.id)) list.push(user.id);
		for (const n of db.notifications[user.id] ?? []) {
			if (n.evaluation_id === evaluationId) n.lu = true;
		}
		audit(db, user, 'evaluation.acknowledge', String(evaluationId));
		await saveDb();
	},

	async createEvaluation(data: CreateEvaluationInput): Promise<Evaluation> {
		await delay();
		const db = await ready();
		const user = requireUser(db);
		if (user.role !== 'directeur' && user.role !== 'cure') {
			throw new ApiClientError(403, 'Seuls le Directeur et le Curé peuvent créer une évaluation');
		}
		const year = db.years.find((y) => y.id === data.year_id);
		if (!year) throw new ApiClientError(404, 'Année introuvable');
		if (year.statut === 'cloturee') {
			throw new ApiClientError(422, 'Impossible de créer une évaluation sur une année clôturée');
		}
		if (!data.intitule?.trim()) {
			throw new ApiClientError(422, 'Intitulé obligatoire', {
				intitule: ['L’intitulé est obligatoire']
			});
		}
		if (!data.date) {
			throw new ApiClientError(422, 'Date obligatoire', { date: ['La date est obligatoire'] });
		}
		if (!data.level_ids?.length) {
			throw new ApiClientError(422, 'Niveau obligatoire', {
				level_ids: ['Sélectionnez au moins un niveau']
			});
		}
		const ev: Evaluation = {
			id: db.nextIds.evaluation++,
			year_id: data.year_id,
			intitule: data.intitule.trim(),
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

		notifyEvaluationCreated(db, ev);

		audit(db, user, 'evaluation.create', ev.intitule);
		await saveDb();
		return { ...ev, level_ids: [...ev.level_ids] };
	},

	async updateEvaluation(id, data) {
		await delay();
		const db = await ready();
		const user = requireUser(db);
		if (user.role !== 'directeur' && user.role !== 'cure') {
			throw new ApiClientError(403, 'Accès refusé');
		}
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
		if (user.role !== 'directeur' && user.role !== 'cure') {
			throw new ApiClientError(403, 'Accès refusé');
		}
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
		const user = requireUser(db);
		if (classId !== undefined) {
			assertCanAccessClass(db, user, classId);
		} else {
			assertRole(user, ['cure', 'directeur', 'admin']);
		}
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
		if (user.role !== 'catechiste' && user.role !== 'cure') {
			throw new ApiClientError(403, 'Accès refusé');
		}
		if (user.role === 'catechiste' && user.class_id !== classId) {
			throw new ApiClientError(403, 'Accès refusé');
		}
		const ev = db.evaluations.find((e) => e.id === evaluationId);
		if (!ev) throw new ApiClientError(404, 'Évaluation introuvable');
		const cls = db.classes.find((c) => c.id === classId);
		if (!cls) throw new ApiClientError(404, 'Classe introuvable');
		if (cls.year_id !== ev.year_id) {
			throw new ApiClientError(422, 'Cette évaluation n’appartient pas à l’année de la classe');
		}
		if (!ev.level_ids.includes(cls.level_id)) {
			throw new ApiClientError(422, 'Cette évaluation ne concerne pas le niveau de la classe');
		}
		assertClassUnlocked(db, classId);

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
		const user = requireUser(db);
		assertCanAccessEnrollment(db, user, enrollmentId);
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
		return result.sort((a, b) => b.date.localeCompare(a.date) || b.evaluation_id - a.evaluation_id);
	},

	async getNotifications(params = {}) {
		await delay();
		const db = await ready();
		const user = requireUser(db);
		let list = [...(db.notifications[user.id] ?? [])];
		if (params.catechumene_id !== undefined) {
			list = list.filter((n) => n.catechumene_id === params.catechumene_id);
		}
		return sortDesc(list, (n) => n.date);
	},

	async getNotificationPreferences(): Promise<NotificationPreferences> {
		await delay();
		const db = await ready();
		const user = requireUser(db);
		return prefsFor(db, user.id);
	},

	async updateNotificationPreferences(
		prefs: Partial<NotificationPreferences>
	): Promise<NotificationPreferences> {
		await delay();
		const db = await ready();
		const user = requireUser(db);
		db.notificationPrefs[user.id] = { ...prefsFor(db, user.id), ...prefs };
		await saveDb();
		return prefsFor(db, user.id);
	},

	async markNotificationRead(id) {
		await delay();
		const db = await ready();
		const user = requireUser(db);
		const list = db.notifications[user.id] ?? [];
		const n = list.find((x) => x.id === id);
		if (n) {
			n.lu = true;
			if (n.evaluation_id) {
				const list = db.evaluationReads[n.evaluation_id] ?? (db.evaluationReads[n.evaluation_id] = []);
				if (!list.includes(user.id)) list.push(user.id);
			}
		}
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
		const user = requireUser(db);
		assertRole(user, ['cure', 'directeur', 'responsable_local', 'catechiste']);
		return getStoredEnrollments(db)
			.filter((e) => {
				if (user.role === 'catechiste' && user.class_id && e.class_id !== user.class_id) {
					return false;
				}
				if (user.role === 'responsable_local' && user.site_id && e.site_id !== user.site_id) {
					return false;
				}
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
		assertClassUnlocked(db, e.class_id);
		const row = buildResultRow(db, e);
		if (
			(data.decision !== row.decision_auto || data.decision !== row.decision_finale) &&
			!data.motif?.trim()
		) {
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
		const e = getStoredEnrollments(db).find((x) => x.id === enrollmentId);
		if (!e) throw new ApiClientError(404, 'Inscription introuvable');
		assertClassUnlocked(db, e.class_id);
		const row = buildResultRow(db, e);
		if (
			(data.decision !== row.decision_auto || data.decision !== row.decision_finale) &&
			!data.motif?.trim()
		) {
			throw new ApiClientError(422, 'Motif obligatoire en cas de modification', {
				motif: ['Le motif est obligatoire']
			});
		}
		db.deliberations[enrollmentId] = {
			...(db.deliberations[enrollmentId] ?? {
				decision_comite: null,
				decision_cure: null
			}),
			decision_cure: data.decision,
			motif_cure: data.motif?.trim() || null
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

	async getValidations(yearId: number): Promise<ValidationRecord[]> {
		await delay();
		const db = await ready();
		const user = requireUser(db);
		assertRole(user, ['cure', 'directeur', 'admin', 'responsable_local', 'catechiste']);
		return db.validations.filter((v) => v.year_id === yearId).map((v) => ({ ...v }));
	},

	async cancelValidation(data: CancelValidationInput) {
		await delay();
		const db = await ready();
		const user = requireUser(db);
		if (user.role !== 'cure') throw new ApiClientError(403, 'Accès refusé');
		if (!data.motif?.trim()) {
			throw new ApiClientError(422, 'Motif obligatoire', {
				motif: ['Le motif est obligatoire pour annuler une validation']
			});
		}
		const year = db.years.find((y) => y.id === data.year_id);
		if (year?.statut === 'cloturee') {
			throw new ApiClientError(422, 'Impossible d\'annuler une validation après clôture');
		}
		db.validations = db.validations.filter(
			(v) => !(v.scope === data.scope && v.id === data.id && v.year_id === data.year_id)
		);
		audit(db, user, 'validation.cancel', `${data.scope}:${data.id}: ${data.motif}`);
		await saveDb();
	},

	async getClassLock(classId: number): Promise<ClassLockInfo> {
		await delay();
		const db = await ready();
		requireUser(db);
		const reason = classLockReason(db, classId);
		return { locked: !!reason, reason };
	},

	async putCureDecisionsBatch(enrollmentIds, data) {
		for (const id of enrollmentIds) {
			await mockApi.putCureDecision(id, data);
		}
	},

	async putDeliberationsBatch(enrollmentIds, data) {
		for (const id of enrollmentIds) {
			await mockApi.putDeliberation(id, data);
		}
	},

	async confirmAutoDecisions(enrollmentIds, date_reunion) {
		await delay();
		const db = await ready();
		const user = requireUser(db);
		if (user.role !== 'directeur') throw new ApiClientError(403, 'Accès refusé');
		for (const id of enrollmentIds) {
			const e = getStoredEnrollments(db).find((x) => x.id === id);
			if (!e) continue;
			assertClassUnlocked(db, e.class_id);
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
				type: 'decision',
				date: new Date().toISOString().slice(0, 10),
				lu: false
			});
			const cat = db.catechumenes.find((c) => c.identifiant === u.identifiant);
			if (cat) {
				notifyParentsOfType(
					db,
					cat.id,
					'decision',
					'Décision publiée',
					`La décision concernant ${cat.prenoms} ${cat.nom} est disponible.`
				);
			}
		}
		audit(db, user, 'deliberation.publish', String(yearId));
		await saveDb();
	},

	async getCureDashboard(): Promise<CureDashboard> {
		await delay();
		const db = await ready();
		const user = requireUser(db);
		assertRole(user, ['cure', 'admin']);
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
		const blockingIssues = issues.filter(isBlockingClosureIssue);
		const maxIssues = Math.max(blockingIssues.length, 1);
		const pct = Math.max(
			0,
			Math.min(100, Math.round((1 - blockingIssues.length / (maxIssues + 5)) * 100))
		);

		return {
			kpis: {
				inscrits: active.length,
				presence_moyenne,
				taux_admission
			},
			repartition_stations,
			classes_sans_saisie,
			avancement_cloture: { pct, statut: year.statut },
			alertes: blockingIssues.slice(0, 5).map((i) => ({
				type: i.code,
				message: i.message,
				link: i.link
			})),
			reinscriptions_en_attente: getStoredEnrollments(db).filter(
				(e) => e.statut === 'en_attente_paiement'
			).length,
			derogations_a_traiter: db.derogations.filter((d) => d.statut === 'en_attente').length
		};
	},

	async getSiteDashboard(siteId): Promise<SiteDashboard> {
		await delay();
		const db = await ready();
		const user = requireUser(db);
		assertRole(user, ['responsable_local', 'cure', 'directeur', 'admin']);
		if (user.role === 'responsable_local' && user.site_id !== siteId) {
			throw new ApiClientError(403, 'Accès non autorisé');
		}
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
					level_id: c.level_id,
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

		return {
			presence_par_classe,
			saisies_manquantes,
			resultats_provisoires,
			reinscriptions_en_attente: getStoredEnrollments(db).filter(
				(e) => e.site_id === siteId && e.statut === 'en_attente_paiement'
			).length
		};
	},

	async getCatechisteDashboard(): Promise<CatechisteDashboard> {
		await delay();
		const db = await ready();
		const user = requireUser(db);
		assertRole(user, ['catechiste', 'admin']);
		const currentYearId =
			db.years.find((y) => y.statut === 'ouverte' || y.statut === 'en_deliberation')?.id ??
			db.years.find((y) => y.statut === 'preparee')?.id ??
			db.years.at(-1)?.id;
		const classe =
			db.classes.find((c) => c.id === user.class_id) ??
			db.classes.find((c) => c.catechiste_id === user.id && c.year_id === currentYearId) ??
			null;

		const today = new Date().toISOString().slice(0, 10);
		const prochaine_evaluation =
			db.evaluations
				.filter(
					(ev) =>
						ev.date >= today &&
						(!classe || (ev.year_id === classe.year_id && ev.level_ids.includes(classe.level_id)))
				)
				.sort((a, b) => a.date.localeCompare(b.date))[0] ?? null;

		const seances_a_saisir = classe
			? db.sessions
					.filter((s) => s.class_id === classe.id && !s.presences_saisies)
					.sort((a, b) => b.date.localeCompare(a.date))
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
		const user = requireUser(db);
		assertRole(user, ['directeur', 'cure', 'admin']);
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
		const user = requireUser(db);
		const e = assertCanAccessEnrollment(db, user, enrollmentId);
		const year = db.years.find((y) => y.id === e.year_id);
		if (year?.statut !== 'cloturee') {
			throw new ApiClientError(422, 'Le bulletin est disponible dès que le Curé clôture l\'année');
		}
		const row = buildResultRow(db, e);
		const cat = db.catechumenes.find((c) => c.id === e.catechumene_id)!;
		const cls = db.classes.find((c) => c.id === e.class_id)!;
		const site = db.sites.find((s) => s.id === e.site_id);
		const catechiste = db.users.find((u) => u.id === cls.catechiste_id);
		const grades = await mockApi.getGrades(enrollmentId);
		const attendances = db.sessions.filter((s) => s.class_id === e.class_id);
		let presents = 0;
		let absents = 0;
		let justifies = 0;
		for (const s of attendances) {
			const att = (db.attendances[s.id] ?? []).find((a) => a.enrollment_id === e.id);
			if (!att) continue;
			if (att.statut === 'present') presents++;
			else if (att.statut === 'absent') absents++;
			else justifies++;
		}
		const gradeRows = grades
			.map(
				(g) =>
					`<tr><td>${escapeHtml(g.intitule)}</td><td>${escapeHtml(g.coefficient)}</td><td>${
						g.absent ? 'Absent' : escapeHtml(g.note ?? '—')
					}</td></tr>`
			)
			.join('');
		const decisionLabel = row.decision_finale === 'admis' ? 'Admis' : 'Refusé';
		const decisionClass = row.decision_finale === 'admis' ? 'admis' : 'refuse';
		return htmlBlob(
			'Bulletin de catéchèse',
			`<header>
				<p class="meta">Paroisse Saint-Joseph · ${escapeHtml(site?.nom ?? '')}</p>
				<h1>Bulletin de catéchèse</h1>
				<p class="meta">Année pastorale ${escapeHtml(year?.libelle ?? '')}</p>
			</header>
			<section>
				<p><strong>${escapeHtml(cat.prenoms)} ${escapeHtml(cat.nom)}</strong> · ${escapeHtml(cat.identifiant)}</p>
				<p class="meta">${escapeHtml(cls.nom)} · Catéchiste : ${escapeHtml(
					catechiste ? `${catechiste.prenoms} ${catechiste.nom}` : '—'
				)}</p>
			</section>
			<h2>Notes</h2>
			<table>
				<thead><tr><th>Évaluation</th><th>Coefficient</th><th>Note / 20</th></tr></thead>
				<tbody>${gradeRows || '<tr><td colspan="3">Aucune note</td></tr>'}</tbody>
			</table>
			<p>Moyenne pondérée : <strong>${escapeHtml(row.moyenne ?? '—')}</strong> / 20</p>
			<h2>Présences</h2>
			<p>Présents : <strong>${presents}</strong> · Absents non justifiés : <strong>${absents}</strong> · Absents justifiés : <strong>${justifies}</strong></p>
			<p>Taux de présence : <strong>${escapeHtml(row.taux_presence)} %</strong></p>
			<p>Décision finale : <span class="badge ${decisionClass}">${decisionLabel}</span></p>
			<div class="sign">
				<div>Signature du Curé</div>
				<div>Cachet de la paroisse</div>
			</div>`
		);
	},

	async downloadAttestation(catechumeneId) {
		await delay();
		const db = await ready();
		const user = requireUser(db);
		assertCanAccessCatechumene(db, user, catechumeneId);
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

		if (!db.syncProcessedClientIds) db.syncProcessedClientIds = [];
		const processed = new Set(db.syncProcessedClientIds);

		for (const item of items) {
			if (item.client_id && processed.has(item.client_id)) {
				results.push({ client_id: item.client_id, ok: true });
				continue;
			}
			try {
				if (item.type === 'attendance') {
					const payload = item.payload as AttendanceSyncPayload;
					await mockApi.putSessionAttendances(payload.session_id, payload.items, payload.motif);
				} else if (item.type === 'repetition_presence') {
					const payload = item.payload as import('../types').RepetitionPresenceSyncPayload;
					await mockApi.putRepetitionPresences(payload.repetition_id, payload.items, payload.motif);
				} else if (item.type === 'evenement_presence') {
					const payload = item.payload as import('../types').EvenementPresenceSyncPayload;
					await mockApi.putEvenementPresences(
						payload.evenement_id,
						payload.class_id,
						payload.items,
						payload.motif
					);
				} else {
					const payload = item.payload as GradeSyncPayload;
					await mockApi.putEvaluationGrades(
						payload.evaluation_id,
						payload.class_id,
						payload.items
					);
				}
				results.push({ client_id: item.client_id, ok: true });
				if (item.client_id) {
					processed.add(item.client_id);
					db.syncProcessedClientIds = [...processed];
				}
			} catch (err) {
				const message =
					err instanceof ApiClientError ? err.message : 'Erreur de synchronisation';
				const status = err instanceof ApiClientError ? err.status : undefined;
				results.push({
					client_id: item.client_id,
					ok: false,
					error: message,
					status,
					code: status === 422 ? 'validation_error' : undefined,
					details: err instanceof ApiClientError ? err.errors : undefined
				});
			}
		}
		await saveDb();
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
		list.sort((a, b) => b.created_at.localeCompare(a.created_at) || b.id - a.id);
		const total = list.length;
		const start = (page - 1) * per_page;
		return {
			data: list.slice(start, start + per_page),
			meta: { page, per_page, total }
		};
	},

	async sendReminder(classId, sessionId?) {
		await delay();
		const db = await ready();
		const user = requireUser(db);
		assertRole(user, ['cure', 'directeur', 'responsable_local', 'admin']);
		assertCanAccessClass(db, user, classId);
		const cls = db.classes.find((c) => c.id === classId);
		const targetId = cls?.catechiste_id ?? undefined;
		const session = sessionId ? db.sessions.find((s) => s.id === sessionId) : undefined;
		if (targetId) {
			const list = db.notifications[targetId] ?? (db.notifications[targetId] = []);
			list.unshift({
				id: db.nextIds.notification++,
				titre: 'Relance',
				message: session
					? `Merci de saisir les présences de « ${session.intitule ?? session.date} ».`
					: 'Merci de compléter vos saisies en attente.',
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
	},

	...createPhase2Api({
		delay,
		ready,
		requireUser,
		audit,
		tempPassword,
		buildResultRow,
		getGrades: (enrollmentId) => mockApi.getGrades(enrollmentId),
		getAttendances: (enrollmentId) => mockApi.getAttendances(enrollmentId)
	}),

	...createPhase3Api({
		delay,
		ready,
		requireUser,
		audit,
		tempPassword,
		buildResultRow,
		getGrades: (enrollmentId) => mockApi.getGrades(enrollmentId),
		getAttendances: (enrollmentId) => mockApi.getAttendances(enrollmentId)
	})
};

/** Permet au store auth d'injecter le token mock après restauration. */
export function setMockToken(token: string | null): void {
	currentToken = token;
}

export function getMockToken(): string | null {
	return currentToken;
}
