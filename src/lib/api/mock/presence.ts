import type { Decision, Evenement, EvenementPortee, PresenceStatus } from '../types';
import type { DemoDb, StoredEnrollment } from './db';
import { getStoredEnrollments } from './db';

export function todayIso(): string {
	return new Date().toISOString().slice(0, 10);
}

export function round1(n: number): number {
	return Math.round(n * 10) / 10;
}

/** Même règle que les séances : `absent_justifie` compte comme présence. */
export function countsAsPresent(statut: PresenceStatus): boolean {
	return statut === 'present' || statut === 'absent_justifie';
}

export function catecheseRate(
	db: DemoDb,
	enrollmentId: number,
	coefSeance: number,
	coefMesse: number
): number {
	let weightedPresent = 0;
	let weightedTotal = 0;
	for (const session of db.sessions) {
		const items = db.attendances[session.id] ?? [];
		const att = items.find((a) => a.enrollment_id === enrollmentId);
		if (!att) continue;
		const coef = session.type === 'messe' ? coefMesse : coefSeance;
		weightedTotal += coef;
		if (countsAsPresent(att.statut)) weightedPresent += coef;
	}
	if (weightedTotal === 0) return 100;
	return round1((weightedPresent / weightedTotal) * 100);
}

export function enrollmentMouvementIds(db: DemoDb, enrollmentId: number): number[] {
	return db.mouvementMembres
		.filter((m) => m.enrollment_id === enrollmentId)
		.map((m) => m.mouvement_id);
}

/**
 * Taux mouvements = présences / répétitions tenues (présences saisies, date ≤ aujourd'hui).
 * `null` si aucun mouvement ou aucune répétition tenue → poids 0.
 */
export function mouvementsRate(db: DemoDb, enrollmentId: number): number | null {
	const ids = enrollmentMouvementIds(db, enrollmentId);
	if (!ids.length) return null;
	const today = todayIso();
	let present = 0;
	let total = 0;
	for (const rep of db.repetitions) {
		if (!ids.includes(rep.mouvement_id)) continue;
		if (!rep.presences_saisies || rep.date > today) continue;
		const att = (db.repetitionPresences[rep.id] ?? []).find((a) => a.enrollment_id === enrollmentId);
		total += 1;
		if (att && countsAsPresent(att.statut)) present += 1;
	}
	if (total === 0) return null;
	return round1((present / total) * 100);
}

export function poidsForEnrollment(db: DemoDb, e: StoredEnrollment): number {
	if (typeof e.poids_mouvements === 'number') return e.poids_mouvements;
	return db.yearSettingsMeta[e.year_id]?.poids_mouvements ?? 10;
}

export function globalPresenceRate(
	tauxCatechese: number,
	tauxMouvements: number | null,
	poidsPct: number
): { taux: number; poids_applique: number } {
	if (tauxMouvements === null) {
		return { taux: tauxCatechese, poids_applique: 0 };
	}
	const w = Math.min(100, Math.max(0, poidsPct)) / 100;
	return {
		taux: round1((1 - w) * tauxCatechese + w * tauxMouvements),
		poids_applique: poidsPct
	};
}

export function matchesPortee(e: StoredEnrollment, portee: EvenementPortee): boolean {
	const siteOk =
		portee.paroisse || portee.site_ids.length === 0 || portee.site_ids.includes(e.site_id);
	const levelOk = portee.level_ids.length === 0 || portee.level_ids.includes(e.level_id);
	return siteOk && levelOk;
}

export function concernedEnrollments(db: DemoDb, ev: Evenement): StoredEnrollment[] {
	return getStoredEnrollments(db).filter(
		(e) => e.year_id === ev.year_id && e.statut === 'active' && matchesPortee(e, ev.portee)
	);
}

export function eventDate(ev: Evenement): string {
	return ev.debut.slice(0, 10);
}

/** Retraites passées (date ≤ aujourd'hui), non annulées, de l'année. */
export function pastRetraites(db: DemoDb, yearId: number): Evenement[] {
	const today = todayIso();
	return db.evenements.filter(
		(ev) =>
			ev.year_id === yearId &&
			ev.est_retraite &&
			!ev.annule &&
			eventDate(ev) <= today
	);
}

/**
 * `null` = non concerné.
 * `false` = absent, justifié ou présence non saisie à une retraite passée.
 */
export function retraiteStatus(db: DemoDb, e: StoredEnrollment): boolean | null {
	const retraites = pastRetraites(db, e.year_id).filter((ev) => matchesPortee(e, ev.portee));
	if (!retraites.length) return null;
	for (const ev of retraites) {
		const att = (db.evenementPresences[ev.id] ?? []).find((p) => p.enrollment_id === e.id);
		if (!att || att.statut !== 'present') return false;
	}
	return true;
}

export function decisionAuto(
	moyenne: number | null,
	taux: number,
	seuilMoyenne: number,
	seuilPresence: number,
	retraiteOk: boolean | null
): { decision: Decision; motif_auto: string | null } {
	if (retraiteOk === false) {
		return { decision: 'refuse', motif_auto: 'Retraite non effectuée' };
	}
	if (moyenne === null) return { decision: 'refuse', motif_auto: null };
	const ok = moyenne >= seuilMoyenne && taux >= seuilPresence;
	return { decision: ok ? 'admis' : 'refuse', motif_auto: null };
}

export function mouvementTauxForMember(
	db: DemoDb,
	mouvementId: number,
	enrollmentId: number
): number | null {
	const today = todayIso();
	let present = 0;
	let total = 0;
	for (const rep of db.repetitions) {
		if (rep.mouvement_id !== mouvementId) continue;
		if (!rep.presences_saisies || rep.date > today) continue;
		const att = (db.repetitionPresences[rep.id] ?? []).find((a) => a.enrollment_id === enrollmentId);
		total += 1;
		if (att && countsAsPresent(att.statut)) present += 1;
	}
	if (total === 0) return null;
	return round1((present / total) * 100);
}
