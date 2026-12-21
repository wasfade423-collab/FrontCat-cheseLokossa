import { get, set } from 'idb-keyval';
import { api, type SyncItem } from '#lib/api';

const QUEUE_KEY = 'catechese-offline-queue';

export interface QueueItem extends SyncItem {
	error?: string;
}

async function read(): Promise<QueueItem[]> {
	return (await get<QueueItem[]>(QUEUE_KEY)) || [];
}

async function write(items: QueueItem[]) {
	await set(QUEUE_KEY, items);
}

export async function enqueue(item: Omit<QueueItem, 'client_id' | 'created_at'> & { client_id?: string }) {
	const items = await read();
	const client_id = item.client_id || crypto.randomUUID();
	const existing = items.find((row) => row.client_id === client_id);
	if (existing) return existing;
	const row: QueueItem = {
		client_id,
		type: item.type,
		payload: item.payload,
		created_at: new Date().toISOString()
	};
	items.push(row);
	await write(items);
	return row;
}

export async function listQueue() {
	return read();
}

/** Alias for listQueue */
export const list = listQueue;

export async function removeFromQueue(clientId: string) {
	const items = (await read()).filter((i) => i.client_id !== clientId);
	await write(items);
}

/** Alias for removeFromQueue */
export const remove = removeFromQueue;

export async function syncAll() {
	const items = await read();
	if (!items.length) return { synced: 0, failed: 0 };
	const { results } = await api.sync(items);
	const failedIds = new Set(results.filter((r) => !r.ok).map((r) => r.client_id));
	const remaining: QueueItem[] = [];
	for (const item of items) {
		const r = results.find((x) => x.client_id === item.client_id);
		if (!r?.ok) {
			remaining.push({ ...item, error: r?.error || 'Échec' });
		}
	}
	await write(remaining);
	return { synced: items.length - remaining.length, failed: remaining.length, failedIds };
}
