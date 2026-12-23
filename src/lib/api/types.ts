/** Types du contrat API /api/v1 */

export type Role =
	| 'catechumene'
	| 'catechiste'
	| 'responsable_local'
	| 'cure'
	| 'directeur'
	| 'admin'
	| 'parent'
	| 'responsable_mouvement'
	| 'secretaire';

export type Decision = 'admis' | 'refuse';
export type PresenceStatus = 'present' | 'absent' | 'absent_justifie';
export type YearStatus = 'preparee' | 'ouverte' | 'en_deliberation' | 'cloturee';
export type SessionType = 'seance' | 'messe';

export interface User {
	id: number;
	nom: string;
	prenoms: string;
	identifiant: string;
	email?: string;
	role: Role;
	site_id?: number | null;
	class_id?: number | null;
	must_change_password?: boolean;
	avatar_url?: string | null;
	actif?: boolean;
	/** Identifiants des mouvements dont l'utilisateur est responsable. */
	mouvements_geres?: number[];
	telephone?: string;
}

export interface Site {
	id: number;
	nom: string;
	est_paroisse: boolean;
}

export interface Level {
	id: number;
	numero: 1 | 2 | 3 | 4 | 5;
	libelle: string;
}

export interface Year {
	id: number;
	libelle: string;
	date_debut: string;
	date_fin: string;
	statut: YearStatus;
}

export interface LevelSettings {
	level_id: number;
	seuil_moyenne: number;
	seuil_presence: number;
	coef_seance: number;
	coef_messe: number;
	evaluations_coefs?: Record<number, number>;
}

export interface Classe {
	id: number;
	year_id: number;
	level_id: number;
	site_id: number;
	nom: string;
	catechiste_id?: number | null;
	effectif: number;
}

export interface Catechumene {
	id: number;
	nom: string;
	prenoms: string;
	date_naissance: string;
	lieu_naissance: string;
	sexe: 'M' | 'F';
	contact_tuteur: string;
	email?: string;
	est_baptise: boolean;
	date_bapteme?: string | null;
	paroisse_bapteme?: string | null;
	photo_url?: string | null;
	identifiant: string;
}

export interface Enrollment {
	id: number;
	catechumene: Catechumene;
	class_id: number;
	year_id: number;
	level_id: number;
	site_id: number;
	statut: 'previsionnelle' | 'active' | 'archivee' | 'en_attente_paiement';
	seuil_moyenne: number;
	seuil_presence: number;
	/** Copié depuis les paramètres de l'année au lancement (0–100). */
	poids_mouvements: number;
	paiement_id?: number;
}

export interface Session {
	id: number;
	class_id: number;
	date: string;
	type: SessionType;
	intitule?: string;
	presences_saisies: boolean;
}

export interface Attendance {
	enrollment_id: number;
	statut: PresenceStatus;
	motif?: string | null;
}

export interface Evaluation {
	id: number;
	year_id: number;
	intitule: string;
	date: string;
	level_ids: number[];
	coefficient: number;
	notes_saisies?: number;
	notes_total?: number;
	/** Nombre de catéchistes ayant lu la notification (vue directeur). */
	lus_catechistes?: number;
	total_catechistes?: number;
}

export interface Grade {
	enrollment_id: number;
	note: number | null;
	absent: boolean;
}

export interface ResultRow {
	enrollment_id: number;
	catechumene: Pick<Catechumene, 'id' | 'nom' | 'prenoms' | 'photo_url'>;
	level_id: number;
	site_id: number;
	class_id: number;
	moyenne: number | null;
	taux_presence: number;
	decision_auto: Decision;
	decision_comite: Decision | null;
	decision_cure: Decision | null;
	decision_finale: Decision;
	motif_comite?: string | null;
	motif_cure?: string | null;
	date_reunion?: string | null;
	valide: boolean;
	taux_presence_catechese: number;
	taux_mouvements: number | null;
	poids_mouvements: number;
	/** null = non concerné par une retraite de l'année */
	retraite_ok: boolean | null;
	motif_auto?: string | null;
}

export type NotifType =
	| 'evaluation'
	| 'systeme'
	| 'evenement'
	| 'absence'
	| 'decision'
	| 'bulletin'
	| 'repetition';

