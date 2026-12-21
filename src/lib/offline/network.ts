import { USE_MOCK } from '#lib/api';

type Listener = (online: boolean) => void;

const listeners = new Set<Listener>();

export function isOnline() {
	return typeof navigator === 'undefined' ? true : navigator.onLine;
}

/**
 * En mode démo, `mockApi.sync()` répond en mémoire sans réseau.
 * Le mode Avion (`navigator.onLine === false`) doit donc bloquer la synchro
 * pour que la file IndexedDB reste visible. En mode réel, on ne s'appuie
 * jamais sur `navigator.onLine` : `pingApi()` / `fetch()` restent la source de vérité.
 */
export function shouldDeferMockSync() {
	return USE_MOCK && !isOnline();
}

export function subscribeNetwork(fn: Listener) {
	listeners.add(fn);
	if (typeof window !== 'undefined') {
		const fire = () => listeners.forEach((l) => l(navigator.onLine));
		window.addEventListener('online', fire);
		window.addEventListener('offline', fire);
		return () => {
			listeners.delete(fn);
			window.removeEventListener('online', fire);
			window.removeEventListener('offline', fire);
		};
	}
	return () => listeners.delete(fn);
}

function healthUrl(): string {
	const api = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '');
	if (api) return `${api}/health`;
	return '/api/v1/health';
}

export async function pingApi(): Promise<boolean> {
	const ctrl = new AbortController();
	const timer = setTimeout(() => ctrl.abort(), 2500);
	try {
		const res = await fetch(healthUrl(), {
			method: 'GET',
			signal: ctrl.signal,
			cache: 'no-store'
		});
		return res.ok;
	} catch {
		return false;
	} finally {
		clearTimeout(timer);
	}
}

/** Alias for pingApi */
export const ping = pingApi;
