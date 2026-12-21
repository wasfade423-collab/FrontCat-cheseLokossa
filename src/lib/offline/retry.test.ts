import { del } from 'idb-keyval';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '#lib/api';
import { apiRequest, setRequestTimeoutMs } from '#lib/api/client';
import { realApi } from '#lib/api/real';
import { enqueue, listQueue } from './queue';
import { pingApi } from './network';
import { persistThenSync } from './save';
import { setSyncBackoffMs, SYNC_BACKOFF_MS, syncStore } from '#lib/stores/sync.svelte';
import { auth } from '#lib/stores/auth.svelte';

function hangingFetch() {
	return vi.fn((_url: string, init?: RequestInit) => {
		return new Promise<Response>((_resolve, reject) => {
			init?.signal?.addEventListener('abort', () => {
				reject(new DOMException('The operation was aborted', 'AbortError'));
			});
		});
	});
}

describe('Étape 5 — timeout et reprise automatique', () => {
	beforeEach(async () => {
		vi.useRealTimers();
		await del('catechese-offline-queue');
		syncStore.syncing = false;
		syncStore.pending = 0;
		syncStore.resetBackoff();
		setRequestTimeoutMs(12_000);
		setSyncBackoffMs([...SYNC_BACKOFF_MS]);
	});

	afterEach(() => {
		vi.useRealTimers();
		vi.restoreAllMocks();
		vi.unstubAllGlobals();
		setRequestTimeoutMs(12_000);
		setSyncBackoffMs([...SYNC_BACKOFF_MS]);
		syncStore.resetBackoff();
		syncStore.syncing = false;
		Object.defineProperty(navigator, 'onLine', { configurable: true, value: true });
	});

	it('apiRequest expire via AbortController avec fake timers', async () => {
		vi.useFakeTimers();
		vi.stubGlobal('fetch', hangingFetch());
		const request = apiRequest('/sync', { method: 'POST', body: { items: [] } });
		const assertion = expect(request).rejects.toThrow(/Délai/);
		await vi.advanceTimersByTimeAsync(12_000);
		await assertion;
	});

	it('le timeout AbortController libère syncing et conserve la file', async () => {
		setRequestTimeoutMs(40);
		vi.spyOn(api, 'sync').mockImplementation((items) => realApi.sync(items));
		vi.stubGlobal('fetch', hangingFetch());

		await enqueue({
			client_id: 'timeout-1',
			type: 'attendance',
			payload: { session_id: 1, items: [] }
		});

		const pending = syncStore.sync();
		await vi.waitFor(() => {
			expect(syncStore.syncing).toBe(true);
		});
		await pending;

		expect(syncStore.syncing).toBe(false);
		expect(await listQueue()).toHaveLength(1);
	});

	it('pingApi renvoie false si fetch échoue', async () => {
		vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
		await expect(pingApi()).resolves.toBe(false);
	});

	it('pingApi renvoie false si le statut n’est pas OK', async () => {
		vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('nope', { status: 503 })));
		await expect(pingApi()).resolves.toBe(false);
	});

	it('pingApi n’utilise jamais navigator.onLine et appelle /health sans cache', async () => {
		Object.defineProperty(navigator, 'onLine', { configurable: true, value: false });
		const fetchMock = vi.fn().mockResolvedValue(new Response('{}', { status: 200 }));
		vi.stubGlobal('fetch', fetchMock);
		await expect(pingApi()).resolves.toBe(true);
		expect(fetchMock).toHaveBeenCalled();
		const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
		expect(url).toContain('/health');
		expect(init.cache).toBe('no-store');
	});

	it('augmente le backoff avec fake timers puis reprend sur visibilitychange', async () => {
		vi.useFakeTimers();
		syncStore.pending = 1;
		syncStore.retryable = 1;
		const syncSpy = vi.spyOn(syncStore, 'sync').mockResolvedValue();

		syncStore.scheduleRetry();
		await vi.advanceTimersByTimeAsync(SYNC_BACKOFF_MS[0]);
		expect(syncSpy).toHaveBeenCalledTimes(1);

		syncStore.scheduleRetry();
		await vi.advanceTimersByTimeAsync(SYNC_BACKOFF_MS[1]);
		expect(syncSpy).toHaveBeenCalledTimes(2);

		syncStore.scheduleRetry();
		await vi.advanceTimersByTimeAsync(SYNC_BACKOFF_MS[2]);
		expect(syncSpy).toHaveBeenCalledTimes(3);

		syncSpy.mockRestore();
		vi.useRealTimers();

		await enqueue({
			client_id: 'retry-1',
			type: 'grade',
			payload: { evaluation_id: 1, class_id: 1, items: [] }
		});
		await syncStore.refresh();
		const apiSync = vi.spyOn(api, 'sync').mockRejectedValue(new TypeError('Failed to fetch'));
		syncStore.bindResumeEvents();
		Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' });
		document.dispatchEvent(new Event('visibilitychange'));
		await vi.waitFor(() => {
			expect(apiSync).toHaveBeenCalled();
		});
	});

	it('reprend la synchronisation après reconnexion suite à un 401', async () => {
		await enqueue({
			client_id: 'relogin-1',
			type: 'attendance',
			payload: { session_id: 1, items: [] },
			user_id: 3
		});
		const syncSpy = vi.spyOn(api, 'sync').mockResolvedValue({
			results: [{ client_id: 'relogin-1', ok: true }]
		});
		vi.spyOn(api, 'login').mockResolvedValue({
			token: 'tok',
			user: {
				id: 3,
				nom: 'Kossi',
				prenoms: 'Afi',
				identifiant: 'catechiste1',
				role: 'catechiste'
			}
		});

		await auth.login('catechiste1', 'Demo1234');
		await vi.waitFor(() => {
			expect(syncSpy).toHaveBeenCalled();
		});
	});

	it('persistThenSync conserve la file si le POST expire', async () => {
		setRequestTimeoutMs(40);
		vi.spyOn(api, 'sync').mockImplementation((items) => realApi.sync(items));
		vi.stubGlobal('fetch', hangingFetch());

		const result = await persistThenSync('attendance', {
			session_id: 1,
			items: [{ enrollment_id: 1, statut: 'present', motif: null }]
		});
		expect(result.synced).toBe(false);
		expect(await listQueue()).toHaveLength(1);
	});
});
