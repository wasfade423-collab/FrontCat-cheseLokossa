import { get, set, del } from 'idb-keyval';
import type {
	AppNotification,
	Attendance,
	AuditLog,
	Catechumene,
	Classe,
	Decision,
	EmailOutboxItem,
	Enrollment,
	Evaluation,
	Evenement,
	EvenementPresence,
	Grade,
	Level,
	LevelSettings,
	Mouvement,
	MouvementMembre,
	NotificationPreferences,
	ParentLink,
	Paiement,
	PresenceStatus,
	Repetition,
	RepetitionPresence,
	Session,
	SessionType,
	Site,
	Tarifs,
	User,
	Year,
	DemandeDerogation
} from '../types';
import { seedPhase2 } from './seed-phase2';
import { seedPhase3 } from './seed-phase3';

export const DB_KEY = 'catechese-demo-db-v7';

export interface DeliberationRecord {
	decision_comite: Decision | null;
	motif_comite?: string | null;
	date_reunion?: string | null;
	decision_cure: Decision | null;
	motif_cure?: string | null;
}

export interface ValidationRecord {
	scope: 'classe' | 'station' | 'paroisse';
	id: number;
	year_id: number;
	validated_at: string;
	user_id: number;
}

export interface AssignmentHistoryEntry {
	id: number;
	user_id: number;
	class_id: number;
	assigned_at: string;
	assigned_by: number;
}

export interface YearSettingsMeta {
	fige_le?: string | null;
	repris_de?: string | null;
	poids_mouvements?: number;
}

export type StoredEnrollment = Omit<Enrollment, 'catechumene'> & {
	catechumene_id: number;
	/** Date d'inscription ou d'activation (`YYYY-MM-DD`). */
	date_inscription?: string;
};

export interface DemoDb {
	sites: Site[];
	levels: Level[];
	years: Year[];
	yearSettings: Record<number, LevelSettings[]>;
	yearSettingsMeta: Record<number, YearSettingsMeta>;
	classes: Classe[];
	catechumenes: Catechumene[];
	enrollments: StoredEnrollment[];
	sessions: Session[];
	attendances: Record<number, Attendance[]>;
	evaluations: Evaluation[];
	grades: Record<number, Grade[]>;
	users: User[];
	passwords: Record<string, string>;
	notifications: Record<number, AppNotification[]>;
	deliberations: Record<number, DeliberationRecord>;
	validations: ValidationRecord[];
	auditLogs: AuditLog[];
	assignmentHistory: AssignmentHistoryEntry[];
	siteResponsables: Record<number, number>;
	tokens: Record<string, number>;
	pushSubscriptions: Record<number, { endpoint: string }>;
	/** evaluation_id → user ids ayant cliqué « J'ai pris connaissance ». */
	evaluationReads: Record<number, number[]>;
	mouvements: Mouvement[];
	mouvementMembres: MouvementMembre[];
	repetitions: Repetition[];
	repetitionPresences: Record<number, RepetitionPresence[]>;
	evenements: Evenement[];
	evenementPresences: Record<number, EvenementPresence[]>;
	parentLinks: ParentLink[];
	notificationPrefs: Record<number, NotificationPreferences>;
	emailOutbox: EmailOutboxItem[];
	/** client_id déjà appliqués par POST /sync (déduplication idempotente). */
	syncProcessedClientIds: string[];
	tarifs: Record<number, Tarifs>;
	paiements: Paiement[];
	derogations: DemandeDerogation[];
	fichesAcces: Record<
		number,
		{
			catechumene_identifiant: string;
			catechumene_mdp: string;
			parent_identifiant?: string;
			parent_mdp?: string;
		}
	>;
	nextIds: {
		user: number;
		catechumene: number;
		enrollment: number;
		class: number;
		session: number;
		evaluation: number;
		notification: number;
		audit: number;
		year: number;
		assignment: number;
		mouvement: number;
		repetition: number;
		evenement: number;
		email: number;
		paiement: number;
		derogation: number;
	};
}

