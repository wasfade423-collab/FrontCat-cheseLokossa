import type { Role } from '#lib/api/types';

export function homePathForRole(role: Role): string {
	if (role === 'responsable_mouvement') return '/app/mes-mouvements';
	return '/app/dashboard';
}

export function greetTitle(role: Role, prenoms: string, nom: string): string {
	switch (role) {
		case 'cure':
			return `Bonjour, Abbé ${prenoms.replace(/^Abbé\s+/i, '')}`;
		case 'directeur':
			return 'Bonjour, Comité paroissial';
		case 'responsable_local':
			return `Bonjour, ${prenoms}`;
		case 'catechiste':
			return `Bonjour, ${prenoms}`;
		case 'catechumene':
			return `Bonjour, ${prenoms}`;
		case 'admin':
			return `Bonjour, ${prenoms} ${nom}`;
		case 'parent':
			return `Bonjour, ${prenoms}`;
		case 'responsable_mouvement':
			return `Bonjour, ${prenoms}`;
		case 'secretaire':
			return `Bonjour, ${prenoms}`;
		default:
			return `Bonjour, ${prenoms}`;
	}
}
