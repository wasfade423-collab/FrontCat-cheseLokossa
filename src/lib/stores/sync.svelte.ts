import {
	bindQueueUser,
	enqueue,
	isRetryable,
	isValidationError,
	listQueueForCurrentUser,
	subscribeQueue,
	syncAll,
	type QueueItem
} from '#lib/offline/queue';
import { auth } from './auth.svelte';
import { isOnline, pingApi, shouldDeferSync, subscribeNetwork } from '#lib/offline/network';
import { ApiClientError, USE_MOCK } from '#lib/api';
import { RATE_LIMIT_MESSAGE } from '#lib/api/rateLimit';
import type { SyncItem } from '#lib/api/types';
import { ui } from './ui.svelte';

export const SYNC_BACKOFF_MS = [15_000, 30_000, 60_000, 120_000] as const;

let backoffMs: number[] = [...SYNC_BACKOFF_MS];

export function setSyncBackoffMs(delays: number[]): void {
	backoffMs = delays.length ? delays : [...SYNC_BACKOFF_MS];
}

class SyncStore {
	pending = $state(0);
	retryable = $state(0);
	validationErrors = $state<QueueItem[]>([]);
	online = $state(true);
	syncing = $state(false);
	lastConfirmed = $state(false);
	#unsub: (() => void) | null = null;
	#unsubQueue: (() => void) | null = null;
	#retryTimer: ReturnType<typeof setTimeout> | null = null;
	#backoffIndex = 0;
	#resumeBound = false;

	init() {
		this.#unsub?.();
		this.#unsubQueue?.();
		bindQueueUser(() => auth.user?.id ?? null);
		this.online = isOnline();
		this.#unsub = subscribeNetwork((o) => {
			const wasOffline = !this.online;
			this.online = o;
			if (o && wasOffline) {
				this.resetBackoff();
				void this.sync();
			}
		});
		this.#unsubQueue = subscribeQueue(() => {
			void this.refresh();
		});
		this.bindResumeEvents();
		void this.refresh().then(() => {
			if (this.retryable > 0) void this.sync();
		});
	}

	bindResumeEvents() {
		if (this.#resumeBound || typeof window === 'undefined') return;
		this.#resumeBound = true;
		const resume = () => {
			if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
			void this.refresh().then(() => {
				if (this.retryable > 0) void this.sync();
			});
		};
		window.addEventListener('focus', resume);
		document.addEventListener('visibilitychange', resume);
	}

	resetBackoff() {
		this.#backoffIndex = 0;
		if (this.#retryTimer) {
			clearTimeout(this.#retryTimer);
			this.#retryTimer = null;
		}
	}

	scheduleRetry() {
		if (this.#retryTimer || this.retryable <= 0) return;
		const delay = backoffMs[Math.min(this.#backoffIndex, backoffMs.length - 1)]!;
		this.#backoffIndex = Math.min(this.#backoffIndex + 1, backoffMs.length - 1);
		this.#retryTimer = setTimeout(() => {
			this.#retryTimer = null;
			void this.sync();
		}, delay);
	}

	async refresh() {
		const q = await listQueueForCurrentUser();
		this.pending = q.length;
		this.retryable = q.filter(isRetryable).length;
		this.validationErrors = q.filter(isValidationError);
	}

	/** Wrapper: queue attendance payload for offline sync. */
	async enqueueAttendance(payload: SyncItem['payload'], clientId?: string) {
		const item = await enqueue({ type: 'attendance', payload, client_id: clientId });
		await this.refresh();
		void this.sync();
		return item;
	}

	/** Wrapper: queue grade payload for offline sync. */
	async enqueueGrade(payload: SyncItem['payload'], clientId?: string) {
		const item = await enqueue({ type: 'grade', payload, client_id: clientId });
		await this.refresh();
		void this.sync();
		return item;
	}

	async resumeAfterLogin() {
		this.resetBackoff();
		await this.refresh();
		if (this.retryable > 0) await this.sync();
	}

	async sync() {
		if (this.syncing) return;
		this.syncing = true;
		try {
			if (USE_MOCK) {
				if (await shouldDeferSync()) {
					this.online = false;
					await this.refresh();
					this.scheduleRetry();
					return;
				}
				this.online = true;
			} else {
				const reachable = await pingApi();
				this.online = reachable;
				if (!reachable) {
					await this.refresh();
					this.scheduleRetry();
					return;
				}
			}
			const res = await syncAll();
			await this.refresh();
			this.lastConfirmed = res.synced > 0 && this.retryable === 0 && this.validationErrors.length === 0;
			if (this.lastConfirmed) {
				this.resetBackoff();
				ui.toast(`${res.synced} saisie(s) synchronisée(s)`, 'success');
			} else if (this.retryable > 0) {
				ui.toast('En attente de synchronisation', 'warning');
				this.scheduleRetry();
			} else {
				this.resetBackoff();
			}
			if (this.validationErrors.length > 0) {
				ui.toast(`${this.validationErrors.length} saisie(s) à corriger`, 'error');
			} else if (res.failed > 0) {
				ui.toast(`${res.failed} saisie(s) en erreur`, 'error');
			}
		} catch (err) {
			this.lastConfirmed = false;
			await this.refresh();
			if (err instanceof ApiClientError && err.status === 429) {
				ui.toast(err.message || RATE_LIMIT_MESSAGE, 'warning');
			} else {
				ui.toast('En attente de synchronisation', 'warning');
			}
			this.scheduleRetry();
		} finally {
			this.syncing = false;
			await this.refresh();
		}
	}
}

export const syncStore = new SyncStore();
/** Alias used by some call sites. */
export const sync = syncStore;
