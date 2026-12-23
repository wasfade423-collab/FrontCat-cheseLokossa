import type {
	AppNotification,
	Evaluation,
	Evenement,
	NotificationPreferences,
	NotifType,
	User
} from '../types';
import type { DemoDb, StoredEnrollment } from './db';
import { getStoredEnrollments } from './db';
import { concernedEnrollments } from './presence';

function formatFrDate(iso: string): string {
	const d = iso.slice(0, 10);
	const [y, m, day] = d.split('-');
	if (!y || !m || !day) return d;
	return `${day}/${m}/${y}`;
}

export const DEFAULT_PREFS: NotificationPreferences = {
	evenement: true,
	absence: true,
	evaluation: true,
	decision: true,
	bulletin: true,
	repetition: true
};

export function prefsFor(db: DemoDb, userId: number): NotificationPreferences {
	return { ...DEFAULT_PREFS, ...(db.notificationPrefs[userId] ?? {}) };
}

export function pushNotification(
	db: DemoDb,
	userId: number,
	 partial: Omit<AppNotification, 'id' | 'lu' | 'date'> & { date?: string }
): void {
	const user = db.users.find((u) => u.id === userId);
	if (user?.role === 'parent') {
		const prefs = prefsFor(db, userId);
		const key = partial.type as keyof NotificationPreferences;
		if (key in prefs && prefs[key] === false) return;
	}
	const list = db.notifications[userId] ?? (db.notifications[userId] = []);
	list.unshift({
		id: db.nextIds.notification++,
		lu: false,
		date: partial.date ?? new Date().toISOString().slice(0, 10),
		titre: partial.titre,
		message: partial.message,
		type: partial.type,
		evaluation_id: partial.evaluation_id,
		evenement_id: partial.evenement_id,
		catechumene_id: partial.catechumene_id
	});
}

export function sendSimulatedEmail(
	db: DemoDb,
	to: string | undefined,
	subject: string,
	body: string
): void {
	if (!to) return;
	db.emailOutbox.unshift({
		id: db.nextIds.email++,
		to,
		subject,
		body,
		created_at: new Date().toISOString()
	});
}

export function catechumeneUser(db: DemoDb, catechumeneId: number): User | undefined {
	const cat = db.catechumenes.find((c) => c.id === catechumeneId);
	if (!cat) return undefined;
	return db.users.find((u) => u.identifiant === cat.identifiant);
}

export function parentsOf(db: DemoDb, catechumeneId: number): User[] {
	const ids = db.parentLinks.filter((l) => l.catechumene_id === catechumeneId).map((l) => l.parent_id);
	return db.users.filter((u) => ids.includes(u.id));
}

export function catechisteOfEnrollment(db: DemoDb, e: StoredEnrollment): User | undefined {
	const cls = db.classes.find((c) => c.id === e.class_id);
	if (!cls?.catechiste_id) return undefined;
	return db.users.find((u) => u.id === cls.catechiste_id);
}

export function notifyConcernedOfEvent(
	db: DemoDb,
	ev: Evenement,
	kind: 'cree' | 'modifie' | 'annule',
	extra?: string
): void {
	const concerned = concernedEnrollments(db, ev);
	const seenUsers = new Set<number>();
	const titre =
		kind === 'cree'
			? ev.est_retraite
				? 'Retraite programmée'
				: 'Nouvel événement'
			: kind === 'modifie'
				? 'Événement modifié'
				: 'Événement annulé';
	const prefix = ev.est_retraite ? 'Retraite' : 'Événement';
	for (const e of concerned) {
		const cat = db.catechumenes.find((c) => c.id === e.catechumene_id);
		const nom = cat ? `${cat.prenoms} ${cat.nom}` : 'votre enfant';
		const messageBase =
			kind === 'annule'
				? `${prefix} « ${ev.titre} » annulé${extra ? ` : ${extra}` : ''}.`
				: `${prefix} « ${ev.titre} » le ${formatFrDate(ev.debut)}${ev.lieu ? ` à ${ev.lieu}` : ''}.`;

		const catUser = catechumeneUser(db, e.catechumene_id);
		if (catUser && !seenUsers.has(catUser.id)) {
			seenUsers.add(catUser.id);
			pushNotification(db, catUser.id, {
				titre,
				message: messageBase,
				type: 'evenement',
				evenement_id: ev.id
			});
			sendSimulatedEmail(db, catUser.email, titre, messageBase);
		}

		const catechiste = catechisteOfEnrollment(db, e);
		if (catechiste && !seenUsers.has(catechiste.id)) {
			seenUsers.add(catechiste.id);
			pushNotification(db, catechiste.id, {
				titre,
				message: `${messageBase} Merci de saisir la présence de votre classe.`,
				type: 'evenement',
				evenement_id: ev.id
			});
			sendSimulatedEmail(db, catechiste.email, titre, messageBase);
		}

		for (const parent of parentsOf(db, e.catechumene_id)) {
			pushNotification(db, parent.id, {
				titre,
				message: `${nom} : ${messageBase}`,
				type: 'evenement',
				evenement_id: ev.id,
				catechumene_id: e.catechumene_id
			});
			sendSimulatedEmail(db, parent.email, titre, `${nom} : ${messageBase}`);
		}
	}
}

