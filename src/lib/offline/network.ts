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

type Probe = () => Promise<boolean>;

let probeOverride: Probe | null = null;
let probeSuccessAt = 0;

/** Tests : remplace la sonde réseau. `null` rétablit le comportement par défaut. */
export function setNetworkProbe(fn: Probe | null) {
	probeOverride = fn;
	probeSuccessAt = 0;
}

/**
 * Vrai s'il faut garder la saisie en file.
 * En démo, `mockApi.sync()` n'utilise pas le réseau : `navigator.onLine === true`
 * (Wi-Fi sans Internet, mode Avion mal signalé) ne doit pas valider la synchro.
 * Une sonde same-origin non mise en cache confirme que l'hôte répond.
 * En mode réel, la décision reste dans `pingApi()` / `fetch()`.
 */
export async function shouldDeferSync(): Promise<boolean> {
	if (!USE_MOCK) return false;
	if (!isOnline()) return true;
	const probe = probeOverride ?? (import.meta.env.MODE === 'test' ? async () => true : probeNetwork);
	return !(await probe());
}

async function probeNetwork(): Promise<boolean> {
	if (probeSuccessAt && Date.now() - probeSuccessAt < 2000) return true;
	const ok = await probeNetworkOnce();
	if (ok) probeSuccessAt = Date.now();
	else probeSuccessAt = 0;
	return ok;
}

/** Une réponse HTTP, même 404, prouve que le réseau a joint l'hôte. */
async function probeNetworkOnce(): Promise<boolean> {
	const ctrl = new AbortController();
	const timer = setTimeout(() => ctrl.abort(), 1500);
	const base = healthUrl();
	const url = `${base}${base.includes('?') ? '&' : '?'}ping=${Date.now()}`;
	try {
		const res = await fetch(url, {
			method: 'GET',
			signal: ctrl.signal,
			cache: 'no-store'
		});
		return typeof res.status === 'number';
	} catch {
		return false;
	} finally {
		clearTimeout(timer);
	}
}

export function subscribeNetwork(fn: Listener) {
	listeners.add(fn);
	if (typeof window !== 'undefined') {
		const fire = () => {
			probeSuccessAt = 0;
			listeners.forEach((l) => l(navigator.onLine));
		};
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
