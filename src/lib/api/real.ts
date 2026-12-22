import { apiRequest, apiRequestBlob } from './client';
import type {
	Api,
	AppNotification,
	Attendance,
	AttendanceGrid,
	AttendanceWithSession,
	AuditLog,
	CatechisteDashboard,
	Catechumene,
	CatechumeneDashboard,
	Classe,
	ClosureIssue,
	ClosureRecap,
	CreateCatechumeneResponse,
	CreateClassInput,
	CreateEvaluationInput,
	CreateSessionInput,
	CancelValidationInput,
	ClassLockInfo,
	CreateUserInput,
	CreateUserResponse,
	CreateYearInput,
	CureDashboard,
	Decision,
	DirecteurDashboard,
	Enrollment,
	Evaluation,
	Grade,
	GradeWithEvaluation,
	Level,
	LevelSettings,
	LoginResponse,
	PaginatedResponse,
	PushSubscriptionPayload,
	ResultRow,
	Session,
	Site,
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
	Mouvement,
	MouvementMembreDetail,
	CreateMouvementInput,
	CreateMouvementResponse,
	Repetition,
	CreateRepetitionInput,
	RepetitionPresence,
	Evenement,
	CreateEvenementInput,
	EvenementPortee,
	EvenementPresence,
	ParentAccount,
	CreateParentInput,
	CreateParentResponse,
	ParentLink,
	ParentLien,
	ParentDashboard,
	ParentDashboardEnfant,
	ParentEnfantPresences,
	ParentCalendarItem,
	CatechumeneActivites,
	EmailOutboxItem,
	LaunchYearResult,
	Tarifs,
	InscriptionInput,
	InscriptionResult,
	ReinscriptionInput,
	Paiement,
	CodeVerification,
	DemandeDerogation,
	PaiementsDashboard,
	DirecteurPaiementsTotaux,
	SecretaireDashboard,
	StatutPaiementFamille,
	UpdateCatechumeneIdentiteInput
} from './types';

