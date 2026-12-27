import { RATE_LIMIT_MESSAGE } from './rateLimit';
import type { ApiError } from './types';

export class ApiClientError extends Error {
	readonly status: number;
	readonly errors?: Record<string, string[]>;

	constructor(status: number, message: string, errors?: Record<string, string[]>) {
		super(message);
		this.name = 'ApiClientError';
		this.status = status;
		this.errors = errors;
	}
}

/** Réponse HTTP vide ou non JSON alors qu'un corps JSON était attendu. */
export class InvalidResponseError extends Error {
	readonly status: number;

	constructor(message: string, status = 0) {
		super(message);
		this.name = 'InvalidResponseError';
		this.status = status;
	}
}

type TokenGetter = () => string | null | undefined;
type UnauthorizedHandler = () => void;

let getToken: TokenGetter = () => null;
let onUnauthorized: UnauthorizedHandler | null = null;
let requestTimeoutMs = 12_000;

export function setRequestTimeoutMs(ms: number): void {
	requestTimeoutMs = ms;
}

export function getRequestTimeoutMs(): number {
	return requestTimeoutMs;
}

export function setTokenGetter(fn: TokenGetter): void {
	getToken = fn;
}

export function setUnauthorizedHandler(fn: UnauthorizedHandler | null): void {
	onUnauthorized = fn;
}

/** Alias pratique pour le store auth. */
export function configureClient(opts: {
	getToken: TokenGetter;
	onUnauthorized?: UnauthorizedHandler;
}): void {
	getToken = opts.getToken;
	onUnauthorized = opts.onUnauthorized ?? null;
}

function baseUrl(): string {
	const url = import.meta.env.VITE_API_URL as string | undefined;
	if (!url) {
		throw new ApiClientError(500, 'VITE_API_URL non configurée');
	}
	return url.replace(/\/$/, '');
}

function buildUrl(
	path: string,
	query?: Record<string, string | number | boolean | undefined | null>
): string {
	const clean = path.startsWith('/') ? path : `/${path}`;
	const url = new URL(`${baseUrl()}${clean}`);
	if (query) {
		for (const [key, value] of Object.entries(query)) {
			if (value === undefined || value === null || value === '') continue;
			url.searchParams.set(key, String(value));
		}
	}
	return url.toString();
}

async function parseError(res: Response): Promise<ApiClientError> {
	let message = res.statusText || `Erreur HTTP ${res.status}`;
	let errors: Record<string, string[]> | undefined;
	let fromBody = false;

	try {
		const body = (await res.json()) as ApiError & { error?: string };
		if (body.message) {
			message = body.message;
			fromBody = true;
		} else if (body.error) {
			message = body.error;
			fromBody = true;
		}
		if (body.errors) errors = body.errors;
	} catch {
		/* corps non JSON */
	}

	if (res.status === 401) {
		message = message || 'Non authentifié';
		onUnauthorized?.();
	} else if (res.status === 403) {
		message = message || 'Accès refusé';
	} else if (res.status === 429) {
		message = fromBody && message ? message : RATE_LIMIT_MESSAGE;
	} else if (res.status === 422) {
		message = message || 'Données invalides';
	} else if (res.status >= 500) {
		message = message || 'Erreur serveur. Réessayez plus tard.';
	}

	return new ApiClientError(res.status, message, errors);
}

export type RequestOptions = {
	method?: string;
	body?: unknown;
	query?: Record<string, string | number | boolean | undefined | null>;
	headers?: Record<string, string>;
	raw?: boolean;
	/** Autorise un corps vide (endpoints sans contenu, hors 204 déjà accepté). */
	allowEmpty?: boolean;
	timeoutMs?: number;
};

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
	const {
		method = 'GET',
		body,
		query,
		headers = {},
		raw = false,
		allowEmpty = false,
		timeoutMs = requestTimeoutMs
	} = options;
	const token = getToken();

	const reqHeaders: Record<string, string> = {
		Accept: 'application/json',
		...headers
	};

	if (token) {
		reqHeaders.Authorization = `Bearer ${token}`;
	}

	let payload: BodyInit | undefined;
	if (body !== undefined && body !== null) {
		if (body instanceof FormData || body instanceof Blob) {
			payload = body;
		} else {
			reqHeaders['Content-Type'] = 'application/json';
			payload = JSON.stringify(body);
		}
	}

	const controller = new AbortController();
	const timer = setTimeout(() => controller.abort(), timeoutMs);
	let res: Response;
	try {
		res = await fetch(buildUrl(path, query), {
			method,
			headers: reqHeaders,
			body: payload,
			signal: controller.signal
		});
	} catch (err) {
		if (err instanceof DOMException && err.name === 'AbortError') {
			throw new ApiClientError(0, "Délai d'attente dépassé");
		}
		throw err;
	} finally {
		clearTimeout(timer);
	}

	if (!res.ok) {
		throw await parseError(res);
	}

	if (raw) {
		return res as unknown as T;
	}

	if (res.status === 204) {
		return undefined as T;
	}

	const text = await res.text();
	if (!text.trim()) {
		if (allowEmpty) {
			return undefined as T;
		}
		throw new InvalidResponseError('Réponse vide du serveur', res.status);
	}

	try {
		return JSON.parse(text) as T;
	} catch {
		throw new InvalidResponseError('Réponse non JSON du serveur', res.status);
	}
}

export async function apiRequestBlob(
	path: string,
	options: Omit<RequestOptions, 'raw'> = {}
): Promise<Blob> {
	const res = await apiRequest<Response>(path, { ...options, raw: true });
	return res.blob();
}

/** Alias compat. */
export const apiFetch = apiRequest;
export const apiBlob = apiRequestBlob;
