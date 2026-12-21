/** Date locale du jour, `YYYY-MM-DD` (pas UTC). */
export function todayIso(now = new Date()): string {
	const y = now.getFullYear();
	const m = String(now.getMonth() + 1).padStart(2, '0');
	const d = String(now.getDate()).padStart(2, '0');
	return `${y}-${m}-${d}`;
}

/** Vrai si `iso` (YYYY-MM-DD) est strictement après aujourd'hui en date locale. */
export function isFutureIso(iso: string | null | undefined, today = todayIso()): boolean {
	if (!iso) return false;
	return iso.slice(0, 10) > today;
}

export const FUTURE_SESSION_MESSAGE =
	'Impossible de créer une séance à une date future : la date doit être antérieure ou égale à aujourd’hui.';

export const FUTURE_ATTENDANCE_MESSAGE =
	'Impossible d’enregistrer des présences pour une séance future : la date doit être antérieure ou égale à aujourd’hui.';

/** Tri décroissant (plus récent d'abord) sur une date ISO `YYYY-MM-DD` ou datetime. */
export function byDateDesc<T>(getDate: (item: T) => string | undefined | null) {
	return (a: T, b: T) => (getDate(b) ?? '').localeCompare(getDate(a) ?? '');
}

export function sortByDateDesc<T>(items: T[], getDate: (item: T) => string | undefined | null): T[] {
	return [...items].sort(byDateDesc(getDate));
}