export interface AppNotification {
	id: number;
	titre: string;
	message: string;
	type: NotifType;
	date: string;
	lu: boolean;
	evaluation_id?: number;
	evenement_id?: number;
	/** Enfant concerné, pour les notifications parent. */
	catechumene_id?: number;
}

export interface NotificationPreferences {
	evenement: boolean;
	absence: boolean;
	evaluation: boolean;
	decision: boolean;
	bulletin: boolean;
	repetition: boolean;
}

export interface EmailOutboxItem {
	id: number;
	to: string;
	subject: string;
	body: string;
	created_at: string;
}

export interface ClosureIssue {
	code:
		| 'notes_manquantes'
		| 'presences_manquantes'
		| 'decision_manquante'
		| 'classe_non_validee'
		| 'evenement_presence_manquante';
	message: string;
	class_id?: number;
	evaluation_id?: number;
	session_id?: number;
	evenement_id?: number;
	link: string;
	/**
	 * `false` = avertissement non bloquant (ex. notes manquantes).
	 * Absent ou `true` = anomalie bloquante pour la clôture.
	 */
	bloquant?: boolean;
}

/** Une anomalie bloque la clôture sauf si `bloquant` vaut explicitement `false`. */
export function isBlockingClosureIssue(issue: ClosureIssue): boolean {
	return issue.bloquant !== false;
}

export interface CureDashboard {
	kpis: {
		inscrits: number;
		presence_moyenne: number;
		taux_admission: number;
	};
	repartition_stations: {
		site_id: number;
		nom: string;
		effectif: number;
		presence: number;
	}[];
	classes_sans_saisie: {
		class_id: number;
		nom: string;
		catechiste?: string;
	}[];
	avancement_cloture: {
		pct: number;
		statut: YearStatus;
	};
	alertes: {
		type: string;
		message: string;
		link?: string;
	}[];
	reinscriptions_en_attente: number;
	derogations_a_traiter: number;
}

export interface SiteDashboard {
	presence_par_classe: {
		class_id: number;
		nom: string;
		presence: number;
		effectif?: number;
	}[];
	saisies_manquantes: {
		catechiste: string;
		class_id: number;
		level_id?: number;
		manquants: number;
	}[];
	resultats_provisoires: {
		admis: number;
		refuses: number;
	};
	/** Nombre de réinscriptions en attente, sans noms ni montants. */
	reinscriptions_en_attente: number;
}

export interface CatechisteDashboard {
	classe: Classe | null;
	prochaine_evaluation: Evaluation | null;
	seances_a_saisir: Session[];
	alertes_absenteisme: {
		enrollment_id: number;
		nom: string;
		taux: number;
	}[];
	notifications_count: number;
}

export interface DirecteurDashboard {
	notes_par_evaluation: {
		evaluation_id: number;
		intitule: string;
		notes_saisies?: number;
		notes_total?: number;
		pct: number;
	}[];
	calendrier_a_venir: Evaluation[];
	deliberation_par_niveau: {
		level_id: number;
		libelle: string;
		pct: number;
	}[];
}

export interface CatechumeneDashboard {
	niveau: string;
	classe: string;
	catechiste_nom: string;
	presence_pct: number;
	moyenne: number | null;
	prochaine_evaluation: Evaluation | null;
	decision_finale?: Decision | null;
}

export interface PaginatedResponse<T> {
	data: T[];
	meta: {
		page: number;
		per_page: number;
		total: number;
	};
}

export interface ApiError {
	message: string;
	errors?: Record<string, string[]>;
}

export interface AttendanceSyncPayload {
	session_id: number;
	items: Attendance[];
	/** Motif obligatoire pour corriger une séance de plus de 7 jours. */
	motif?: string;
}

export interface GradeSyncPayload {
	evaluation_id: number;
	class_id: number;
	items: Grade[];
}

export interface RepetitionPresenceSyncPayload {
	repetition_id: number;
	items: RepetitionPresence[];
	motif?: string;
}

export interface EvenementPresenceSyncPayload {
	evenement_id: number;
	class_id: number;
	items: EvenementPresence[];
	motif?: string;
}

