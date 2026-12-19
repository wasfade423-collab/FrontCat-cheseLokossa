import { enqueue, listQueue, syncAll } from '#lib/offline/queue';
import { isOnline, subscribeNetwork } from '#lib/offline/network';
import type { SyncItem } from '#lib/api/types';
import { ui } from './ui.svelte';

class SyncStore {
	pending = $state(0);
	online = $state(true);
	syncing = $state(false);
	#unsub: (() => void) | null = null;

	init() {
		this.#unsub?.();
		this.online = isOnline();
		this.#unsub = subscribeNetwork((o) => {
			const wasOffline = !this.online;
			this.online = o;
			if (o && wasOffline) void this.sync();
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
		if (this.online) void this.sync();
		return item;
	}

	/** Wrapper: queue grade payload for offline sync. */
	async enqueueGrade(payload: SyncItem['payload'], clientId?: string) {
		const item = await enqueue({ type: 'grade', payload, client_id: clientId });
		await this.refresh();
		if (this.online) void this.sync();
		return item;
	}

	async sync() {
		if (!this.online || this.syncing) return;
		this.syncing = true;
		try {
			const res = await syncAll();
			await this.refresh();
			if (res.synced > 0) ui.toast(`${res.synced} saisie(s) synchronisée(s)`, 'success');
			if (res.failed > 0) ui.toast(`${res.failed} saisie(s) en erreur`, 'error');
		} catch {
			ui.toast('Synchronisation impossible', 'error');
		} finally {
			this.syncing = false;
			await this.refresh();
		}
	}
}

export const syncStore = new SyncStore();
/** Alias used by some call sites. */
export const sync = syncStore;
