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
	YearSettings
} from './types';

export const realApi: Api = {
	login: (identifiant, password) =>
		apiRequest<LoginResponse>('/auth/login', {
			method: 'POST',
			body: { identifiant, password }
		}),

	logout: () => apiRequest<void>('/auth/logout', { method: 'POST' }),

	me: () => apiRequest<User>('/auth/me'),

	changePassword: (currentPassword, newPassword) =>
		apiRequest<void>('/auth/change-password', {
			method: 'POST',
			body: { current_password: currentPassword, new_password: newPassword }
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

	updateYearSettings: (yearId, levels: LevelSettings[]) =>
		apiRequest<YearSettings>(`/years/${yearId}/settings`, {
			method: 'PUT',
			body: { levels }
		}),

	launchYear: (yearId) =>
		apiRequest<Year>(`/years/${yearId}/launch`, { method: 'POST' }),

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
			body: { user_id: userId }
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
		apiRequest<void>(`/evaluations/${evaluationId}/acknowledge`, { method: 'POST' }),

	createEvaluation: (data: CreateEvaluationInput) =>
		apiRequest<Evaluation>('/evaluations', { method: 'POST', body: data }),

	updateEvaluation: (id, data) =>
		apiRequest<Evaluation>(`/evaluations/${id}`, { method: 'PUT', body: data }),

	deleteEvaluation: (id) =>
		apiRequest<void>(`/evaluations/${id}`, { method: 'DELETE' }),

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

	getNotifications: () => apiRequest<AppNotification[]>('/notifications'),

	markNotificationRead: (id) =>
		apiRequest<void>(`/notifications/${id}/read`, { method: 'POST' }),

	subscribePush: (subscription: PushSubscriptionPayload) =>
		apiRequest<void>('/push/subscribe', { method: 'POST', body: subscription }),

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
		apiRequest<void>('/validations', { method: 'POST', body: data }),

	getValidations: (yearId) =>
		apiRequest<ValidationRecord[]>('/validations', { query: { year_id: yearId } }),

	cancelValidation: (data: CancelValidationInput) =>
		apiRequest<void>('/validations/cancel', { method: 'POST', body: data }),

	getClassLock: (classId) =>
		apiRequest<ClassLockInfo>(`/classes/${classId}/lock`),

	putCureDecisionsBatch: (enrollmentIds, data) =>
		apiRequest<void>('/enrollments/cure-decisions', {
			method: 'PUT',
			body: { enrollment_ids: enrollmentIds, ...data }
		}),

	putDeliberationsBatch: (enrollmentIds, data) =>
		apiRequest<void>('/deliberations/batch', {
			method: 'PUT',
			body: { enrollment_ids: enrollmentIds, ...data }
		}),

	confirmAutoDecisions: (enrollmentIds, date_reunion) =>
		apiRequest<void>('/deliberations/confirm-auto', {
			method: 'POST',
			body: { enrollment_ids: enrollmentIds, date_reunion }
		}),

	publishDecisions: (yearId) =>
		apiRequest<void>(`/years/${yearId}/publish-decisions`, { method: 'POST' }),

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
			body: { class_id: classId, session_id: sessionId }
		}),

	resetDemoData: async () => {
		throw new Error("resetDemoData n'est disponible qu'en mode mock");
	}
};
