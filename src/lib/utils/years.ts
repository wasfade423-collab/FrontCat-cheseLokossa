import type { Year } from '#lib/api/types';

/** Année pédagogique en cours : ouverte / en délibération, sinon préparée, sinon la dernière. */
export function activeYear(years: Year[]): Year | undefined {
	return (
		years.find((y) => y.statut === 'ouverte' || y.statut === 'en_deliberation') ??
		years.find((y) => y.statut === 'preparee') ??
		years.at(-1)
	);
}

/** Année encore ouverte ou en délibération : le bulletin de cette année n'est pas disponible. */
export function yearInProgress(years: Year[]): Year | undefined {
	return years.find((y) => y.statut === 'ouverte' || y.statut === 'en_deliberation');
}

/** Dernière année clôturée, utilisée pour ouvrir le bulletin après clôture. */
export function latestClosedYear(years: Year[]): Year | undefined {
	return [...years].filter((y) => y.statut === 'cloturee').sort((a, b) => b.id - a.id)[0];
}

/** Le bulletin n'est téléchargeable qu'après clôture de l'année en cours. */
export function bulletinAvailable(years: Year[]): boolean {
	return !yearInProgress(years) && !!latestClosedYear(years);
}
