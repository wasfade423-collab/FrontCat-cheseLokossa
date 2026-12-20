/** Types du contrat API /api/v1 */

export type Role =
	| 'catechumene'
	| 'catechiste'
	| 'responsable_local'
	| 'cure'
	| 'directeur'
	| 'admin';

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
	statut: 'previsionnelle' | 'active' | 'archivee';
	seuil_moyenne: number;
	seuil_presence: number;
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
}

export interface AppNotification {
	id: number;
	titre: string;
	message: string;
	type: 'evaluation' | 'systeme';
	date: string;
	lu: boolean;
	evaluation_id?: number;
}

export interface ClosureIssue {
	code: 'notes_manquantes' | 'presences_manquantes' | 'decision_manquante' | 'classe_non_validee';
	message: string;
	class_id?: number;
	evaluation_id?: number;
	session_id?: number;
	link: string;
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
}

export interface GradeSyncPayload {
	evaluation_id: number;
	class_id: number;
	items: Grade[];
}

export interface SyncItem {
	client_id: string;
	type: 'attendance' | 'grade';
	payload: AttendanceSyncPayload | GradeSyncPayload | Record<string, unknown>;
	created_at: string;
}

export interface SyncResult {
	results: {
		client_id: string;
		ok: boolean;
		error?: string;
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
	fige_le?: string | null;
	repris_de?: string | null;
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
	updateYearSettings(yearId: number, levels: LevelSettings[]): Promise<YearSettings>;
	launchYear(yearId: number): Promise<Year>;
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

	getNotifications(): Promise<AppNotification[]>;
	markNotificationRead(id: number): Promise<void>;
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

	resetDemoData(): Promise<void>;
}
