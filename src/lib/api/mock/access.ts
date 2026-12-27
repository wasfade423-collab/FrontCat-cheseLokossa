import { ApiClientError } from '../client';
import type { Role, User } from '../types';
import { getStoredEnrollments, type DemoDb, type StoredEnrollment } from './db';

const PEDAGOGICAL_STAFF: Role[] = ['cure', 'directeur', 'admin'];

export function deny(message = 'Accès refusé'): never {
	throw new ApiClientError(403, message);
}

export function assertRole(user: User, roles: Role[], message = 'Accès refusé'): void {
	if (!roles.includes(user.role)) deny(message);
}

export function canSeePaymentAmounts(role: Role): boolean {
	return role === 'secretaire' || role === 'cure' || role === 'admin';
}

export function parentOwnsChild(db: DemoDb, user: User, catechumeneId: number): boolean {
	return db.parentLinks.some((l) => l.parent_id === user.id && l.catechumene_id === catechumeneId);
}

export function catechumeneForUser(db: DemoDb, user: User) {
	return db.catechumenes.find((c) => c.identifiant === user.identifiant);
}

export function canAccessClass(db: DemoDb, user: User, classId: number): boolean {
	const cls = db.classes.find((c) => c.id === classId);
	if (!cls) return false;
	if (PEDAGOGICAL_STAFF.includes(user.role) || user.role === 'secretaire') return true;
	if (user.role === 'catechiste') return user.class_id === classId;
	if (user.role === 'responsable_local') return user.site_id === cls.site_id;
	return false;
}

export function assertCanAccessClass(db: DemoDb, user: User, classId: number): void {
	if (!canAccessClass(db, user, classId)) deny('Accès non autorisé');
}

export function canAccessEnrollment(db: DemoDb, user: User, enrollment: StoredEnrollment): boolean {
	if (PEDAGOGICAL_STAFF.includes(user.role) || user.role === 'secretaire') return true;
	if (user.role === 'catechiste') {
		return !!user.class_id && enrollment.class_id === user.class_id;
	}
	if (user.role === 'responsable_local') {
		return !!user.site_id && enrollment.site_id === user.site_id;
	}
	if (user.role === 'catechumene') {
		const cat = catechumeneForUser(db, user);
		return !!cat && enrollment.catechumene_id === cat.id;
	}
	if (user.role === 'parent') {
		return parentOwnsChild(db, user, enrollment.catechumene_id);
	}
	if (user.role === 'responsable_mouvement') {
		const mouvementIds = db.mouvements
			.filter((m) => m.responsable_id === user.id)
			.map((m) => m.id);
		return db.mouvementMembres.some(
			(m) => m.enrollment_id === enrollment.id && mouvementIds.includes(m.mouvement_id)
		);
	}
	return false;
}

export function assertCanAccessEnrollment(
	db: DemoDb,
	user: User,
	enrollmentId: number
): StoredEnrollment {
	const enrollment = getStoredEnrollments(db).find((e) => e.id === enrollmentId);
	if (!enrollment) throw new ApiClientError(404, 'Inscription introuvable');
	if (!canAccessEnrollment(db, user, enrollment)) deny('Accès non autorisé');
	return enrollment;
}

export function canAccessCatechumene(db: DemoDb, user: User, catechumeneId: number): boolean {
	if (PEDAGOGICAL_STAFF.includes(user.role) || user.role === 'secretaire') return true;
	if (user.role === 'parent') return parentOwnsChild(db, user, catechumeneId);
	if (user.role === 'catechumene') {
		const cat = catechumeneForUser(db, user);
		return !!cat && cat.id === catechumeneId;
	}
	return getStoredEnrollments(db).some(
		(e) => e.catechumene_id === catechumeneId && canAccessEnrollment(db, user, e)
	);
}

export function assertCanAccessCatechumene(db: DemoDb, user: User, catechumeneId: number): void {
	if (!canAccessCatechumene(db, user, catechumeneId)) deny('Accès non autorisé');
}

export function enrollmentVisibleInList(db: DemoDb, user: User, e: StoredEnrollment): boolean {
	if (user.role === 'catechiste' || user.role === 'responsable_local') {
		if (e.statut !== 'active') return false;
		if (user.role === 'catechiste' && user.class_id && e.class_id !== user.class_id) return false;
		if (user.role === 'responsable_local' && user.site_id && e.site_id !== user.site_id) {
			return false;
		}
		return true;
	}
	if (user.role === 'catechumene' || user.role === 'parent' || user.role === 'responsable_mouvement') {
		return canAccessEnrollment(db, user, e);
	}
	if (
		user.role === 'secretaire' ||
		user.role === 'cure' ||
		user.role === 'admin' ||
		user.role === 'directeur'
	) {
		return true;
	}
	return false;
}

export function publicDirectoryUser(user: User, actor: User): User {
	const copy = { ...user };
	if (actor.role !== 'admin' && actor.role !== 'cure' && actor.role !== 'secretaire') {
		delete copy.email;
		delete copy.telephone;
	}
	return copy;
}
