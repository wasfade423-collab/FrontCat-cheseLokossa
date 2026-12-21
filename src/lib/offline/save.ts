import type { SyncItem } from '#lib/api/types';
import { isOnline, shouldDeferSync } from './network';
import { currentQueueUserId, enqueue, listQueue, syncAll, type QueueItem } from './queue';

export interface PersistResult {
	item: QueueItem;
	synced: boolean;
}

async function refreshSyncUi(options?: { scheduleRetry?: boolean; online?: boolean }) {
	const { syncStore } = await import('#lib/stores/sync.svelte');
	syncStore.online = options?.online ?? isOnline();
	await syncStore.refresh();
	if (options?.scheduleRetry) syncStore.scheduleRetry();
}

/**
 * Enregistre d'abord la saisie dans IndexedDB avec un client_id unique,
 * puis déclenche la synchronisation. La saisie n'est jamais envoyée
 * directement au réseau avant d'être persistée localement.
 */
export async function persistThenSync(
	type: SyncItem['type'],
	payload: SyncItem['payload'],
	href?: string
): Promise<PersistResult> {
	const item = await enqueue({
		type,
		payload,
		client_id: crypto.randomUUID(),
		href,
		user_id: currentQueueUserId() ?? undefined
	});

	if (await shouldDeferSync()) {
		await refreshSyncUi({ scheduleRetry: true, online: false });
		return { item, synced: false };
	}

	let synced = false;
	try {
		const result = await syncAll();
		const remaining = await listQueue();
		synced =
			result.synced > 0 && !remaining.some((row) => row.client_id === item.client_id);
	} catch {
		synced = false;
	}

	await refreshSyncUi();
	return { item, synced };
}
