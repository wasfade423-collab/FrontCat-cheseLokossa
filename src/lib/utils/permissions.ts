import type { Role } from '#lib/api/types';

const routes: Record<string, Role[]> = {
	'/app/dashboard': [
		'catechumene',
		'catechiste',
		'responsable_local',
		'cure',
		'directeur',
		'admin'
	],
	'/app/ma-classe': ['catechiste'],
	'/app/catechumene/nouveau': ['catechiste'],
	'/app/seances': ['catechiste'],
	'/app/presences': ['catechiste', 'cure', 'responsable_local'],
	'/app/notes': ['catechiste'],
	'/app/evaluations': ['catechiste', 'directeur', 'responsable_local', 'catechumene'],
	'/app/station': ['responsable_local'],
	'/app/resultats': ['responsable_local', 'cure', 'directeur'],
	'/app/parametres-annee': ['directeur'],
	'/app/deliberation': ['directeur', 'cure', 'responsable_local'],
	'/app/suivi-presences': ['cure'],
	'/app/validations': ['cure'],
	'/app/nominations': ['cure'],
	'/app/cycle-annee': ['cure'],
	'/app/catechumenes': ['cure', 'admin'],
	'/app/mes-presences': ['catechumene'],
	'/app/mes-notes': ['catechumene'],
	'/app/historique': ['catechumene'],
	'/app/documents': ['catechumene'],
	'/app/utilisateurs': ['admin', 'cure'],
	'/app/audit': ['admin'],
	'/app/profil': [
		'catechumene',
		'catechiste',
		'responsable_local',
		'cure',
		'directeur',
		'admin'
	]
};

export function can(role: Role | undefined | null, path: string): boolean {
	if (!role) return false;
	if (path.startsWith('/debug')) return import.meta.env.DEV || import.meta.env.MODE !== 'production';
	const entry = Object.entries(routes).find(([p]) => path === p || path.startsWith(p + '/'));
	if (!entry) return path.startsWith('/app');
	return entry[1].includes(role);
}

export function canAction(role: Role | undefined | null, action: string): boolean {
	if (!role) return false;
	const map: Record<string, Role[]> = {
		saisir_presences: ['catechiste'],
		saisir_notes: ['catechiste'],
		creer_catechumene: ['catechiste'],
		deliberer: ['directeur'],
		recaler: ['cure'],
		valider: ['cure'],
		cloturer: ['cure'],
		gerer_evaluations: ['directeur'],
		gerer_users: ['admin', 'cure']
	};
	return map[action]?.includes(role) ?? false;
}
