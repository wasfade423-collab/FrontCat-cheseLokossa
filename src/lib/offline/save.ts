import type { SyncItem } from '#lib/api/types';
import { currentQueueUserId, enqueue, listQueue, syncAll, type QueueItem } from './queue';

export interface PersistResult {
	item: QueueItem;
	synced: boolean;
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

	let synced = false;
	try {
		const result = await syncAll();
		const remaining = await listQueue();
		synced =
			result.synced > 0 && !remaining.some((row) => row.client_id === item.client_id);
	} catch {
		synced = false;
	}

	return { item, synced };
}
