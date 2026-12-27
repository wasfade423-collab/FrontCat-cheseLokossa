import { afterEach, describe, expect, it } from 'vitest';
import { ApiClientError } from './client';
import {
	assertRateLimit,
	RATE_LIMIT_MAX,
	RATE_LIMIT_MESSAGE,
	RATE_LIMIT_WINDOW_MS,
	resetRateLimits,
	setRateLimitClock
} from './rateLimit';

describe('Rate limiting — fenêtre glissante', () => {
	afterEach(() => {
		resetRateLimits();
		setRateLimitClock(null);
	});

	it('autorise 5 requêtes puis rejette la 6ᵉ avec 429', () => {
		for (let i = 0; i < RATE_LIMIT_MAX; i++) {
			expect(() => assertRateLimit('login:cure')).not.toThrow();
		}
		try {
			assertRateLimit('login:cure');
			expect.fail('la 6ᵉ requête aurait dû être refusée');
		} catch (err) {
			expect(err).toBeInstanceOf(ApiClientError);
			expect((err as ApiClientError).status).toBe(429);
			expect((err as ApiClientError).message).toBe(RATE_LIMIT_MESSAGE);
		}
	});

	it('isole les compteurs par clé', () => {
		for (let i = 0; i < RATE_LIMIT_MAX; i++) {
			assertRateLimit('login:cure');
		}
		expect(() => assertRateLimit('login:admin')).not.toThrow();
	});

	it('libère le quota après la fenêtre glissante', () => {
		let now = 1_000_000;
		setRateLimitClock(() => now);
		for (let i = 0; i < RATE_LIMIT_MAX; i++) {
			assertRateLimit('verify:1');
		}
		expect(() => assertRateLimit('verify:1')).toThrow(ApiClientError);
		now += RATE_LIMIT_WINDOW_MS + 1;
		expect(() => assertRateLimit('verify:1')).not.toThrow();
	});
});