export interface SyncItem {
	client_id: string;
	type: 'attendance' | 'grade' | 'repetition_presence' | 'evenement_presence';
	payload:
		| AttendanceSyncPayload
		| GradeSyncPayload
		| RepetitionPresenceSyncPayload
		| EvenementPresenceSyncPayload
		| Record<string, unknown>;
	created_at: string;
}

export interface SyncResult {
	results: {
		client_id: string;
		ok: boolean;
		error?: string;
		status?: number;
		code?: string;
		details?: Record<string, string[]>;
	}[];
}

export interface LoginResponse {
	token: string;
	user: User;
}

export interface CreateCatechumeneResponse {
	catechumene: Catechumene;
	enrollment: Enrollment;
	mot_de_passe_temporaire: string;
}

export interface ClosureRecap {
	promus: number;
	maintenus: number;
	archives: number;
	attestations: number;
}

export interface AuditLog {
	id: number;
	user_id: number;
	user_identifiant?: string;
	action: string;
	details?: string;
	created_at: string;
}

export interface YearSettings {
	year_id: number;
	levels: LevelSettings[];
	/** 0–100, défaut 10, figé au lancement. */
	poids_mouvements: number;
	fige_le?: string | null;
	repris_de?: string | null;
	tarifs?: Tarifs;
}

export interface AttendanceGrid {
	enrollments: { id: number; nom: string; prenoms: string }[];
	sessions: Session[];
	/** Clé `${enrollment_id}:${session_id}` */
	cells: Record<string, PresenceStatus | null>;
}

export interface AttendanceWithSession extends Attendance {
	session_id: number;
	date: string;
	type: SessionType;
	intitule?: string;
}

export interface GradeWithEvaluation extends Grade {
	evaluation_id: number;
	intitule: string;
	coefficient: number;
	date: string;
}

export interface CreateCatechumeneInput {
	nom: string;
	prenoms: string;
	date_naissance: string;
	lieu_naissance: string;
	sexe: 'M' | 'F';
	contact_tuteur: string;
	email?: string;
	est_baptise: boolean;
	date_bapteme?: string | null;
	paroisse_bapteme?: string | null;
	photo_url?: string | null;
	class_id: number;
}

export interface CreateYearInput {
	libelle: string;
	date_debut: string;
	date_fin: string;
}

export interface CreateClassInput {
	year_id: number;
	level_id: number;
	site_id: number;
	nom: string;
	catechiste_id?: number | null;
}

export interface CreateSessionInput {
	class_id: number;
	date: string;
	type: SessionType;
	intitule?: string;
}

export interface CreateEvaluationInput {
	year_id: number;
	intitule: string;
	date: string;
	level_ids: number[];
	coefficient: number;
}

export interface CreateUserInput {
	nom: string;
	prenoms: string;
	identifiant: string;
	email?: string;
	role: Role;
	site_id?: number | null;
	class_id?: number | null;
}

export interface CreateUserResponse {
	user: User;
	mot_de_passe_temporaire: string;
}

export interface UpdateProfileInput {
	nom: string;
	prenoms: string;
}

export interface ValidationRecord {
	scope: 'classe' | 'station' | 'paroisse';
	id: number;
	year_id: number;
	validated_at: string;
	user_id: number;
}

export interface CancelValidationInput extends ValidationInput {
	motif: string;
}

export interface UpdateCatechumeneContactInput {
	contact_tuteur?: string;
	email?: string;
}

export interface ClassLockInfo {
	locked: boolean;
	reason?: string | null;
}

export interface ValidationInput {
	scope: 'classe' | 'station' | 'paroisse';
	id: number;
	year_id: number;
}

export interface PushSubscriptionPayload {
	endpoint: string;
	keys?: {
		p256dh?: string;
		auth?: string;
	};
}

export interface Mouvement {
	id: number;
	site_id: number;
	nom: string;
	description?: string;
	responsable_id: number;
	actif: boolean;
	effectif: number;
}

export interface MouvementMembre {
	mouvement_id: number;
	enrollment_id: number;
	date_adhesion: string;
}

export interface Repetition {
	id: number;
	mouvement_id: number;
	date: string;
	heure?: string;
	lieu?: string;
	intitule?: string;
	presences_saisies: boolean;
}