export function notifyAbsence(
	db: DemoDb,
	enrollmentId: number,
	contexte: string,
	retraite = false
): void {
	const e = getStoredEnrollments(db).find((x) => x.id === enrollmentId);
	if (!e) return;
	const cat = db.catechumenes.find((c) => c.id === e.catechumene_id);
	const nom = cat ? `${cat.prenoms} ${cat.nom}` : 'Catéchumène';
	const titre = retraite ? 'Absence à la retraite' : 'Absence signalée';
	const message = retraite
		? `${nom} est absent(e) à la retraite. Présence obligatoire pour l'admission.`
		: `${nom} a été noté(e) absent(e) : ${contexte}.`;
	for (const parent of parentsOf(db, e.catechumene_id)) {
		pushNotification(db, parent.id, {
			titre,
			message,
			type: 'absence',
			catechumene_id: e.catechumene_id
		});
		sendSimulatedEmail(db, parent.email, titre, message);
	}
	if (retraite) {
		const catechiste = catechisteOfEnrollment(db, e);
		if (catechiste) {
			pushNotification(db, catechiste.id, {
				titre,
				message,
				type: 'absence',
				catechumene_id: e.catechumene_id
			});
		}
	}
}

export function notifyEvaluationCreated(db: DemoDb, ev: Evaluation): void {
	const dateFr = formatFrDate(ev.date);
	const titre = 'Nouvelle évaluation';
	const catechisteMessage = `L'évaluation « ${ev.intitule} » a été créée pour le ${dateFr}. Connectez-vous pour saisir les notes de vos élèves.`;
	const familleMessage = `L'évaluation « ${ev.intitule} » est planifiée le ${dateFr}.`;
	const yearClasses = db.classes.filter(
		(c) => c.year_id === ev.year_id && ev.level_ids.includes(c.level_id)
	);
	const notifiedStaff = new Set<number>();
	for (const cls of yearClasses) {
		if (cls.catechiste_id && !notifiedStaff.has(cls.catechiste_id)) {
			notifiedStaff.add(cls.catechiste_id);
			pushNotification(db, cls.catechiste_id, {
				titre,
				message: catechisteMessage,
				type: 'evaluation',
				evaluation_id: ev.id
			});
			const catechiste = db.users.find((u) => u.id === cls.catechiste_id);
			sendSimulatedEmail(db, catechiste?.email, titre, catechisteMessage);
		}
	}

	const concernedSiteIds = new Set(yearClasses.map((c) => c.site_id));
	const responsableMessage = `L'évaluation « ${ev.intitule} » a été créée pour le ${dateFr}. Les catéchistes de votre site peuvent maintenant saisir les notes.`;
	for (const siteId of concernedSiteIds) {
		const mappedId = db.siteResponsables[siteId];
		const responsables = db.users.filter(
			(u) =>
				u.role === 'responsable_local' &&
				(u.id === mappedId || u.site_id === siteId)
		);
		for (const responsable of responsables) {
			if (notifiedStaff.has(responsable.id)) continue;
			notifiedStaff.add(responsable.id);
			pushNotification(db, responsable.id, {
				titre,
				message: responsableMessage,
				type: 'evaluation',
				evaluation_id: ev.id
			});
			sendSimulatedEmail(db, responsable.email, titre, responsableMessage);
		}
	}

	const concernedEnrs = getStoredEnrollments(db).filter(
		(e) =>
			e.year_id === ev.year_id && e.statut === 'active' && ev.level_ids.includes(e.level_id)
	);
	const notifiedCatechumenes = new Set<number>();
	for (const e of concernedEnrs) {
		const catUser = catechumeneUser(db, e.catechumene_id);
		if (catUser && !notifiedCatechumenes.has(catUser.id)) {
			notifiedCatechumenes.add(catUser.id);
			pushNotification(db, catUser.id, {
				titre,
				message: familleMessage,
				type: 'evaluation',
				evaluation_id: ev.id,
				catechumene_id: e.catechumene_id
			});
			sendSimulatedEmail(db, catUser.email, titre, familleMessage);
		}
		const cat = db.catechumenes.find((c) => c.id === e.catechumene_id);
		const nom = cat ? `${cat.prenoms} ${cat.nom}` : 'votre enfant';
		notifyParentsOfType(
			db,
			e.catechumene_id,
			'evaluation',
			titre,
			`${nom} : ${familleMessage}`,
			{ evaluation_id: ev.id }
		);
	}
}

export function notifyParentsOfType(
	db: DemoDb,
	catechumeneId: number,
	type: NotifType,
	titre: string,
	message: string,
	extra?: Partial<AppNotification>
): void {
	for (const parent of parentsOf(db, catechumeneId)) {
		pushNotification(db, parent.id, {
			titre,
			message,
			type,
			catechumene_id: catechumeneId,
			...extra
		});
		sendSimulatedEmail(db, parent.email, titre, message);
	}
}