let memory: DemoDb | null = null;
let loadPromise: Promise<DemoDb> | null = null;

const NOMS = [
	'Adjovi', 'Kossi', 'Sènami', 'Houénou', 'Dossou', 'Gbèhanzin', 'Akpovi', 'Agossou',
	'Hounsou', 'Tchibozo', 'Zinsou', 'Amoussou', 'Deguenon', 'Fassinou', 'Guedegbe',
	'Hounkpatin', 'Lokonon', 'Mensah', 'Ahoyo', 'Soglo', 'Tossou', 'Yorou', 'Boko',
	'Dossa', 'Gnonlonfoun', 'Houngbo', 'Kpatcha', 'Lawani', 'Olou', 'Sossa'
];

const PRENOMS_M = [
	'Koffi', 'Komlan', 'Kwami', 'Yao', 'Kokou', 'Mensah', 'Edem', 'Kodjo', 'Ayi', 'Sènou',
	'Bio', 'Pascal', 'Jean', 'Pierre', 'Marc', 'Joseph', 'Emmanuel', 'Samuel', 'Daniel', 'Isaac'
];

const PRENOMS_F = [
	'Afi', 'Akossiwa', 'Ami', 'Ayélé', 'Dossi', 'Efua', 'Esi', 'Kafui', 'Mawussi', 'Sèna',
	'Grace', 'Marie', 'Esther', 'Ruth', 'Sarah', 'Claire', 'Ange', 'Bénédicte', 'Chantal', 'Denise'
];

const LIEUX = ['Cotonou', 'Porto-Novo', 'Abomey', 'Parakou', 'Ouidah', 'Bohicon', 'Lokossa', 'Natitingou'];

function seededRandom(seed: number): () => number {
	let s = seed;
	return () => {
		s = (s * 16807) % 2147483647;
		return (s - 1) / 2147483646;
	};
}

function pick<T>(rand: () => number, arr: readonly T[]): T {
	return arr[Math.floor(rand() * arr.length)]!;
}

function pad(n: number, width = 2): string {
	return String(n).padStart(width, '0');
}

function dateStr(y: number, m: number, d: number): string {
	return `${y}-${pad(m)}-${pad(d)}`;
}

function defaultLevelSettings(levelIds: number[]): LevelSettings[] {
	return levelIds.map((level_id) => ({
		level_id,
		seuil_moyenne: 10,
		seuil_presence: 75,
		coef_seance: 1,
		coef_messe: 0.5
	}));
}

