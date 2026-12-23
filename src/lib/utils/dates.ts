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

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Âge calendaire minimum d’un catéchumène, en années. */
export const MIN_CATECHUMENE_AGE_YEARS = 5;

export const BIRTH_DATE_INVALID_MESSAGE = 'La date de naissance est invalide.';
export const BIRTH_DATE_FUTURE_MESSAGE =
	'La date de naissance ne peut pas être dans le futur.';
export const BIRTH_DATE_MIN_AGE_MESSAGE =
	'Le catéchumène doit avoir au moins 5 ans à la date du jour.';
export const BAPTISM_DATE_INVALID_MESSAGE = 'La date de baptême est invalide.';
export const BAPTISM_DATE_FUTURE_MESSAGE =
	'La date de baptême ne peut pas être dans le futur : elle doit être antérieure ou égale à aujourd’hui.';
export const BAPTISM_DATE_BEFORE_BIRTH_MESSAGE =
	'La date de baptême ne peut pas être antérieure à la date de naissance.';

function pad2(n: number): string {
	return String(n).padStart(2, '0');
}

/** Vrai si `value` est une date calendaire `YYYY-MM-DD`. */
export function isIsoDate(value: string | null | undefined): boolean {
	if (!value) return false;
	const iso = value.slice(0, 10);
	if (!ISO_DATE_RE.test(iso)) return false;
	const year = Number(iso.slice(0, 4));
	const month = Number(iso.slice(5, 7));
	const day = Number(iso.slice(8, 10));
	const dt = new Date(year, month - 1, day);
	return dt.getFullYear() === year && dt.getMonth() === month - 1 && dt.getDate() === day;
}

/**
 * Soustrait des années calendaires à une date ISO, en bornant le jour
 * au dernier jour du mois cible (ex. 29 février → 28 février).
 */
export function minusYearsIso(iso: string, years: number): string {
	const day = iso.slice(0, 10);
	const year = Number(day.slice(0, 4)) - years;
	const month = Number(day.slice(5, 7));
	const date = Number(day.slice(8, 10));
	const lastDay = new Date(year, month, 0).getDate();
	return `${String(year).padStart(4, '0')}-${pad2(month)}-${pad2(Math.min(date, lastDay))}`;
}

/** Date de naissance maximale pour avoir au moins 5 ans aujourd’hui. */
export function maxCatechumeneBirthDateIso(today = todayIso()): string {
	return minusYearsIso(today, MIN_CATECHUMENE_AGE_YEARS);
}

/** Message d’erreur, ou `null` si la date de naissance est acceptable. */
export function catechumeneBirthDateError(
	dateNaissance: string | null | undefined,
	today = todayIso()
): string | null {
	if (!dateNaissance) return BIRTH_DATE_INVALID_MESSAGE;
	const iso = dateNaissance.slice(0, 10);
	if (!isIsoDate(iso)) return BIRTH_DATE_INVALID_MESSAGE;
	if (iso > today) return BIRTH_DATE_FUTURE_MESSAGE;
	if (iso > maxCatechumeneBirthDateIso(today)) return BIRTH_DATE_MIN_AGE_MESSAGE;
	return null;
}

/**
 * Message d’erreur, ou `null` si la date de baptême est acceptable.
 * Une date vide n’est pas contrôlée ici (champ facultatif).
 */
export function catechumeneBaptismDateError(
	dateBapteme: string | null | undefined,
	dateNaissance: string | null | undefined,
	today = todayIso()
): string | null {
	if (!dateBapteme) return null;
	const iso = dateBapteme.slice(0, 10);
	if (!isIsoDate(iso)) return BAPTISM_DATE_INVALID_MESSAGE;
	if (iso > today) return BAPTISM_DATE_FUTURE_MESSAGE;
	const birth = dateNaissance?.slice(0, 10);
	if (birth && isIsoDate(birth) && iso < birth) return BAPTISM_DATE_BEFORE_BIRTH_MESSAGE;
	return null;
}

/** Première erreur de dates d’un catéchumène, ou `null` si tout est valide. */
export function catechumeneDatesError(
	input: {
		date_naissance?: string | null;
		date_bapteme?: string | null;
		est_baptise?: boolean;
	},
	today = todayIso()
): string | null {
	const birthError = catechumeneBirthDateError(input.date_naissance, today);
	if (birthError) return birthError;
	if (input.date_bapteme) {
		return catechumeneBaptismDateError(input.date_bapteme, input.date_naissance, today);
	}
	return null;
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