export const realApi: Api = {
	login: (identifiant, password) =>
		apiRequest<LoginResponse>('/auth/login', {
			method: 'POST',
			body: { identifiant, password }
		}),

	logout: () => apiRequest<void>('/auth/logout', { method: 'POST', allowEmpty: true }),

	me: () => apiRequest<User>('/auth/me'),

	changePassword: (currentPassword, newPassword) =>
		apiRequest<void>('/auth/change-password', {
			method: 'POST',
			body: { current_password: currentPassword, new_password: newPassword },
			allowEmpty: true
		}),

	updateProfile: (data: UpdateProfileInput) =>
		apiRequest<User>('/auth/profile', { method: 'PUT', body: data }),

	getSites: () => apiRequest<Site[]>('/sites'),

	getLevels: () => apiRequest<Level[]>('/levels'),

	getYears: () => apiRequest<Year[]>('/years'),

	getYear: (id) => apiRequest<Year>(`/years/${id}`),

	createYear: (data: CreateYearInput) =>
		apiRequest<Year>('/years', { method: 'POST', body: data }),

	getYearSettings: (yearId) => apiRequest<YearSettings>(`/years/${yearId}/settings`),

	updateYearSettings: (yearId, levels: LevelSettings[], poids_mouvements?: number) =>
		apiRequest<YearSettings>(`/years/${yearId}/settings`, {
			method: 'PUT',
			body: { levels, poids_mouvements }
		}),

	launchYear: (yearId) =>
		apiRequest<LaunchYearResult>(`/years/${yearId}/launch`, { method: 'POST' }),

	openDeliberation: (yearId) =>
		apiRequest<Year>(`/years/${yearId}/open-deliberation`, { method: 'POST' }),

	closureCheck: (yearId) =>
		apiRequest<ClosureIssue[]>(`/years/${yearId}/closure-check`),

	closeYear: (yearId) =>
		apiRequest<ClosureRecap>(`/years/${yearId}/close`, { method: 'POST' }),

	getClasses: (params) =>
		apiRequest<Classe[]>('/classes', {
			query: {
				year_id: params?.year_id,
				site_id: params?.site_id,
				level_id: params?.level_id
			}
		}),

	createClass: (data: CreateClassInput) =>
		apiRequest<Classe>('/classes', { method: 'POST', body: data }),

	updateClass: (id, data) =>
		apiRequest<Classe>(`/classes/${id}`, { method: 'PUT', body: data }),

	getUsers: (params) =>
		apiRequest<User[]>('/users', {
			query: {
				role: params?.role,
				site_id: params?.site_id
			}
		}),

	createUser: (data: CreateUserInput) =>
		apiRequest<CreateUserResponse>('/users', { method: 'POST', body: data }),

	updateUser: (id, data) =>
		apiRequest<User>(`/users/${id}`, { method: 'PUT', body: data }),

	resetPassword: (userId) =>
		apiRequest<{ mot_de_passe_temporaire: string }>(`/users/${userId}/reset-password`, {
			method: 'POST'
		}),

	assignCatechiste: (userId, classId) =>
		apiRequest<Classe>('/assignments', {
			method: 'POST',
			body: { user_id: userId, class_id: classId }
		}),

	setSiteResponsable: (siteId, userId) =>
		apiRequest<void>(`/sites/${siteId}/responsable`, {
			method: 'PUT',
			body: { user_id: userId },
			allowEmpty: true
		}),

	createCatechumene: (data) =>
		apiRequest<CreateCatechumeneResponse>('/catechumens', {
			method: 'POST',
			body: data
		}),

	checkDuplicate: (nom, date_naissance) =>
		apiRequest<boolean>('/catechumens/check-duplicate', {
			query: { nom, date_naissance }
		}),

	getEnrollments: (params) =>
		apiRequest<PaginatedResponse<Enrollment>>('/enrollments', {
			query: {
				year_id: params?.year_id,
				class_id: params?.class_id,
				site_id: params?.site_id,
				level_id: params?.level_id,
				statut: params?.statut,
				q: params?.q,
				page: params?.page,
				per_page: params?.per_page
			}
		}),

	getCatechumene: (id) => apiRequest<Catechumene>(`/catechumens/${id}`),

	updateCatechumeneContact: (id, data: UpdateCatechumeneContactInput) =>
		apiRequest<Catechumene>(`/catechumens/${id}/contact`, { method: 'PUT', body: data }),

	getCatechumeneHistory: (id) =>
		apiRequest<ResultRow[]>(`/catechumens/${id}/history`),

	transferEnrollment: (id, classId, motif) =>
		apiRequest<Enrollment>(`/enrollments/${id}/transfer`, {
			method: 'POST',
			body: { class_id: classId, motif }
		}),

	getSessions: (params) =>
		apiRequest<Session[]>('/sessions', {
			query: {
				class_id: params?.class_id,
				type: params?.type,
				from: params?.from,
				to: params?.to
			}
		}),

	createSession: (data: CreateSessionInput) =>
		apiRequest<Session>('/sessions', { method: 'POST', body: data }),

	getSessionAttendances: (sessionId) =>
		apiRequest<Attendance[]>(`/sessions/${sessionId}/attendances`),

	putSessionAttendances: (sessionId, items, motif) =>
		apiRequest<Attendance[]>(`/sessions/${sessionId}/attendances`, {
			method: 'PUT',
			body: { items, motif }
		}),

	getAttendances: (enrollmentId) =>
		apiRequest<AttendanceWithSession[]>('/attendances', {
			query: { enrollment_id: enrollmentId }
		}),

	getAttendanceGrid: (classId) =>
		apiRequest<AttendanceGrid>('/attendance-grid', {
			query: { class_id: classId }
		}),

	getEvaluations: (params) =>
		apiRequest<Evaluation[]>('/evaluations', {
			query: {
				year_id: params?.year_id,
				level_id: params?.level_id
			}
		}),

	acknowledgeEvaluation: (evaluationId) =>
		apiRequest<void>(`/evaluations/${evaluationId}/acknowledge`, { method: 'POST', allowEmpty: true }),

	createEvaluation: (data: CreateEvaluationInput) =>
		apiRequest<Evaluation>('/evaluations', { method: 'POST', body: data }),

	updateEvaluation: (id, data) =>
		apiRequest<Evaluation>(`/evaluations/${id}`, { method: 'PUT', body: data }),

	deleteEvaluation: (id) =>
		apiRequest<void>(`/evaluations/${id}`, { method: 'DELETE', allowEmpty: true }),

	getEvaluationGrades: (evaluationId, classId) =>
		apiRequest<Grade[]>(`/evaluations/${evaluationId}/grades`, {
			query: { class_id: classId }
		}),

	putEvaluationGrades: (evaluationId, classId, items) =>
		apiRequest<Grade[]>(`/evaluations/${evaluationId}/grades`, {
			method: 'PUT',
			body: { class_id: classId, items }
		}),

	getGrades: (enrollmentId) =>
		apiRequest<GradeWithEvaluation[]>('/grades', {
			query: { enrollment_id: enrollmentId }
		}),

	getNotifications: (params) =>
		apiRequest<AppNotification[]>('/notifications', {
			query: { catechumene_id: params?.catechumene_id }
		}),

	markNotificationRead: (id) =>
		apiRequest<void>(`/notifications/${id}/read`, { method: 'POST', allowEmpty: true }),

	getNotificationPreferences: () =>
		apiRequest<NotificationPreferences>('/notifications/preferences'),

	updateNotificationPreferences: (prefs) =>
		apiRequest<NotificationPreferences>('/notifications/preferences', {
			method: 'PUT',
			body: prefs
		}),

	subscribePush: (subscription: PushSubscriptionPayload) =>
		apiRequest<void>('/push/subscribe', { method: 'POST', body: subscription, allowEmpty: true }),

	getResults: (params) =>
		apiRequest<ResultRow[]>('/results', {
			query: {
				year_id: params?.year_id,
				level_id: params?.level_id,
				site_id: params?.site_id,
				class_id: params?.class_id
			}
		}),

	putDeliberation: (
		enrollmentId,
		data: { decision: Decision; motif?: string; date_reunion: string }
	) =>
		apiRequest<ResultRow>(`/deliberations/${enrollmentId}`, {
			method: 'PUT',
			body: data
		}),

	putCureDecision: (enrollmentId, data: { decision: Decision; motif?: string }) =>
		apiRequest<ResultRow>(`/enrollments/${enrollmentId}/cure-decision`, {
			method: 'PUT',
			body: data
		}),

	validateScope: (data: ValidationInput) =>
		apiRequest<void>('/validations', { method: 'POST', body: data, allowEmpty: true }),

	getValidations: (yearId) =>
		apiRequest<ValidationRecord[]>('/validations', { query: { year_id: yearId } }),

	cancelValidation: (data: CancelValidationInput) =>
		apiRequest<void>('/validations/cancel', { method: 'POST', body: data, allowEmpty: true }),

	getClassLock: (classId) =>
		apiRequest<ClassLockInfo>(`/classes/${classId}/lock`),

	putCureDecisionsBatch: (enrollmentIds, data) =>
		apiRequest<void>('/enrollments/cure-decisions', {
			method: 'PUT',
			body: { enrollment_ids: enrollmentIds, ...data },
			allowEmpty: true
		}),

	putDeliberationsBatch: (enrollmentIds, data) =>
		apiRequest<void>('/deliberations/batch', {
			method: 'PUT',
			body: { enrollment_ids: enrollmentIds, ...data },
			allowEmpty: true
		}),

	confirmAutoDecisions: (enrollmentIds, date_reunion) =>
		apiRequest<void>('/deliberations/confirm-auto', {
			method: 'POST',
			body: { enrollment_ids: enrollmentIds, date_reunion },
			allowEmpty: true
		}),

	publishDecisions: (yearId) =>
		apiRequest<void>(`/years/${yearId}/publish-decisions`, { method: 'POST', allowEmpty: true }),

	getCureDashboard: () => apiRequest<CureDashboard>('/dashboards/cure'),

	getSiteDashboard: (siteId) =>
		apiRequest<SiteDashboard>(`/dashboards/site/${siteId}`),

	getCatechisteDashboard: () =>
		apiRequest<CatechisteDashboard>('/dashboards/catechiste'),

	getDirecteurDashboard: () =>
		apiRequest<DirecteurDashboard>('/dashboards/directeur'),

	getCatechumeneDashboard: () =>
		apiRequest<CatechumeneDashboard>('/dashboards/catechumene'),

	downloadBulletin: (enrollmentId) =>
		apiRequestBlob(`/reports/bulletin/${enrollmentId}`),

	downloadAttestation: (catechumeneId) =>
		apiRequestBlob(`/reports/attestation/${catechumeneId}`),

	downloadResultsExport: (params) =>
		apiRequestBlob('/exports/results.xlsx', {
			query: {
				year_id: params?.year_id,
				level_id: params?.level_id,
				site_id: params?.site_id,
				class_id: params?.class_id
			}
		}),

	sync: (items: SyncItem[]) =>
		apiRequest<SyncResult>('/sync', { method: 'POST', body: { items } }),

	getAuditLogs: (params) =>
		apiRequest<PaginatedResponse<AuditLog>>('/audit-logs', {
			query: {
				user_id: params?.user_id,
				action: params?.action,
				from: params?.from,
				to: params?.to,
				page: params?.page,
				per_page: params?.per_page
			}
		}),

	sendReminder: (classId, sessionId?) =>
		apiRequest<void>('/reminders', {
			method: 'POST',
			body: { class_id: classId, session_id: sessionId },
			allowEmpty: true
		}),

	getMouvements: (params) =>
		apiRequest<Mouvement[]>('/mouvements', { query: { site_id: params?.site_id } }),

	getMouvement: (id) => apiRequest<Mouvement>(`/mouvements/${id}`),

	createMouvement: (data: CreateMouvementInput) =>
		apiRequest<CreateMouvementResponse>('/mouvements', { method: 'POST', body: data }),

	updateMouvement: (id, data) =>
		apiRequest<Mouvement>(`/mouvements/${id}`, { method: 'PUT', body: data }),

	deleteMouvement: (id) => apiRequest<void>(`/mouvements/${id}`, { method: 'DELETE', allowEmpty: true }),

	getMouvementMembres: (id) =>
		apiRequest<MouvementMembreDetail[]>(`/mouvements/${id}/membres`),

	addMouvementMembres: (id, enrollment_ids) =>
		apiRequest<MouvementMembreDetail[]>(`/mouvements/${id}/membres`, {
			method: 'POST',
			body: { enrollment_ids }
		}),

	removeMouvementMembre: (id, enrollment_id) =>
		apiRequest<void>(`/mouvements/${id}/membres/${enrollment_id}`, { method: 'DELETE', allowEmpty: true }),

	getRepetitions: (mouvementId) =>
		apiRequest<Repetition[]>(`/mouvements/${mouvementId}/repetitions`),

	createRepetition: (mouvementId, data: CreateRepetitionInput) =>
		apiRequest<Repetition>(`/mouvements/${mouvementId}/repetitions`, {
			method: 'POST',
			body: data
		}),

	getRepetitionPresences: (repetitionId) =>
		apiRequest<RepetitionPresence[]>(`/repetitions/${repetitionId}/presences`),

	putRepetitionPresences: (repetitionId, items, motif) =>
		apiRequest<RepetitionPresence[]>(`/repetitions/${repetitionId}/presences`, {
			method: 'PUT',
			body: { items, motif }
		}),

	getMesMouvements: () => apiRequest<Mouvement[]>('/mes-mouvements'),

	getEvenements: (params) =>
		apiRequest<Evenement[]>('/evenements', {
			query: {
				year_id: params?.year_id,
				site_id: params?.site_id,
				level_id: params?.level_id
			}
		}),

	getEvenement: (id) => apiRequest<Evenement>(`/evenements/${id}`),

	createEvenement: (data: CreateEvenementInput) =>
		apiRequest<Evenement>('/evenements', { method: 'POST', body: data }),

	updateEvenement: (id, data) =>
		apiRequest<Evenement>(`/evenements/${id}`, { method: 'PUT', body: data }),

	annulerEvenement: (id, motif) =>
		apiRequest<Evenement>(`/evenements/${id}/annuler`, {
			method: 'POST',
			body: { motif }
		}),

	previewEvenementPortee: (yearId, portee: EvenementPortee) =>
		apiRequest<{ count: number }>('/evenements/preview', {
			method: 'POST',
			body: { year_id: yearId, portee }
		}),

	getEvenementPresences: (id, classId) =>
		apiRequest<EvenementPresence[]>(`/evenements/${id}/presences`, {
			query: { class_id: classId }
		}),

	putEvenementPresences: (id, classId, items, motif) =>
		apiRequest<EvenementPresence[]>(`/evenements/${id}/presences`, {
			method: 'PUT',
			body: { class_id: classId, items, motif }
		}),

	exportEvenementPresences: (id) => apiRequestBlob(`/evenements/${id}/presences.csv`),

	getEvenementConcernes: (id) => apiRequest<Enrollment[]>(`/evenements/${id}/concernes`),

	getParents: (params) =>
		apiRequest<ParentAccount[]>('/parents', {
			query: { site_id: params?.site_id, q: params?.q }
		}),

	searchParents: (q) => apiRequest<User[]>('/parents/search', { query: { q } }),

	createParent: (data: CreateParentInput) =>
		apiRequest<CreateParentResponse>('/parents', { method: 'POST', body: data }),

	linkParentEnfant: (parentId, data: { catechumene_id: number; lien: ParentLien }) =>
		apiRequest<ParentLink>(`/parents/${parentId}/enfants`, { method: 'POST', body: data }),

	getParentEnfants: () => apiRequest<ParentDashboardEnfant[]>('/parent/enfants'),

	getParentDashboard: () => apiRequest<ParentDashboard>('/parent/dashboard'),

	getParentEnfantPresences: (catechumeneId) =>
		apiRequest<ParentEnfantPresences>(`/parent/enfants/${catechumeneId}/presences`),

	getParentEnfantNotes: (catechumeneId) =>
		apiRequest(`/parent/enfants/${catechumeneId}/notes`),

	getParentEnfantResultats: (catechumeneId) =>
		apiRequest(`/parent/enfants/${catechumeneId}/resultats`),

	getParentCalendrier: () => apiRequest<ParentCalendarItem[]>('/parent/calendrier'),

	getCatechumeneActivites: (catechumeneId) =>
		apiRequest<CatechumeneActivites>(`/catechumens/${catechumeneId}/activites`),

	getEmailOutbox: () => apiRequest<EmailOutboxItem[]>('/debug/emails'),

	getTarifs: (yearId) => apiRequest<Tarifs>(`/years/${yearId}/tarifs`),

	updateTarifs: (yearId, data) =>
		apiRequest<Tarifs>(`/years/${yearId}/tarifs`, { method: 'PUT', body: data }),

	createInscription: (data: InscriptionInput) =>
		apiRequest<InscriptionResult>('/inscriptions', { method: 'POST', body: data }),

	createReinscription: (data: ReinscriptionInput) =>
		apiRequest<InscriptionResult>('/reinscriptions', { method: 'POST', body: data }),

	searchCatechumenes: (q) => apiRequest<Catechumene[]>('/catechumens', { query: { q } }),

	updateCatechumeneIdentite: (id, data: UpdateCatechumeneIdentiteInput) =>
		apiRequest<Catechumene>(`/catechumens/${id}`, { method: 'PUT', body: data }),

	getPaiements: (params) =>
		apiRequest<PaginatedResponse<Paiement>>('/paiements', {
			query: {
				year_id: params?.year_id,
				site_id: params?.site_id,
				statut: params?.statut,
				type: params?.type,
				q: params?.q,
				page: params?.page,
				per_page: params?.per_page,
				from: params?.from,
				to: params?.to
			}
		}),

	annulerPaiement: (id, motif) =>
		apiRequest<Paiement>(`/paiements/${id}/annuler`, { method: 'POST', body: { motif } }),

	corrigerPaiementCure: (id, motif) =>
		apiRequest<Paiement>(`/paiements/${id}/corriger`, { method: 'POST', body: { motif } }),

	downloadRecu: (paiementId) => apiRequestBlob(`/paiements/${paiementId}/recu`),

	downloadFicheAcces: (paiementId) => apiRequestBlob(`/paiements/${paiementId}/fiche-acces`),

	verifyInscriptionCode: (code) =>
		apiRequest<CodeVerification>(`/inscriptions/by-code/${encodeURIComponent(code)}`),

	getDerogations: (params) =>
		apiRequest<DemandeDerogation[]>('/derogations', { query: { statut: params?.statut } }),

	accorderDerogation: (id, motif) =>
		apiRequest<DemandeDerogation>(`/derogations/${id}/accorder`, {
			method: 'POST',
			body: { motif }
		}),

	refuserDerogation: (id, motif) =>
		apiRequest<DemandeDerogation>(`/derogations/${id}/refuser`, {
			method: 'POST',
			body: { motif }
		}),

	getPaiementsDashboard: () => apiRequest<PaiementsDashboard>('/dashboards/paiements'),

	getDirecteurPaiementsTotaux: () =>
		apiRequest<DirecteurPaiementsTotaux>('/dashboards/paiements/totaux'),

	exportPaiementsCsv: (params) =>
		apiRequestBlob('/exports/paiements.csv', {
			query: { year_id: params?.year_id, site_id: params?.site_id }
		}),

	exportDerogationsCsv: () => apiRequestBlob('/exports/derogations.csv'),

	getSecretaireDashboard: () => apiRequest<SecretaireDashboard>('/dashboards/secretaire'),

	getStatutPaiement: (catechumeneId) =>
		apiRequest<StatutPaiementFamille>('/paiements/statut', {
			query: { catechumene_id: catechumeneId }
		}),

	downloadCarte: (catechumeneId) => apiRequestBlob(`/catechumens/${catechumeneId}/carte`),

	resetDemoData: async () => {
		throw new Error("resetDemoData n'est disponible qu'en mode mock");
	}
};
