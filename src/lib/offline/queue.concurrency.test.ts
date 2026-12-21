import { del } from 'idb-keyval';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '#lib/api';
import { enqueue, listQueue, syncAll } from './queue';

describe('Étape 4 — concurrence de la file', () => {
	beforeEach(async () => {
		await del('catechese-offline-queue');
	});

	afterEach(() => {
		vi.restoreAllMocks();
	});

	it("n'écrase jamais un enqueue arrivé pendant un syncAll lent", async () => {
		await enqueue({
			client_id: 'batch-1',
			type: 'attendance',
			payload: { session_id: 1, items: [] }
		});

		let release!: () => void;
		const gate = new Promise<void>((resolve) => {
			release = resolve;
		});

		vi.spyOn(api, 'sync').mockImplementation(async (items) => {
			await gate;
			return {
				results: items.map((item) => ({ client_id: item.client_id, ok: true }))
			};
		});

		const syncing = syncAll();
		await vi.waitFor(() => {
			expect(api.sync).toHaveBeenCalled();
		});

		const late = await enqueue({
			client_id: 'late-1',
			type: 'grade',
			payload: { evaluation_id: 1, class_id: 1, items: [] }
		});

		release();
		await syncing;

		const queue = await listQueue();
		expect(queue.map((item) => item.client_id)).toEqual([late.client_id]);
	});

	it('sérialise deux syncAll concurrents sans double envoi simultané', async () => {
		await enqueue({
			client_id: 'only-1',
			type: 'attendance',
			payload: { session_id: 1, items: [] }
		});

		let inFlight = 0;
		let maxInFlight = 0;
		let calls = 0;

		vi.spyOn(api, 'sync').mockImplementation(async (items) => {
			calls += 1;
			inFlight += 1;
			maxInFlight = Math.max(maxInFlight, inFlight);
			await new Promise((resolve) => setTimeout(resolve, 40));
			inFlight -= 1;
			return {
				results: items.map((item) => ({ client_id: item.client_id, ok: true }))
			};
		});

		await Promise.all([syncAll(), syncAll()]);

		expect(maxInFlight).toBe(1);
		expect(calls).toBe(1);
		expect(await listQueue()).toHaveLength(0);
	});
});