export interface RepetitionPresence {
	repetition_id: number;
	enrollment_id: number;
	statut: PresenceStatus;
	motif?: string | null;
}

/** Pas de catalogue de types : « retraite » est le seul cas spécial, le reste est libre. */
export interface EvenementPortee {
	paroisse: boolean;
	site_ids: number[];
	level_ids: number[];
}

export interface Evenement {
	id: number;
	year_id: number;
	est_retraite: boolean;
	titre: string;
	description?: string;
	debut: string;
	fin?: string;
	lieu?: string;
	portee: EvenementPortee;
	suivi_presence: boolean;
	/** obligatoire = est_retraite */
	obligatoire: boolean;
	cree_par: number;
	annule: boolean;
	motif_annulation?: string | null;
	nb_concernes?: number;
	nb_presents?: number;
}

export interface EvenementPresence {
	evenement_id: number;
	enrollment_id: number;
	statut: PresenceStatus;
	motif?: string | null;
}

export type ParentLien = 'pere' | 'mere' | 'tuteur' | 'autre';

export interface ParentLink {
	parent_id: number;
	catechumene_id: number;
	lien: ParentLien;
}

export interface ParentAccount extends User {
	enfants: { catechumene_id: number; nom: string; prenoms: string; lien: ParentLien }[];
}

export interface ParentDashboardEnfant {
	catechumene: Catechumene;
	enrollment: Enrollment;
	taux_presence: number;
	moyenne: number | null;
	prochains: (Evaluation | Evenement | Repetition)[];
	alertes: string[];
	classe_nom?: string;
	catechiste_nom?: string;
}

export interface ParentDashboard {
	enfants: ParentDashboardEnfant[];
}

export interface CreateMouvementInput {
	site_id: number;
	nom: string;
	description?: string;
	responsable_id?: number;
	nouveau_responsable?: {
		nom: string;
		prenoms: string;
		identifiant?: string;
		email?: string;
	};
}

export interface CreateMouvementResponse {
	mouvement: Mouvement;
	responsable: User;
	mot_de_passe_temporaire?: string;
}

export interface CreateRepetitionInput {
	date: string;
	heure?: string;
	lieu?: string;
	intitule?: string;
}

export interface CreateEvenementInput {
	est_retraite: boolean;
	titre: string;
	description?: string;
	debut: string;
	fin?: string;
	lieu?: string;
	portee: EvenementPortee;
	suivi_presence: boolean;
}

export interface CreateParentInput {
	nom: string;
	prenoms: string;
	email: string;
	telephone?: string;
	catechumene_ids: number[];
	lien: ParentLien;
}

export interface CreateParentResponse {
	parent: User;
	mot_de_passe_temporaire: string;
}

export interface ParentEnfantPresences {
	seances: AttendanceWithSession[];
	mouvements: {
		mouvement: Mouvement;
		taux: number | null;
		items: {
			repetition: Repetition;
			statut: PresenceStatus | null;
			motif?: string | null;
		}[];
	}[];
	evenements: {
		evenement: Evenement;
		statut: PresenceStatus | null;
		motif?: string | null;
	}[];
}

export interface CatechumeneActivites {
	mouvements: { mouvement: Mouvement; taux: number | null }[];
	evenements: {
		evenement: Evenement;
		statut: PresenceStatus | null;
		motif?: string | null;
	}[];
	taux_presence_catechese: number;
	taux_mouvements: number | null;
	poids_mouvements: number;
	taux_presence: number;
	retraite_ok: boolean | null;
}

export interface ParentCalendarItem {
	id: string;
	kind: 'evaluation' | 'evenement' | 'repetition';
	date: string;
	titre: string;
	catechumene_id: number;
	catechumene_nom: string;
	couleur: string;
}

export type PaiementStatut = 'valide' | 'en_attente' | 'echoue' | 'annule';
export type PaiementType = 'inscription' | 'reinscription' | 'derogation';
export type PaiementMode = 'especes' | 'mobile_money' | 'autre' | 'derogation';
export type PaiementSource = 'secretariat' | 'en_ligne';

