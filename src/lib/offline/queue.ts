import { get, set } from 'idb-keyval';
import { api, ApiClientError, InvalidResponseError, type SyncItem, type SyncResult } from '#lib/api';
import { shouldDeferSync } from './network';

const QUEUE_KEY = 'catechese-offline-queue';
const QUEUE_LOCK = 'catechese-offline-queue';
const SYNC_LOCK = 'catechese-offline-sync';
const CHANNEL_NAME = 'catechese-queue';

export type QueueItemStatus = 'pending' | 'validation_error';

export interface QueueItem extends SyncItem {
	error?: string;
	status?: QueueItemStatus;
	errorDetails?: Record<string, string[]>;
	href?: string;
	user_id?: number;
}

let readCurrentUserId: () => number | null = () => null;

export function bindQueueUser(getter: () => number | null): void {
	readCurrentUserId = getter;
}

export function currentQueueUserId(): number | null {
	return readCurrentUserId();
}

export function belongsToCurrentUser(item: QueueItem, userId = readCurrentUserId()): boolean {
	if (userId == null) return item.user_id == null;
	return item.user_id === userId;
}

export function isValidationError(item: QueueItem): boolean {
	return item.status === 'validation_error';
}

export function isRetryable(item: QueueItem): boolean {
	return !isValidationError(item);
}

export function queueTargetKey(item: Pick<QueueItem, 'type' | 'payload'>): string {
	const payload = item.payload as Record<string, unknown>;
	if (item.type === 'attendance') return `attendance:${payload.session_id}`;
	if (item.type === 'grade') return `grade:${payload.evaluation_id}:${payload.class_id}`;
	if (item.type === 'evenement_presence') {
		return `evenement:${payload.evenement_id}:${payload.class_id}`;
	}
	if (item.type === 'repetition_presence') return `repetition:${payload.repetition_id}`;
	return `${item.type}`;
}

export function queueItemHref(item: QueueItem): string {
	if (item.href) return item.href;
	const payload = item.payload as Record<string, unknown>;
	if (item.type === 'attendance') return `/app/presences/${payload.session_id}`;
	if (item.type === 'grade') return `/app/notes?evaluation_id=${payload.evaluation_id}`;
	if (item.type === 'evenement_presence') return `/app/evenements/${payload.evenement_id}/presences`;
	if (item.type === 'repetition_presence') return '/app/mes-mouvements';
	return '/app/sync';
}

function isValidationResult(result: SyncResult['results'][number] | undefined): boolean {
	if (!result) return false;
	return result.status === 422 || result.code === 'validation_error';
}

type QueueListener = () => void;

const listeners = new Set<QueueListener>();
let memoryQueueLock: Promise<void> = Promise.resolve();
let memorySyncLock: Promise<void> = Promise.resolve();
let channel: BroadcastChannel | null = null;

function getChannel(): BroadcastChannel | null {
	if (typeof BroadcastChannel === 'undefined') return null;
	if (!channel) {
		channel = new BroadcastChannel(CHANNEL_NAME);
		channel.addEventListener('message', () => {
			for (const listener of listeners) listener();
		});
	}
	return channel;
}

function notifyQueueChanged(): void {
	for (const listener of listeners) listener();
	try {
		getChannel()?.postMessage({ type: 'changed' });
	} catch {
		/* BroadcastChannel indisponible */
	}
}

export function subscribeQueue(listener: QueueListener): () => void {
	listeners.add(listener);
	getChannel();
	return () => listeners.delete(listener);
}

async function withMemoryLock(kind: 'queue' | 'sync', fn: () => Promise<void> | void): Promise<void> {
	const previous = kind === 'queue' ? memoryQueueLock : memorySyncLock;
	let release: () => void = () => {};
	const current = new Promise<void>((resolve) => {
		release = resolve;
	});
	if (kind === 'queue') memoryQueueLock = previous.then(() => current);
	else memorySyncLock = previous.then(() => current);
	await previous;
	try {
		await fn();
	} finally {
		release();
	}
}

async function withLock<T>(kind: 'queue' | 'sync', fn: () => Promise<T>): Promise<T> {
	const name = kind === 'queue' ? QUEUE_LOCK : SYNC_LOCK;
	const locks = typeof navigator !== 'undefined' ? navigator.locks : undefined;
	if (locks?.request) {
		return locks.request(name, fn);
	}

	let result!: T;
	await withMemoryLock(kind, async () => {
		result = await fn();
	});
	return result;
}

async function read(): Promise<QueueItem[]> {
	return (await get<QueueItem[]>(QUEUE_KEY)) || [];
}

