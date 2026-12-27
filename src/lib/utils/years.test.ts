import { describe, expect, it } from 'vitest';
import type { Year } from '#lib/api/types';
import { bulletinAvailable, latestClosedYear, yearInProgress } from './years';

const years: Year[] = [
	{ id: 1, libelle: '2025-2026', date_debut: '2025-09-15', date_fin: '2026-06-30', statut: 'cloturee' },
	{ id: 2, libelle: '2026-2027', date_debut: '2026-09-14', date_fin: '2027-06-30', statut: 'ouverte' }
];

describe('bulletinAvailable', () => {
	it('reste indisponible tant que l’année en cours n’est pas clôturée', () => {
		expect(yearInProgress(years)?.id).toBe(2);
		expect(bulletinAvailable(years)).toBe(false);
	});

	it('devient disponible après clôture, même si l’année suivante est préparée', () => {
		const after: Year[] = [
			years[0]!,
			{ ...years[1]!, statut: 'cloturee' },
			{
				id: 3,
				libelle: '2027-2028',
				date_debut: '2027-09-13',
				date_fin: '2028-06-30',
				statut: 'preparee'
			}
		];
		expect(yearInProgress(after)).toBeUndefined();
		expect(latestClosedYear(after)?.id).toBe(2);
		expect(bulletinAvailable(after)).toBe(true);
	});
});
