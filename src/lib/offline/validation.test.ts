import { del } from 'idb-keyval';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api, ApiClientError } from '#lib/api';
import { enqueue, listQueue, removeFromQueue, syncAll } from './queue';

describe('Étape 6 — erreurs 422 hors boucle de retry', () => {
	beforeEach(async () => {
		await del('catechese-offline-queue');
	});

	afterEach(() => {
		vi.restoreAllMocks();
	});

	it('passe un élément 422 en validation_error et ne le renvoie plus', async () => {
		await enqueue({
			client_id: 'bad-1',
			type: 'attendance',
			payload: { session_id: 9, items: [] }
		});

		const syncSpy = vi.spyOn(api, 'sync').mockResolvedValue({
			results: [
				{
					client_id: 'bad-1',
					ok: false,
					status: 422,
					code: 'validation_error',
					error: 'Motif requis'
				}
			]
		});

		await syncAll();
		const afterFirst = await listQueue();
		expect(afterFirst).toHaveLength(1);
		expect(afterFirst[0]?.status).toBe('validation_error');
		expect(afterFirst[0]?.error).toBe('Motif requis');

		await syncAll();
		expect(syncSpy).toHaveBeenCalledTimes(1);
		expect(await listQueue()).toHaveLength(1);
	});

	it('sort aussi un 422 HTTP global de la boucle', async () => {
		await enqueue({
			client_id: 'bad-http',
			type: 'grade',
			payload: { evaluation_id: 1, class_id: 1, items: [] }
		});
		vi.spyOn(api, 'sync').mockRejectedValue(new ApiClientError(422, 'Données invalides'));

		await syncAll();
		const queue = await listQueue();
		expect(queue[0]?.status).toBe('validation_error');
	});

	it('peut être supprimé ou remplacé après correction', async () => {
		await enqueue({
			client_id: 'bad-2',
			type: 'grade',
			payload: { evaluation_id: 4, class_id: 2, items: [] }
		});
		vi.spyOn(api, 'sync').mockImplementation(async (items) => ({
			results: items.map((item) => ({
				client_id: item.client_id,
				ok: false,
				status: 422,
				code: 'validation_error',
				error: 'Note hors intervalle 0–20'
			}))
		}));
		await syncAll();

		await removeFromQueue('bad-2');
		expect(await listQueue()).toHaveLength(0);

		await enqueue({
			client_id: 'bad-3',
			type: 'grade',
			payload: { evaluation_id: 4, class_id: 2, items: [] }
		});
		await syncAll();
		expect((await listQueue())[0]?.status).toBe('validation_error');

		const replacement = await enqueue({
			client_id: 'fixed-3',
			type: 'grade',
			payload: {
				evaluation_id: 4,
				class_id: 2,
				items: [{ enrollment_id: 1, note: 12, absent: false }]
			}
		});
		const queue = await listQueue();
		expect(queue.map((item) => item.client_id)).toEqual([replacement.client_id]);
		expect(queue[0]?.status).toBe('pending');
	});
});
