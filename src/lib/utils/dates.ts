/** Tri décroissant (plus récent d'abord) sur une date ISO `YYYY-MM-DD` ou datetime. */
export function byDateDesc<T>(getDate: (item: T) => string | undefined | null) {
	return (a: T, b: T) => (getDate(b) ?? '').localeCompare(getDate(a) ?? '');
}

export function sortByDateDesc<T>(items: T[], getDate: (item: T) => string | undefined | null): T[] {
	return [...items].sort(byDateDesc(getDate));
}