function buildSeed(): DemoDb {
	const rand = seededRandom(42);

	const sites: Site[] = [
		{ id: 1, nom: 'Paroisse Saint-Joseph', est_paroisse: true },
		{ id: 2, nom: 'Station Sainte-Anne', est_paroisse: false },
		{ id: 3, nom: 'Station Saint-Pierre', est_paroisse: false },
		{ id: 4, nom: 'Station Notre-Dame', est_paroisse: false }
	];

	const levels: Level[] = [
		{ id: 1, numero: 1, libelle: 'Niveau 1' },
		{ id: 2, numero: 2, libelle: 'Niveau 2' },
		{ id: 3, numero: 3, libelle: 'Niveau 3' },
		{ id: 4, numero: 4, libelle: 'Niveau 4' },
		{ id: 5, numero: 5, libelle: 'Niveau 5' }
	];

	const years: Year[] = [
		{ id: 1, libelle: '2025-2026', date_debut: '2025-09-15', date_fin: '2026-06-30', statut: 'cloturee' },
		{ id: 2, libelle: '2026-2027', date_debut: '2026-09-14', date_fin: '2027-06-30', statut: 'ouverte' }
	];

	const yearSettings: Record<number, LevelSettings[]> = {
		1: defaultLevelSettings([1, 2, 3, 4, 5]).map((ls) => ({
			...ls,
			evaluations_coefs: { 1: 2, 2: 1 }
		})),
		2: defaultLevelSettings([1, 2, 3, 4, 5]).map((ls) => ({
			...ls,
			evaluations_coefs: { 1: 2, 2: 1, 3: 2 }
		}))
	};

	const yearSettingsMeta: Record<number, YearSettingsMeta> = {
		1: { fige_le: '2025-09-10', repris_de: null, poids_mouvements: 10 },
		2: { fige_le: '2026-09-08', repris_de: '2025-2026', poids_mouvements: 10 }
	};

	const users: User[] = [
		{ id: 1, nom: 'Agbessi', prenoms: 'Abbé Paul', identifiant: 'cure', email: 'cure@paroisse.demo', role: 'cure', must_change_password: false },
		{ id: 2, nom: 'Hounsa', prenoms: 'Marie-Claire', identifiant: 'directeur', email: 'directeur@paroisse.demo', role: 'directeur', must_change_password: false },
		{ id: 3, nom: 'Togbé', prenoms: 'Fidèle', identifiant: 'catechiste1', email: 'catechiste1@paroisse.demo', role: 'catechiste', site_id: 1, class_id: null, must_change_password: false },
		{ id: 4, nom: 'Akplogan', prenoms: 'Bernadette', identifiant: 'catechiste2', email: 'catechiste2@paroisse.demo', role: 'catechiste', site_id: 2, class_id: null, must_change_password: false },
		{ id: 5, nom: 'Gnahoui', prenoms: 'Joseph', identifiant: 'responsable1', email: 'responsable1@paroisse.demo', role: 'responsable_local', site_id: 2, must_change_password: false },
		{ id: 6, nom: 'Adjovi', prenoms: 'Sènami', identifiant: 'kt001', role: 'catechumene', site_id: 1, class_id: null, must_change_password: false },
		{ id: 7, nom: 'Admin', prenoms: 'Système', identifiant: 'admin', email: 'admin@paroisse.demo', role: 'admin', must_change_password: false },
		{ id: 8, nom: 'Houngbo', prenoms: 'Claire', identifiant: 'catechiste3', role: 'catechiste', site_id: 1, must_change_password: false },
		{ id: 9, nom: 'Mensah', prenoms: 'Paul', identifiant: 'catechiste4', role: 'catechiste', site_id: 1, must_change_password: false },
		{ id: 10, nom: 'Sossa', prenoms: 'Afi', identifiant: 'catechiste5', role: 'catechiste', site_id: 3, must_change_password: false },
		{ id: 11, nom: 'Zinsou', prenoms: 'Marc', identifiant: 'catechiste6', role: 'catechiste', site_id: 4, must_change_password: false }
	];

	const extraCatechistes: [string, string][] = [
		['Ahouansou', 'Rosine'], ['Kiki', 'Barthélemy'], ['Dégbé', 'Florence'], ['Hounkpè', 'Gilles'],
		['Assogba', 'Pélagie'], ['Tchobo', 'Hyacinthe'], ['Glèlè', 'Victoire'], ['Adanlin', 'Cyrille'],
		['Bossou', 'Agathe'], ['Codjia', 'Romaric'], ['Fanou', 'Prudence'], ['Gbaguidi', 'Léonce'],
		['Hounyo', 'Clémence'], ['Kpadé', 'Firmin']
	];
	extraCatechistes.forEach(([nom, prenoms], i) => {
		users.push({
			id: 12 + i,
			nom,
			prenoms,
			identifiant: `catechiste${7 + i}`,
			role: 'catechiste',
			must_change_password: false
		});
	});

	const passwords: Record<string, string> = {
		cure: 'Demo1234',
		directeur: 'Demo1234',
		catechiste1: 'Demo1234',
		catechiste2: 'Demo1234',
		responsable1: 'Demo1234',
		kt001: 'Demo1234',
		admin: 'Demo1234',
		catechiste3: 'Demo1234',
		catechiste4: 'Demo1234',
		catechiste5: 'Demo1234',
		catechiste6: 'Demo1234'
	};
	for (let i = 7; i <= 20; i++) passwords[`catechiste${i}`] = 'Demo1234';

	const classDefs: [number, number, number, string, number | null][] = [
		[1, 1, 1, 'Niveau 1 — Paroisse (2025)', 8],
		[1, 2, 1, 'Niveau 2 — Paroisse (2025)', 9],
		[1, 3, 1, 'Niveau 3 — Paroisse (2025)', 3],
		[1, 1, 2, 'Niveau 1 — Sainte-Anne (2025)', 4]
	];

	// Une classe par niveau et par site, chacune avec son propre catéchiste.
	const siteShort: Record<number, string> = {
		1: 'Paroisse',
		2: 'Sainte-Anne',
		3: 'Saint-Pierre',
		4: 'Notre-Dame'
	};
	const fixedTeachers: Record<string, number> = {
		'1-1': 8,
		'1-2': 9,
		'1-3': 3,
		'2-1': 4,
		'2-3': 5,
		'3-1': 10,
		'4-1': 11
	};
	let nextExtra = 12;
	for (const site_id of [1, 2, 3, 4]) {
		for (const level_id of [1, 2, 3, 4, 5]) {
			const teacher = fixedTeachers[`${site_id}-${level_id}`] ?? nextExtra++;
			classDefs.push([2, level_id, site_id, `Niveau ${level_id} — ${siteShort[site_id]}`, teacher]);
		}
	}
	for (const u of users) {
		const cls = classDefs.find(([y, , , , t]) => y === 2 && t === u.id);
		if (cls && u.role === 'catechiste') u.site_id = cls[2];
	}

	const classes: Classe[] = classDefs.map(([year_id, level_id, site_id, nom, catechiste_id], i) => ({
		id: i + 1,
		year_id,
		level_id,
		site_id,
		nom,
		catechiste_id,
		effectif: 0
	}));

	for (const u of users) {
		const assigned = classes.find((c) => c.year_id === 2 && c.catechiste_id === u.id);
		if (assigned && (u.role === 'catechiste' || u.role === 'responsable_local')) {
			u.class_id = assigned.id;
		}
	}

	const currentClasses = classes.filter((c) => c.year_id === 2);
	const prevClasses = classes.filter((c) => c.year_id === 1);

	const catechumenes: Catechumene[] = [];
	let catId = 1;

	function makeCatechumene(index: number): Catechumene {
		const sexe: 'M' | 'F' = rand() > 0.5 ? 'M' : 'F';
		const prenoms = sexe === 'M' ? pick(rand, PRENOMS_M) : pick(rand, PRENOMS_F);
		const nom = pick(rand, NOMS);
		const birthYear = 2012 + Math.floor(rand() * 8);
		const birthMonth = 1 + Math.floor(rand() * 12);
		const birthDay = 1 + Math.floor(rand() * 28);
		const baptise = rand() > 0.25;
		const identifiant = `kt${pad(index, 3)}`;
		return {
			id: catId++,
			nom,
			prenoms,
			date_naissance: dateStr(birthYear, birthMonth, birthDay),
			lieu_naissance: pick(rand, LIEUX),
			sexe,
			contact_tuteur: `Contact démo ${identifiant}`,
			email: rand() > 0.5 ? `${identifiant}@demo.local` : undefined,
			est_baptise: baptise,
			date_bapteme: baptise ? dateStr(birthYear + 1, birthMonth, Math.min(28, birthDay + 3)) : null,
			paroisse_bapteme: baptise
				? pick(rand, ['Paroisse Saint-Joseph', 'Cathédrale Notre-Dame', 'Paroisse Saint-Michel'])
				: null,
			photo_url: null,
			identifiant
		};
	}

	for (let i = 1; i <= 100; i++) {
		catechumenes.push(makeCatechumene(i));
	}

	const firstCat = catechumenes[0]!;
	firstCat.identifiant = 'kt001';
	firstCat.nom = 'Adjovi';
	firstCat.prenoms = 'Sènami';

	const enrollments: StoredEnrollment[] = [];
	let enrId = 1;
	const perClass = Math.floor(catechumenes.length / currentClasses.length);
	const remainder = catechumenes.length - perClass * currentClasses.length;
	let idx = 0;

	for (let ci = 0; ci < currentClasses.length; ci++) {
		const cls = currentClasses[ci]!;
		const count = perClass + (ci < remainder ? 1 : 0);
		for (let i = 0; i < count; i++) {
			const c = catechumenes[idx++]!;
			enrollments.push({
				id: enrId++,
				catechumene_id: c.id,
				class_id: cls.id,
				year_id: 2,
				level_id: cls.level_id,
				site_id: cls.site_id,
				statut: 'active',
				seuil_moyenne: 10,
				seuil_presence: 75,
				poids_mouvements: 10,
				date_inscription: '2026-09-15'
			});
		}
	}

	for (let i = 0; i < 25; i++) {
		const c = catechumenes[i]!;
		const prevCls = prevClasses[i % prevClasses.length]!;
		enrollments.push({
			id: enrId++,
			catechumene_id: c.id,
			class_id: prevCls.id,
			year_id: 1,
			level_id: prevCls.level_id,
			site_id: prevCls.site_id,
			statut: 'archivee',
			seuil_moyenne: 10,
			seuil_presence: 75,
			poids_mouvements: 10,
			date_inscription: '2025-09-16'
		});
	}

	const ktUser = users.find((u) => u.identifiant === 'kt001')!;
	ktUser.nom = firstCat.nom;
	ktUser.prenoms = firstCat.prenoms;
	const firstEnr = enrollments.find((e) => e.catechumene_id === firstCat.id && e.year_id === 2);
	if (firstEnr) {
		ktUser.class_id = firstEnr.class_id;
		ktUser.site_id = firstEnr.site_id;
	}

	for (const cls of classes) {
		cls.effectif = enrollments.filter((e) => e.class_id === cls.id && e.statut !== 'archivee').length;
	}

	const sessionDates: { date: string; type: SessionType; intitule: string }[] = [];
	for (const month of [9, 10, 11, 12]) {
		for (const day of [7, 14, 21, 28]) {
			if (month === 12 && day > 21) continue;
			sessionDates.push({
				date: dateStr(2026, month, day),
				type: 'seance',
				intitule: `Séance du ${pad(day)}/${pad(month)}`
			});
			if (day === 14 || day === 28) {
				sessionDates.push({
					date: dateStr(2026, month, Math.min(day + 1, 28)),
					type: 'messe',
					intitule: 'Messe des familles'
				});
			}
		}
	}

	const sessions: Session[] = [];
	let sessionId = 1;
	const currentClassIds = currentClasses.map((c) => c.id);

	for (const class_id of currentClassIds) {
		for (const sd of sessionDates) {
			sessions.push({
				id: sessionId++,
				class_id,
				date: sd.date,
				type: sd.type,
				intitule: sd.intitule,
				presences_saisies: true
			});
		}
		sessions.push({
			id: sessionId++,
			class_id,
			date: '2026-12-14',
			type: 'seance',
			intitule: 'Séance à saisir',
			presences_saisies: false
		});
	}

	const attendances: Record<number, Attendance[]> = {};
	for (const session of sessions) {
		if (!session.presences_saisies) {
			attendances[session.id] = [];
			continue;
		}
		const classEnrs = enrollments.filter((e) => e.class_id === session.class_id && e.statut === 'active');
		attendances[session.id] = classEnrs.map((e) => {
			const r = rand();
			let statut: PresenceStatus;
			if (e.id % 11 === 0 && r > 0.35) statut = 'absent';
			else if (r < 0.78) statut = 'present';
			else if (r < 0.9) statut = 'absent';
			else statut = 'absent_justifie';
			return {
				enrollment_id: e.id,
				statut,
				motif: statut === 'absent_justifie' ? 'Maladie' : null
			};
		});
	}

	const evaluations: Evaluation[] = [
		{ id: 1, year_id: 2, intitule: 'Évaluation de Noël', date: '2026-12-05', level_ids: [1, 2, 3, 4, 5], coefficient: 2 },
		{ id: 2, year_id: 2, intitule: 'Contrôle de Carême', date: '2026-11-15', level_ids: [1, 2, 3, 4, 5], coefficient: 1 },
		{ id: 3, year_id: 2, intitule: 'Évaluation de Pâques', date: '2027-03-20', level_ids: [1, 2, 3, 4, 5], coefficient: 2 },
		{ id: 4, year_id: 1, intitule: 'Évaluation de Noël 2025', date: '2025-12-06', level_ids: [1, 2, 3, 4, 5], coefficient: 2 },
		{ id: 5, year_id: 1, intitule: 'Contrôle de Carême 2026', date: '2026-03-14', level_ids: [1, 2, 3, 4, 5], coefficient: 1 },
		{ id: 6, year_id: 1, intitule: 'Évaluation de Pâques 2026', date: '2026-04-18', level_ids: [1, 2, 3, 4, 5], coefficient: 2 }
	];

	const grades: Record<number, Grade[]> = {};
	const activeEnrs = enrollments.filter((e) => e.year_id === 2 && e.statut === 'active');

	for (const ev of evaluations) {
		if (ev.id === 3) {
			grades[ev.id] = [];
			ev.notes_saisies = 0;
			ev.notes_total = activeEnrs.filter((e) => ev.level_ids.includes(e.level_id)).length;
			continue;
		}
		grades[ev.id] = activeEnrs.map((e) => {
			const absent = rand() < 0.05;
			const note = absent ? null : Math.round((5 + rand() * 15) * 2) / 2;
			return { enrollment_id: e.id, note, absent };
		});
		ev.notes_saisies = grades[ev.id]!.filter((x) => x.absent || x.note !== null).length;
		ev.notes_total = activeEnrs.filter((e) => ev.level_ids.includes(e.level_id)).length;
	}

	const archivedEnrs = enrollments.filter((e) => e.year_id === 1);
	for (const ev of evaluations.filter((e) => e.year_id === 1)) {
		grades[ev.id] = archivedEnrs.map((e) => {
			const absent = rand() < 0.04;
			const note = absent ? null : Math.round((8 + rand() * 11) * 2) / 2;
			return { enrollment_id: e.id, note, absent };
		});
		ev.notes_saisies = grades[ev.id]!.filter((x) => x.absent || x.note !== null).length;
		ev.notes_total = archivedEnrs.length;
	}

	const deliberations: Record<number, DeliberationRecord> = {};
	for (const e of activeEnrs) {
		const base: DeliberationRecord = { decision_comite: null, decision_cure: null };
		if (e.id % 17 === 0) {
			base.decision_comite = 'admis';
			base.motif_comite = 'Effort remarquable malgré une moyenne limite';
			base.date_reunion = '2026-12-10';
		} else if (e.id % 19 === 0) {
			base.decision_comite = 'refuse';
			base.motif_comite = 'Absences répétées non justifiées';
			base.date_reunion = '2026-12-10';
		}
		if (e.id % 23 === 0) {
			base.decision_cure = 'admis';
			base.motif_cure = 'Situation familiale exceptionnelle';
		} else if (e.id % 29 === 0) {
			base.decision_cure = 'refuse';
			base.motif_cure = 'Non-respect du règlement après avertissement';
		}
		if (base.decision_comite || base.decision_cure) {
			deliberations[e.id] = base;
		}
	}

	for (const e of enrollments.filter((x) => x.year_id === 1)) {
		deliberations[e.id] = { decision_comite: null, decision_cure: null };
	}

	const validations: ValidationRecord[] = [
		{
			scope: 'classe',
			id: currentClassIds[0]!,
			year_id: 2,
			validated_at: '2026-12-01T10:00:00Z',
			user_id: 1
		}
	];

	const notifications: Record<number, AppNotification[]> = {};
	let notifId = 1;
	for (const u of users.filter((x) => x.role === 'catechiste' || x.role === 'responsable_local')) {
		notifications[u.id] = [
			{
				id: notifId++,
				titre: 'Nouvelle évaluation',
				message:
					'L\'évaluation « Évaluation de Pâques » est planifiée le 20/03/2027. Merci de préparer vos catéchumènes.',
				type: 'evaluation',
				date: '2026-12-01',
				lu: false,
				evaluation_id: 3
			},
			{
				id: notifId++,
				titre: 'Rappel saisie',
				message: 'Pensez à saisir les présences de la dernière séance.',
				type: 'systeme',
				date: '2026-12-12',
				lu: true
			}
		];
	}
	notifications[1] = [
		{
			id: notifId++,
			titre: 'Clôture à préparer',
			message: 'L\'année 2026-2027 avance : vérifiez les saisies manquantes.',
			type: 'systeme',
			date: '2026-12-15',
			lu: false
		}
	];

	const auditLogs: AuditLog[] = [
		{ id: 1, user_id: 1, user_identifiant: 'cure', action: 'year.launch', details: 'Lancement année 2026-2027', created_at: '2026-09-08T09:00:00Z' },
		{ id: 2, user_id: 2, user_identifiant: 'directeur', action: 'evaluation.create', details: 'Création Évaluation de Pâques', created_at: '2026-12-01T14:30:00Z' },
		{ id: 3, user_id: 3, user_identifiant: 'catechiste1', action: 'attendance.update', details: 'Saisie présences séance', created_at: '2026-12-07T18:00:00Z' },
		{ id: 4, user_id: 7, user_identifiant: 'admin', action: 'user.reset_password', details: 'Réinitialisation mot de passe catechiste2', created_at: '2026-11-20T11:00:00Z' }
	];

	const n3Paroisse = classes.find((c) => c.year_id === 2 && c.level_id === 3 && c.site_id === 1)!;
	const n1Anne = classes.find((c) => c.year_id === 2 && c.level_id === 1 && c.site_id === 2)!;

	const assignmentHistory: AssignmentHistoryEntry[] = [
		{ id: 1, user_id: 3, class_id: n3Paroisse.id, assigned_at: '2026-09-01T10:00:00Z', assigned_by: 1 },
		{ id: 2, user_id: 4, class_id: n1Anne.id, assigned_at: '2026-09-01T10:05:00Z', assigned_by: 1 }
	];

	const db: DemoDb = {
		sites,
		levels,
		years,
		yearSettings,
		yearSettingsMeta,
		classes,
		catechumenes,
		enrollments,
		sessions,
		attendances,
		evaluations,
		grades,
		users,
		passwords,
		notifications,
		deliberations,
		validations,
		auditLogs,
		assignmentHistory,
		siteResponsables: { 2: 5 },
		tokens: {},
		pushSubscriptions: {},
		evaluationReads: {},
		mouvements: [],
		mouvementMembres: [],
		repetitions: [],
		repetitionPresences: {},
		evenements: [],
		evenementPresences: {},
		parentLinks: [],
		notificationPrefs: {},
		emailOutbox: [],
		syncProcessedClientIds: [],
		tarifs: {},
		paiements: [],
		derogations: [],
		fichesAcces: {},
		nextIds: {
			user: 30,
			catechumene: catId,
			enrollment: enrId,
			class: classes.length + 1,
			session: sessionId,
			evaluation: 7,
			notification: notifId,
			audit: 5,
			year: 3,
			assignment: 3,
			mouvement: 1,
			repetition: 1,
			evenement: 1,
			email: 1,
			paiement: 1,
			derogation: 1
		}
	};
	seedPhase2(db, rand);
	seedPhase3(db, rand);
	ensureEnrollmentDates(db);
	return db;
}

