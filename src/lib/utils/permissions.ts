import type { Role, User } from '#lib/api/types';

const ALL_STAFF: Role[] = [
	'catechumene',
	'catechiste',
	'responsable_local',
	'cure',
	'directeur',
	'admin'
];

const routes: Record<string, Role[]> = {
	'/app/dashboard': [...ALL_STAFF, 'parent', 'responsable_mouvement', 'secretaire'],
	'/app/ma-classe': ['catechiste'],
	'/app/catechumene/nouveau': [],
	'/app/seances': ['catechiste'],
	'/app/presences': ['catechiste', 'cure', 'responsable_local'],
	'/app/notes': ['catechiste'],
	'/app/evaluations': ['catechiste', 'directeur', 'responsable_local', 'catechumene', 'cure'],
	'/app/station': ['responsable_local'],
	'/app/resultats': ['responsable_local', 'cure', 'directeur'],
	'/app/parametres-annee': ['directeur', 'cure'],
	'/app/deliberation': ['directeur', 'cure', 'responsable_local'],
	'/app/suivi-presences': ['cure'],
	'/app/validations': ['cure'],
	'/app/nominations': ['cure'],
	'/app/cycle-annee': ['cure'],
	'/app/catechumenes': ['cure', 'admin', 'responsable_local', 'secretaire'],
	'/app/mes-presences': ['catechumene'],
	'/app/mes-notes': ['catechumene'],
	'/app/historique': ['catechumene'],
	'/app/documents': ['catechumene', 'parent'],
	'/app/utilisateurs': ['admin', 'cure'],
	'/app/audit': ['admin'],
	'/app/profil': [...ALL_STAFF, 'parent', 'responsable_mouvement', 'secretaire'],
	'/app/sync': [...ALL_STAFF, 'parent', 'responsable_mouvement', 'secretaire'],
	'/app/evenements': [
		'cure',
		'directeur',
		'responsable_local',
		'catechiste',
		'catechumene',
		'parent'
	],
	'/app/mouvements': ['cure', 'directeur', 'responsable_local'],
	'/app/mes-mouvements': ['responsable_mouvement', 'catechiste', 'responsable_local'],
	'/app/parents': ['cure', 'responsable_local', 'catechiste', 'secretaire'],
	'/app/enfants': ['parent'],
	'/app/enfant': ['parent'],
	'/app/calendrier': ['parent'],
	'/app/notifications': [
		'parent',
		'catechumene',
		'catechiste',
		'responsable_local',
		'cure',
		'directeur',
		'secretaire'
	],
	'/app/mes-evenements': ['catechumene'],
	'/app/inscription': ['secretaire'],
	'/app/reinscriptions': ['secretaire', 'cure'],
	'/app/paiements': ['secretaire', 'cure', 'directeur'],
	'/app/derogations': ['cure']
};

export function can(
	role: Role | undefined | null,
	path: string,
	user?: User | null
): boolean {
	if (!role) return false;
	if (path.startsWith('/debug')) return import.meta.env.DEV;
	if (path === '/app/catechumene/nouveau' || path.startsWith('/app/catechumene/nouveau')) {
		return false;
	}
	if (/^\/app\/catechumenes\/[^/]+$/.test(path)) {
		return ['catechiste', 'responsable_local', 'cure', 'admin', 'secretaire'].includes(role);
	}
	if (path === '/app/mes-mouvements' || path.startsWith('/app/mes-mouvements/')) {
		if (role === 'responsable_mouvement') return true;
		if (user?.mouvements_geres && user.mouvements_geres.length > 0) return true;
		return false;
	}
	if (path.startsWith('/app/enfant/')) {
		return role === 'parent';
	}
	const entry = Object.entries(routes).find(([p]) => path === p || path.startsWith(p + '/'));
	if (!entry) return path.startsWith('/app');
	return entry[1].includes(role);
}

export function canAction(role: Role | undefined | null, action: string): boolean {
	if (!role) return false;
	const map: Record<string, Role[]> = {
		saisir_presences: ['catechiste', 'cure'],
		saisir_notes: ['catechiste'],
		creer_catechumene: [],
		deliberer: ['directeur'],
		recaler: ['cure'],
		valider: ['cure'],
		cloturer: ['cure'],
		gerer_evaluations: ['directeur', 'cure'],
		gerer_users: ['admin', 'cure'],
		creer_evenement: ['cure', 'directeur'],
		creer_mouvement: ['responsable_local'],
		creer_parent: ['secretaire', 'cure'],
		inscrire: ['secretaire'],
		fixer_tarifs: ['cure'],
		traiter_derogation: ['cure']
	};
	return map[action]?.includes(role) ?? false;
}
