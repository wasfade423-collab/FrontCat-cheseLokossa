type Listener = (online: boolean) => void;

const listeners = new Set<Listener>();

export function isOnline() {
	return typeof navigator === 'undefined' ? true : navigator.onLine;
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

export async function pingApi(): Promise<boolean> {
	if (!navigator.onLine) return false;
	try {
		const ctrl = new AbortController();
		const t = setTimeout(() => ctrl.abort(), 2500);
		await fetch('/', { method: 'HEAD', signal: ctrl.signal, cache: 'no-store' });
		clearTimeout(t);
		return true;
	} catch {
		return navigator.onLine;
	}
}

/** Alias for pingApi */
export const ping = pingApi;