/** Date d'inscription connue, sinon paiement, sinon début d'année. */
export function enrollmentInscriptionDate(db: DemoDb, e: StoredEnrollment): string {
	if (e.date_inscription) return e.date_inscription.slice(0, 10);
	const paid = db.paiements
		.filter((p) => p.enrollment_id === e.id)
		.sort((a, b) => a.date_paiement.localeCompare(b.date_paiement) || a.id - b.id)[0];
	if (paid?.date_paiement) return paid.date_paiement.slice(0, 10);
	return db.years.find((y) => y.id === e.year_id)?.date_debut ?? '1970-01-01';
}

export function ensureEnrollmentDates(db: DemoDb): void {
	for (const e of db.enrollments) {
		if (!e.date_inscription) e.date_inscription = enrollmentInscriptionDate(db, e);
	}
}

export function getStoredEnrollments(db: DemoDb): StoredEnrollment[] {
	return db.enrollments;
}

export function hydrateEnrollment(db: DemoDb, e: StoredEnrollment): Enrollment {
	const catechumene = db.catechumenes.find((c) => c.id === e.catechumene_id);
	if (!catechumene) {
		throw new Error(`Catéchumène ${e.catechumene_id} introuvable`);
	}
	return {
		id: e.id,
		catechumene,
		class_id: e.class_id,
		year_id: e.year_id,
		level_id: e.level_id,
		site_id: e.site_id,
		statut: e.statut,
		seuil_moyenne: e.seuil_moyenne,
		seuil_presence: e.seuil_presence,
		poids_mouvements: e.poids_mouvements ?? 10,
		paiement_id: e.paiement_id
	};
}