export interface Paiement {
	id: number;
	type: PaiementType;
	statut: PaiementStatut;
	source: PaiementSource;
	year_id: number;
	site_id: number;
	catechumene_id: number;
	enrollment_id: number;
	paye_inscription: boolean;
	paye_carte: boolean;
	montant_inscription: number;
	montant_carte: number;
	montant_total: number;
	mode: PaiementMode;
	date_paiement: string;
	numero_recu: string;
	code_inscription: string;
	motif?: string | null;
	enregistre_par: number;
	reference_externe?: string | null;
	catechumene_nom?: string;
	catechumene_prenoms?: string;
	catechumene_identifiant?: string;
	site_nom?: string;
	classe_nom?: string;
	/** Faux si une présence ou une note existe déjà : le secrétaire ne peut plus annuler. */
	annulation_secretaire_possible?: boolean;
}

/** Vue catéchiste / responsable local : jamais de montants. */
export interface PaiementPublic {
	id: number;
	statut: PaiementStatut;
	type: PaiementType;
	date_paiement: string;
	numero_recu: string;
	code_inscription: string;
	paye: boolean;
}

export interface Tarifs {
	year_id: number;
	frais_inscription: number;
	frais_carte: number;
	repris_de_year_id?: number | null;
	repris_de_libelle?: string | null;
}

export interface DemandeDerogation {
	id: number;
	enrollment_id: number;
	catechumene_nom: string;
	site_id: number;
	type: 'inscription' | 'reinscription';
	demandee_par: number;
	date_demande: string;
	statut: 'en_attente' | 'accordee' | 'refusee';
	motif_decision?: string | null;
	decidee_par?: number | null;
	date_decision?: string | null;
	site_nom?: string;
	catechumene_prenoms?: string;
}

export interface InscriptionInput {
	catechumene: {
		nom: string;
		prenoms: string;
		date_naissance: string;
		lieu_naissance: string;
		sexe: 'M' | 'F';
		est_baptise: boolean;
		date_bapteme?: string;
		paroisse_bapteme?: string;
		photo?: string;
	};
	parent: {
		parent_id?: number;
		nom?: string;
		prenoms?: string;
		email?: string;
		telephone?: string;
		lien?: 'pere' | 'mere' | 'tuteur' | 'autre';
	};
	site_id: number;
	level_id: number;
	paiement: {
		paye_inscription: boolean;
		paye_carte: boolean;
		mode: PaiementMode;
		date_paiement: string;
	};
	force?: boolean;
}

export interface InscriptionResult {
	catechumene: Catechumene;
	enrollment: Enrollment;
	paiement: Paiement;
	mot_de_passe_temporaire: string;
	parent?: { user: User; mot_de_passe_temporaire?: string };
	demande_derogation?: DemandeDerogation;
}

export interface ReinscriptionInput {
	enrollment_id: number;
	paye_inscription: boolean;
	paye_carte: boolean;
	mode: PaiementMode;
	date_paiement: string;
}

export interface CodeVerification {
	paye: boolean;
	nom: string;
	classe: string;
	date: string;
}

export interface UpdateCatechumeneIdentiteInput {
	nom?: string;
	prenoms?: string;
	date_naissance?: string;
	lieu_naissance?: string;
	sexe?: 'M' | 'F';
	est_baptise?: boolean;
	date_bapteme?: string | null;
	paroisse_bapteme?: string | null;
	photo_url?: string | null;
}

export interface SecretaireDashboard {
	encaisse_jour: number;
	encaisse_semaine: number;
	encaisse_annee: number;
	nb_inscriptions: number;
	reinscriptions_en_attente: number;
	file_reinscriptions: Enrollment[];
	dernieres_inscriptions: Paiement[];
}

export interface PaiementsDashboard {
	encaisse_total: number;
	par_site: { site_id: number; nom: string; total: number; nombre: number }[];
	par_type: { type: PaiementType; total: number; nombre: number }[];
	nb_derogations: number;
	reinscriptions_en_attente: number;
}

export interface DirecteurPaiementsTotaux {
	encaisse_total: number;
	nombre_paiements: number;
	nb_derogations: number;
	reinscriptions_en_attente: number;
}

