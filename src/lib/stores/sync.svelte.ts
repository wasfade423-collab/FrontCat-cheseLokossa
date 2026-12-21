import { enqueue, listQueue, subscribeQueue, syncAll } from '#lib/offline/queue';
import { isOnline, subscribeNetwork } from '#lib/offline/network';
import type { SyncItem } from '#lib/api/types';
import { ui } from './ui.svelte';

class SyncStore {
	pending = $state(0);
	online = $state(true);
	syncing = $state(false);
	lastConfirmed = $state(false);
	#unsub: (() => void) | null = null;
	#unsubQueue: (() => void) | null = null;

	init() {
		this.#unsub?.();
		this.#unsubQueue?.();
		this.online = isOnline();
		this.#unsub = subscribeNetwork((o) => {
			const wasOffline = !this.online;
			this.online = o;
			if (o && wasOffline) void this.sync();
		});
		this.#unsubQueue = subscribeQueue(() => {
			void this.refresh();
		});
		void this.refresh().then(() => { if (this.online && this.pending > 0) void this.sync(); });
	}

	async refresh() {
		const q = await listQueue();
		this.pending = q.length;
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

	async sync() {
		if (this.syncing) return;
		this.syncing = true;
		try {
			const res = await syncAll();
			await this.refresh();
			this.lastConfirmed = res.synced > 0 && this.pending === 0;
			if (this.lastConfirmed) ui.toast(`${res.synced} saisie(s) synchronisée(s)`, 'success');
			else if (this.pending > 0) ui.toast('En attente de synchronisation', 'warning');
			if (res.failed > 0) ui.toast(`${res.failed} saisie(s) en erreur`, 'error');
		} catch {
			this.lastConfirmed = false;
			await this.refresh();
			ui.toast('En attente de synchronisation', 'warning');
		} finally {
			this.syncing = false;
			await this.refresh();
		}
	}
}

export const syncStore = new SyncStore();
/** Alias used by some call sites. */
export const sync = syncStore;