async function write(items: QueueItem[]) {
	await set(QUEUE_KEY, items);
}

export async function enqueue(
	item: Omit<QueueItem, 'client_id' | 'created_at'> & { client_id?: string }
) {
	return withLock('queue', async () => {
		const items = await read();
		const client_id = item.client_id || crypto.randomUUID();
		const existing = items.find((row) => row.client_id === client_id);
		if (existing) return existing;
		const target = queueTargetKey(item);
		const kept = items.filter(
			(row) => !(isValidationError(row) && queueTargetKey(row) === target)
		);
		const row: QueueItem = {
			client_id,
			type: item.type,
			payload: item.payload,
			created_at: new Date().toISOString(),
			status: 'pending',
			href: item.href,
			user_id: item.user_id ?? readCurrentUserId() ?? undefined
		};
		kept.push(row);
		await write(kept);
		notifyQueueChanged();
		return row;
	});
}

export async function listQueue() {
	return read();
}

export async function listQueueForCurrentUser() {
	return (await read()).filter((item) => belongsToCurrentUser(item));
}

/** Alias for listQueue */
export const list = listQueue;

export async function removeFromQueue(clientId: string) {
	await withLock('queue', async () => {
		const items = (await read()).filter((i) => i.client_id !== clientId);
		await write(items);
		notifyQueueChanged();
	});
}

/** Alias for removeFromQueue */
export const remove = removeFromQueue;

export async function updateQueueItem(clientId: string, patch: Partial<QueueItem>) {
	await withLock('queue', async () => {
		const items = await read();
		const next = items.map((item) => (item.client_id === clientId ? { ...item, ...patch } : item));
		await write(next);
		notifyQueueChanged();
	});
}

function assertSyncResult(payload: unknown): SyncResult {
	if (!payload || typeof payload !== 'object') {
		throw new InvalidResponseError('Réponse de synchronisation invalide');
	}
	const results = (payload as SyncResult).results;
	if (!Array.isArray(results)) {
		throw new InvalidResponseError('Réponse de synchronisation invalide');
	}
	return payload as SyncResult;
}

async function markBatchValidationError(
	batch: QueueItem[],
	message: string,
	details?: Record<string, string[]>
) {
	const ids = new Set(batch.map((item) => item.client_id));
	return withLock('queue', async () => {
		const current = await read();
		const remaining = current.map((item) =>
			ids.has(item.client_id)
				? {
						...item,
						status: 'validation_error' as const,
						error: message,
						errorDetails: details
					}
				: item
		);
		await write(remaining);
		notifyQueueChanged();
		return {
			synced: 0,
			failed: batch.length,
			failedIds: ids
		};
	});
}

export async function syncAll() {
	return withLock('sync', async () => {
		if (await shouldDeferSync()) {
			return { synced: 0, failed: 0 };
		}
		const batch = (await withLock('queue', () => read())).filter(
			(item) => isRetryable(item) && belongsToCurrentUser(item)
		);
		if (!batch.length) return { synced: 0, failed: 0 };

		let payload: SyncResult;
		try {
			payload = assertSyncResult(await api.sync(batch));
		} catch (err) {
			if (err instanceof ApiClientError && err.status === 422) {
				return markBatchValidationError(batch, err.message, err.errors);
			}
			// 429 : laisser remonter pour un backoff, sans marquer la file en erreur de validation.
			throw err;
		}

		const results = payload.results;
		const processedIds = new Set(batch.map((item) => item.client_id));
		const okIds = new Set(results.filter((r) => r.ok === true).map((r) => r.client_id));
		const failedIds = new Set(results.filter((r) => r.ok !== true).map((r) => r.client_id));

		return withLock('queue', async () => {
			const current = await read();
			const remaining: QueueItem[] = [];
			let synced = 0;
			let failed = 0;

			for (const item of current) {
				if (!processedIds.has(item.client_id)) {
					remaining.push(item);
					continue;
				}
				if (okIds.has(item.client_id)) {
					synced += 1;
					continue;
				}
				failed += 1;
				const result = results.find((r) => r.client_id === item.client_id);
				if (isValidationResult(result)) {
					remaining.push({
						...item,
						status: 'validation_error',
						error: result?.error || 'Données invalides',
						errorDetails: result?.details
					});
				} else {
					remaining.push({
						...item,
						status: 'pending',
						error: result?.error || 'Échec'
					});
				}
			}

			await write(remaining);
			notifyQueueChanged();
			return { synced, failed, failedIds };
		});
	});
}
