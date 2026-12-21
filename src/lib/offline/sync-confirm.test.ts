import { del } from 'idb-keyval';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '#lib/api';
import { realApi } from '#lib/api/real';
import { persistThenSync } from './save';
import { listQueue } from './queue';

describe('Étape 2 — confirmation honnête de synchronisation', () => {
	beforeEach(async () => {
		await del('catechese-offline-queue');
		vi.spyOn(api, 'sync').mockImplementation((items) => realApi.sync(items));
	});

	afterEach(() => {
		vi.restoreAllMocks();
		vi.unstubAllGlobals();
	});

	it('portail captif HTML 200 : erreur, file conservée, pas de faux succès', async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn().mockResolvedValue(
				new Response('<html>Portail captif — rechargez</html>', {
					status: 200,
					headers: { 'Content-Type': 'text/html' }
				})
			)
		);

		const { item, synced } = await persistThenSync('attendance', {
			session_id: 1,
			items: [{ enrollment_id: 1, statut: 'present', motif: null }]
		});

		expect(synced).toBe(false);
		const queue = await listQueue();
		expect(queue).toHaveLength(1);
		expect(queue[0]?.client_id).toBe(item.client_id);
	});

	it('JSON ok:true : élément retiré de la file et marqué synchronisé', async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn().mockImplementation(async (_url: string, init?: RequestInit) => {
				const body = JSON.parse(String(init?.body ?? '{}')) as {
					items: { client_id: string }[];
				};
				return new Response(
					JSON.stringify({
						results: body.items.map((row) => ({ client_id: row.client_id, ok: true }))
					}),
					{ status: 200, headers: { 'Content-Type': 'application/json' } }
				);
			})
		);

		const { item, synced } = await persistThenSync('grade', {
			evaluation_id: 1,
			class_id: 1,
			items: [{ enrollment_id: 1, note: 14, absent: false }]
		});

		expect(synced).toBe(true);
		const queue = await listQueue();
		expect(queue.find((row) => row.client_id === item.client_id)).toBeUndefined();
	});
});
