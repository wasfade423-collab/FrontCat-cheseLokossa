import { describe, expect, it } from 'vitest';
import {
	BAPTISM_DATE_BEFORE_BIRTH_MESSAGE,
	BAPTISM_DATE_FUTURE_MESSAGE,
	BIRTH_DATE_FUTURE_MESSAGE,
	BIRTH_DATE_MIN_AGE_MESSAGE,
	catechumeneBaptismDateError,
	catechumeneBirthDateError,
	catechumeneDatesError,
	maxCatechumeneBirthDateIso,
	minusYearsIso
} from './dates';

const TODAY = '2026-12-23';

describe('Dates catéchumène — naissance et baptême', () => {
	it('calcule aujourd’hui moins 5 ans en âge calendaire exact', () => {
		expect(maxCatechumeneBirthDateIso(TODAY)).toBe('2021-12-23');
		expect(minusYearsIso('2024-02-29', 5)).toBe('2019-02-28');
	});

	it('refuse une date de baptême dans le futur', () => {
		expect(catechumeneBaptismDateError('2027-01-09', '2016-10-13', TODAY)).toBe(
			BAPTISM_DATE_FUTURE_MESSAGE
		);
		expect(
			catechumeneDatesError(
				{ date_naissance: '2016-10-13', est_baptise: true, date_bapteme: '2027-01-09' },
				TODAY
			)
		).toBe(BAPTISM_DATE_FUTURE_MESSAGE);
	});

	it('refuse une date de baptême antérieure à la date de naissance', () => {
		expect(catechumeneBaptismDateError('2016-10-12', '2016-10-13', TODAY)).toBe(
			BAPTISM_DATE_BEFORE_BIRTH_MESSAGE
		);
	});

	it('accepte une date de baptême entre la naissance et aujourd’hui, bornes incluses', () => {
		expect(catechumeneBaptismDateError('2016-10-13', '2016-10-13', TODAY)).toBeNull();
		expect(catechumeneBaptismDateError('2017-01-09', '2016-10-13', TODAY)).toBeNull();
		expect(catechumeneBaptismDateError(TODAY, '2016-10-13', TODAY)).toBeNull();
		expect(
			catechumeneDatesError(
				{ date_naissance: '2016-10-13', est_baptise: true, date_bapteme: TODAY },
				TODAY
			)
		).toBeNull();
	});

	it('refuse une date de naissance future ou donnant moins de 5 ans, y compris 5 ans moins 1 jour', () => {
		expect(catechumeneBirthDateError('2027-01-01', TODAY)).toBe(BIRTH_DATE_FUTURE_MESSAGE);
		expect(catechumeneBirthDateError('2026-05-22', TODAY)).toBe(BIRTH_DATE_MIN_AGE_MESSAGE);
		expect(catechumeneBirthDateError('2021-12-24', TODAY)).toBe(BIRTH_DATE_MIN_AGE_MESSAGE);
		expect(catechumeneDatesError({ date_naissance: '2026-05-22' }, TODAY)).toBe(
			BIRTH_DATE_MIN_AGE_MESSAGE
		);
	});

	it('accepte une date de naissance donnant exactement 5 ans ou plus', () => {
		expect(catechumeneBirthDateError('2021-12-23', TODAY)).toBeNull();
		expect(catechumeneBirthDateError('2016-10-13', TODAY)).toBeNull();
		expect(catechumeneDatesError({ date_naissance: '2021-12-23' }, TODAY)).toBeNull();
	});
});