export interface LaunchYearResult {
	year: Year;
	reinscriptions_payees: number;
	reinscriptions_en_attente: number;
}

export interface StatutPaiementFamille {
	paye: boolean;
	statut_inscription: Enrollment['statut'];
	date_paiement?: string | null;
	paiement_id?: number | null;
	numero_recu?: string | null;
	code_inscription?: string | null;
}

export interface MouvementMembreDetail extends MouvementMembre {
	catechumene: Pick<Catechumene, 'id' | 'nom' | 'prenoms' | 'identifiant' | 'photo_url'>;
	taux_presence: number | null;
	level_id: number;
	class_id: number;
}

export interface Api {
	login(identifiant: string, password: string): Promise<LoginResponse>;
	logout(): Promise<void>;
	me(): Promise<User>;
	changePassword(currentPassword: string, newPassword: string): Promise<void>;
	updateProfile(data: UpdateProfileInput): Promise<User>;

	getSites(): Promise<Site[]>;
	getLevels(): Promise<Level[]>;
	getYears(): Promise<Year[]>;
	getYear(id: number): Promise<Year>;
	createYear(data: CreateYearInput): Promise<Year>;

	getYearSettings(yearId: number): Promise<YearSettings>;
	updateYearSettings(
		yearId: number,
		levels: LevelSettings[],
		poids_mouvements?: number
	): Promise<YearSettings>;
	launchYear(yearId: number): Promise<LaunchYearResult>;
	openDeliberation(yearId: number): Promise<Year>;
	closureCheck(yearId: number): Promise<ClosureIssue[]>;
	closeYear(yearId: number): Promise<ClosureRecap>;

	getClasses(params?: {
		year_id?: number;
		site_id?: number;
		level_id?: number;
	}): Promise<Classe[]>;
	createClass(data: CreateClassInput): Promise<Classe>;
	updateClass(id: number, data: Partial<CreateClassInput>): Promise<Classe>;

	getUsers(params?: { role?: Role; site_id?: number }): Promise<User[]>;
	createUser(data: CreateUserInput): Promise<CreateUserResponse>;
	updateUser(id: number, data: Partial<CreateUserInput & { actif?: boolean }>): Promise<User>;
	resetPassword(userId: number): Promise<{ mot_de_passe_temporaire: string }>;
	assignCatechiste(userId: number, classId: number): Promise<Classe>;
	setSiteResponsable(siteId: number, userId: number): Promise<void>;

	createCatechumene(data: {
		catechumene: Omit<Catechumene, 'id' | 'identifiant'>;
		class_id: number;
		force?: boolean;
	}): Promise<CreateCatechumeneResponse>;
	checkDuplicate(nom: string, date_naissance: string): Promise<boolean>;
	getEnrollments(params?: {
		year_id?: number;
		class_id?: number;
		site_id?: number;
		level_id?: number;
		statut?: Enrollment['statut'];
		q?: string;
		page?: number;
		per_page?: number;
	}): Promise<PaginatedResponse<Enrollment>>;
	getCatechumene(id: number): Promise<Catechumene>;
	updateCatechumeneContact(id: number, data: UpdateCatechumeneContactInput): Promise<Catechumene>;
	getCatechumeneHistory(id: number): Promise<ResultRow[]>;
	transferEnrollment(id: number, classId: number, motif: string): Promise<Enrollment>;

	getSessions(params?: {
		class_id?: number;
		type?: SessionType;
		from?: string;
		to?: string;
	}): Promise<Session[]>;
	createSession(data: CreateSessionInput): Promise<Session>;

	getSessionAttendances(sessionId: number): Promise<Attendance[]>;
	putSessionAttendances(
		sessionId: number,
		items: Attendance[],
		motif?: string
	): Promise<Attendance[]>;
	getAttendances(enrollmentId: number): Promise<AttendanceWithSession[]>;
	getAttendanceGrid(classId: number): Promise<AttendanceGrid>;

	getEvaluations(params?: { year_id?: number; level_id?: number }): Promise<Evaluation[]>;
	acknowledgeEvaluation(evaluationId: number): Promise<void>;
	createEvaluation(data: CreateEvaluationInput): Promise<Evaluation>;
	updateEvaluation(id: number, data: Partial<CreateEvaluationInput>): Promise<Evaluation>;
	deleteEvaluation(id: number): Promise<void>;

