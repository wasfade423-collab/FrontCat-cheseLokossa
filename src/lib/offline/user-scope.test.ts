import { del } from 'idb-keyval';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '#lib/api';
import { bindQueueUser, enqueue, listQueue, syncAll } from './queue';
import {
	mergePendingAttendances,
	mergePendingGrades,
	pendingBadge
} from './pending';

describe('Étape 7 — cloisonnement user_id et fusion locale', () => {
	beforeEach(async () => {
		await del('catechese-offline-queue');
		bindQueueUser(() => null);
	});

	afterEach(() => {
		vi.restoreAllMocks();
		bindQueueUser(() => null);
	});

	it("n'envoie ni ne supprime la saisie de A quand B synchronise", async () => {
		bindQueueUser(() => 1);
		await enqueue({
			client_id: 'user-a-1',
			type: 'attendance',
			payload: { session_id: 1, items: [{ enrollment_id: 1, statut: 'absent', motif: null }] },
			user_id: 1
		});

		const syncSpy = vi.spyOn(api, 'sync').mockImplementation(async (items) => ({
			results: items.map((item) => ({ client_id: item.client_id, ok: true }))
		}));

		bindQueueUser(() => 2);
		await enqueue({
			client_id: 'user-b-1',
			type: 'grade',
			payload: { evaluation_id: 1, class_id: 1, items: [] },
			user_id: 2
		});

		await syncAll();

		expect(syncSpy).toHaveBeenCalledTimes(1);
		const sent = syncSpy.mock.calls[0]?.[0] ?? [];
		expect(sent.map((item) => item.client_id)).toEqual(['user-b-1']);

		const remaining = await listQueue();
		expect(remaining.map((item) => item.client_id)).toEqual(['user-a-1']);
		expect(remaining[0]?.user_id).toBe(1);

		bindQueueUser(() => 1);
		await syncAll();
		expect(syncSpy).toHaveBeenCalledTimes(2);
		expect(syncSpy.mock.calls[1]?.[0]?.map((item) => item.client_id)).toEqual(['user-a-1']);
		expect(await listQueue()).toHaveLength(0);
	});

	it('fusionne les saisies en attente de l’utilisateur courant', () => {
		const queue = [
			{
				client_id: 'p1',
				type: 'attendance' as const,
				payload: {
					session_id: 7,
					items: [{ enrollment_id: 10, statut: 'absent' as const, motif: null }]
				},
				created_at: '2026-01-01T00:00:00.000Z',
				user_id: 1,
				status: 'pending' as const
			},
			{
				client_id: 'p2',
				type: 'attendance' as const,
				payload: {
					session_id: 7,
					items: [{ enrollment_id: 10, statut: 'present' as const, motif: null }]
				},
				created_at: '2026-01-02T00:00:00.000Z',
				user_id: 2,
				status: 'pending' as const
			}
		];

		const merged = mergePendingAttendances(
			[{ enrollment_id: 10, statut: 'present', motif: null }],
			queue,
			1,
			7
		);
		expect(merged.items[0]?.statut).toBe('absent');
		expect(merged.pending?.client_id).toBe('p1');
		expect(pendingBadge(merged.pending!)).toBe('En attente de synchronisation');

		const grades = mergePendingGrades(
			[{ enrollment_id: 10, note: 8, absent: false }],
			[
				{
					client_id: 'g1',
					type: 'grade',
					payload: {
						evaluation_id: 3,
						class_id: 4,
						items: [{ enrollment_id: 10, note: 15, absent: false }]
					},
					created_at: '2026-01-01T00:00:00.000Z',
					user_id: 1,
					status: 'validation_error'
				}
			],
			1,
			3,
			4
		);
		expect(grades.items[0]?.note).toBe(15);
		expect(pendingBadge(grades.pending!)).toBe('À corriger (422)');
	});
});
