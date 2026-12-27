import { ApiClientError } from './client';

/** Nombre maximal de requêtes autorisées dans la fenêtre glissante. */
export const RATE_LIMIT_MAX = 5;

/** Durée de la fenêtre glissante (1 minute). */
export const RATE_LIMIT_WINDOW_MS = 60_000;

export const RATE_LIMIT_MESSAGE =
	'Trop de requêtes. Veuillez patienter une minute avant de réessayer.';

export const RATE_LIMIT_LOGIN_MESSAGE =
	'Trop de tentatives de connexion. Veuillez patienter une minute avant de réessayer.';

export const RATE_LIMIT_PASSWORD_MESSAGE =
	'Trop de tentatives de changement de mot de passe. Veuillez patienter une minute avant de réessayer.';

export const RATE_LIMIT_CODE_MESSAGE =
	'Trop de vérifications de code. Veuillez patienter une minute avant de réessayer.';

type Clock = () => number;

const hits = new Map<string, number[]>();
let clock: Clock = () => Date.now();

export function setRateLimitClock(fn: Clock | null): void {
	clock = fn ?? (() => Date.now());
}

export function resetRateLimits(): void {
	hits.clear();
}

/**
 * Limiteur défensif à fenêtre glissante : au plus `RATE_LIMIT_MAX` appels
 * par clé pendant `RATE_LIMIT_WINDOW_MS`. Le 6ᵉ appel est rejeté en 429.
 */
export function assertRateLimit(key: string, message = RATE_LIMIT_MESSAGE): void {
	const now = clock();
	const windowStart = now - RATE_LIMIT_WINDOW_MS;
	const recent = (hits.get(key) ?? []).filter((t) => t > windowStart);
	if (recent.length >= RATE_LIMIT_MAX) {
		hits.set(key, recent);
		throw new ApiClientError(429, message);
	}
	recent.push(now);
	hits.set(key, recent);
}