	getEvaluationGrades(evaluationId: number, classId?: number): Promise<Grade[]>;
	putEvaluationGrades(
		evaluationId: number,
		classId: number,
		items: Grade[]
	): Promise<Grade[]>;
	getGrades(enrollmentId: number): Promise<GradeWithEvaluation[]>;

	getNotifications(params?: { catechumene_id?: number }): Promise<AppNotification[]>;
	markNotificationRead(id: number): Promise<void>;
	getNotificationPreferences(): Promise<NotificationPreferences>;
	updateNotificationPreferences(
		prefs: Partial<NotificationPreferences>
	): Promise<NotificationPreferences>;
	subscribePush(subscription: PushSubscriptionPayload): Promise<void>;

	getResults(params?: {
		year_id?: number;
		level_id?: number;
		site_id?: number;
		class_id?: number;
	}): Promise<ResultRow[]>;

	putDeliberation(
		enrollmentId: number,
		data: { decision: Decision; motif?: string; date_reunion: string }
	): Promise<ResultRow>;
	putCureDecision(
		enrollmentId: number,
		data: { decision: Decision; motif?: string }
	): Promise<ResultRow>;
	validateScope(data: ValidationInput): Promise<void>;
	getValidations(yearId: number): Promise<ValidationRecord[]>;
	cancelValidation(data: CancelValidationInput): Promise<void>;
	getClassLock(classId: number): Promise<ClassLockInfo>;
	confirmAutoDecisions(enrollmentIds: number[], date_reunion: string): Promise<void>;
	putCureDecisionsBatch(
		enrollmentIds: number[],
		data: { decision: Decision; motif?: string }
	): Promise<void>;
	putDeliberationsBatch(
		enrollmentIds: number[],
		data: { decision: Decision; motif?: string; date_reunion: string }
	): Promise<void>;
	publishDecisions(yearId: number): Promise<void>;

	getCureDashboard(): Promise<CureDashboard>;
	getSiteDashboard(siteId: number): Promise<SiteDashboard>;
	getCatechisteDashboard(): Promise<CatechisteDashboard>;
	getDirecteurDashboard(): Promise<DirecteurDashboard>;
	getCatechumeneDashboard(): Promise<CatechumeneDashboard>;

	downloadBulletin(enrollmentId: number): Promise<Blob>;
	downloadAttestation(catechumeneId: number): Promise<Blob>;
	downloadResultsExport(params?: {
		year_id?: number;
		level_id?: number;
		site_id?: number;
		class_id?: number;
	}): Promise<Blob>;

	sync(items: SyncItem[]): Promise<SyncResult>;

	getAuditLogs(params?: {
		user_id?: number;
		action?: string;
		from?: string;
		to?: string;
		page?: number;
		per_page?: number;
	}): Promise<PaginatedResponse<AuditLog>>;

	sendReminder(classId: number, sessionId?: number): Promise<void>;

	getMouvements(params?: { site_id?: number }): Promise<Mouvement[]>;
	getMouvement(id: number): Promise<Mouvement>;
	createMouvement(data: CreateMouvementInput): Promise<CreateMouvementResponse>;
	updateMouvement(
		id: number,
		data: Partial<Pick<Mouvement, 'nom' | 'description' | 'responsable_id' | 'actif'>>
	): Promise<Mouvement>;
	deleteMouvement(id: number): Promise<void>;
	getMouvementMembres(id: number): Promise<MouvementMembreDetail[]>;
	addMouvementMembres(id: number, enrollment_ids: number[]): Promise<MouvementMembreDetail[]>;
	removeMouvementMembre(id: number, enrollment_id: number): Promise<void>;
	getRepetitions(mouvementId: number): Promise<Repetition[]>;
	createRepetition(mouvementId: number, data: CreateRepetitionInput): Promise<Repetition>;
	getRepetitionPresences(repetitionId: number): Promise<RepetitionPresence[]>;
	putRepetitionPresences(
		repetitionId: number,
		items: RepetitionPresence[],
		motif?: string
	): Promise<RepetitionPresence[]>;
	getMesMouvements(): Promise<Mouvement[]>;

