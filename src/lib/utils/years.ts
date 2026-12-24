import type { Year } from '#lib/api/types';

/** Année pédagogique en cours : ouverte / en délibération, sinon préparée, sinon la dernière. */
export function activeYear(years: Year[]): Year | undefined {
	return (
		years.find((y) => y.statut === 'ouverte' || y.statut === 'en_deliberation') ??
		years.find((y) => y.statut === 'preparee') ??
		years.at(-1)
	);
}