export async function loadDb(): Promise<DemoDb> {
	if (memory) return memory;
	if (loadPromise) return loadPromise;

	loadPromise = (async () => {
		try {
			const stored = await get<DemoDb>(DB_KEY);
			if (stored?.sites?.length && stored.catechumenes?.length && stored.mouvements) {
				if (!stored.evaluationReads) stored.evaluationReads = {};
				if (!stored.emailOutbox) stored.emailOutbox = [];
				if (!stored.notificationPrefs) stored.notificationPrefs = {};
				if (!stored.syncProcessedClientIds) stored.syncProcessedClientIds = [];
				if (!stored.tarifs) stored.tarifs = {};
				if (!stored.paiements) stored.paiements = [];
				if (!stored.derogations) stored.derogations = [];
				if (!stored.fichesAcces) stored.fichesAcces = {};
				if (!stored.nextIds.paiement) stored.nextIds.paiement = 1;
				if (!stored.nextIds.derogation) stored.nextIds.derogation = 1;
				ensureEnrollmentDates(stored);
				memory = stored;
				return stored;
			}
		} catch {
			/* IndexedDB indisponible */
		}
		memory = buildSeed();
		await saveDb();
		return memory;
	})();

	try {
		return await loadPromise;
	} finally {
		loadPromise = null;
	}
}

export async function saveDb(): Promise<void> {
	if (!memory) return;
	try {
		await set(DB_KEY, memory);
	} catch {
		/* ignore */
	}
}

export async function resetDb(): Promise<DemoDb> {
	memory = buildSeed();
	try {
		await del(DB_KEY);
		await set(DB_KEY, memory);
	} catch {
		/* ignore */
	}
	return memory;
}

export function getDb(): DemoDb {
	if (!memory) {
		throw new Error("DemoDb non chargée — appeler loadDb() d'abord");
	}
	return memory;
}

export function setDb(db: DemoDb): void {
	memory = db;
}