	getEvenements(params?: {
		year_id?: number;
		site_id?: number;
		level_id?: number;
	}): Promise<Evenement[]>;
	getEvenement(id: number): Promise<Evenement>;
	createEvenement(data: CreateEvenementInput): Promise<Evenement>;
	updateEvenement(id: number, data: Partial<CreateEvenementInput>): Promise<Evenement>;
	annulerEvenement(id: number, motif: string): Promise<Evenement>;
	previewEvenementPortee(
		yearId: number,
		portee: EvenementPortee
	): Promise<{ count: number }>;
	getEvenementPresences(id: number, classId?: number): Promise<EvenementPresence[]>;
	putEvenementPresences(
		id: number,
		classId: number,
		items: EvenementPresence[],
		motif?: string
	): Promise<EvenementPresence[]>;
	exportEvenementPresences(id: number): Promise<Blob>;
	getEvenementConcernes(id: number): Promise<Enrollment[]>;

	getParents(params?: { site_id?: number; q?: string }): Promise<ParentAccount[]>;
	searchParents(q: string): Promise<User[]>;
	createParent(data: CreateParentInput): Promise<CreateParentResponse>;
	linkParentEnfant(
		parentId: number,
		data: { catechumene_id: number; lien: ParentLien }
	): Promise<ParentLink>;
	getParentEnfants(): Promise<ParentDashboardEnfant[]>;
	getParentDashboard(): Promise<ParentDashboard>;
	getParentEnfantPresences(catechumeneId: number): Promise<ParentEnfantPresences>;
	getParentEnfantNotes(catechumeneId: number): Promise<GradeWithEvaluation[]>;
	getParentEnfantResultats(catechumeneId: number): Promise<ResultRow[]>;
	getParentCalendrier(): Promise<ParentCalendarItem[]>;
	getCatechumeneActivites(catechumeneId: number): Promise<CatechumeneActivites>;

	getEmailOutbox(): Promise<EmailOutboxItem[]>;

	getTarifs(yearId: number): Promise<Tarifs>;
	updateTarifs(yearId: number, data: { frais_inscription: number; frais_carte: number }): Promise<Tarifs>;
	createInscription(data: InscriptionInput): Promise<InscriptionResult>;
	createReinscription(data: ReinscriptionInput): Promise<InscriptionResult>;
	searchCatechumenes(q: string): Promise<Catechumene[]>;
	updateCatechumeneIdentite(id: number, data: UpdateCatechumeneIdentiteInput): Promise<Catechumene>;
	getPaiements(params?: {
		year_id?: number;
		site_id?: number;
		statut?: PaiementStatut;
		type?: PaiementType;
		q?: string;
		page?: number;
		per_page?: number;
		from?: string;
		to?: string;
	}): Promise<PaginatedResponse<Paiement>>;
	annulerPaiement(id: number, motif: string): Promise<Paiement>;
	corrigerPaiementCure(id: number, motif: string): Promise<Paiement>;
	downloadRecu(paiementId: number): Promise<Blob>;
	downloadFicheAcces(paiementId: number): Promise<Blob>;
	verifyInscriptionCode(code: string): Promise<CodeVerification>;
	getDerogations(params?: { statut?: DemandeDerogation['statut'] }): Promise<DemandeDerogation[]>;
	accorderDerogation(id: number, motif: string): Promise<DemandeDerogation>;
	refuserDerogation(id: number, motif: string): Promise<DemandeDerogation>;
	getPaiementsDashboard(): Promise<PaiementsDashboard>;
	getDirecteurPaiementsTotaux(): Promise<DirecteurPaiementsTotaux>;
	exportPaiementsCsv(params?: { year_id?: number; site_id?: number }): Promise<Blob>;
	exportDerogationsCsv(): Promise<Blob>;
	getSecretaireDashboard(): Promise<SecretaireDashboard>;
	getStatutPaiement(catechumeneId?: number): Promise<StatutPaiementFamille>;
	downloadCarte(catechumeneId: number): Promise<Blob>;

	resetDemoData(): Promise<void>;
}
