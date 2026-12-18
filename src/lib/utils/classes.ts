import type { Classe, Site } from '#lib/api/types';

export function sortClassesBySite(classes: Classe[], sites: Site[]): Classe[] {
	const siteOrder = new Map(
		[...sites]
			.sort((a, b) => Number(b.est_paroisse) - Number(a.est_paroisse) || a.id - b.id)
			.map((s, i) => [s.id, i])
	);
	return [...classes].sort(
		(a, b) =>
			(siteOrder.get(a.site_id) ?? 99) - (siteOrder.get(b.site_id) ?? 99) ||
			a.level_id - b.level_id
	);
}

export function classOptions(classes: Classe[], sites: Site[]) {
	const siteName = new Map(sites.map((s) => [s.id, s.nom]));
	return sortClassesBySite(classes, sites).map((c) => ({
		value: c.id,
		label: `Niveau ${c.level_id}`,
		group: siteName.get(c.site_id) ?? 'Autre'
	}));
}
