import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { del } from 'idb-keyval';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '#lib/api';
import { mockApi, setMockToken } from '#lib/api/mock/mockApi';
import { getDb, resetDb } from '#lib/api/mock/db';
import { realApi } from '#lib/api/real';
import { persistThenSync } from './save';
import { enqueue, listQueue } from './queue';

const root = join(dirname(fileURLToPath(import.meta.url)), '../../routes/app');

const SCREEN_FILES = [
	'presences/[id]/+page.svelte',
	'notes/+page.svelte',
	'evenements/[id]/presences/+page.svelte',
	'mes-mouvements/[id]/repetitions/[rid]/+page.svelte'
];

async function loginCatechiste() {
	await resetDb();
	const res = await mockApi.login('catechiste1', 'Demo1234');
	setMockToken(res.token);
	if (res.user.class_id) {
		getDb().validations = getDb().validations.filter(
			(v) => !(v.scope === 'classe' && v.id === res.user.class_id)
		);
	}
	return res.user;
}

describe('Étape 1 — saisie IndexedDB + client_id', () => {
	beforeEach(async () => {
		await del('catechese-offline-queue');
		Object.defineProperty(navigator, 'onLine', { configurable: true, value: true });
	});

	afterEach(() => {
		vi.restoreAllMocks();
		setMockToken(null);
	});

	it('les 4 écrans persistent via persistThenSync, sans envoi direct', () => {
		for (const rel of SCREEN_FILES) {
			const source = readFileSync(join(root, rel), 'utf8');
			expect(source).toContain('persistThenSync');
			expect(source).toContain("pendingLabel = 'En attente de synchronisation'");
			expect(source).not.toContain('syncStore.online');
			expect(source).not.toMatch(/api\.put(SessionAttendances|EvaluationGrades|EvenementPresences|RepetitionPresences)/);
		}
	});

	it('conserve la saisie en IndexedDB avec client_id si fetch échoue alors que navigator.onLine est true', async () => {
		vi.spyOn(api, 'sync').mockRejectedValue(new TypeError('Failed to fetch'));
		vi.stubGlobal(
			'fetch',
			vi.fn().mockRejectedValue(new TypeError('Failed to fetch'))
		);

		expect(navigator.onLine).toBe(true);

		const { item, synced } = await persistThenSync('attendance', {
			session_id: 1,
			items: [{ enrollment_id: 1, statut: 'present', motif: null }]
		});

		expect(synced).toBe(false);
		expect(item.client_id).toMatch(
			/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
		);

		const queue = await listQueue();
		expect(queue).toHaveLength(1);
		expect(queue[0]?.client_id).toBe(item.client_id);
		expect(queue[0]?.type).toBe('attendance');
	});

	it('déduplique un client_id déjà traité dans mockApi.sync (idempotent)', async () => {
		const user = await loginCatechiste();
		const sessions = await mockApi.getSessions({ class_id: user.class_id ?? undefined });
		const session = sessions[0];
		expect(session).toBeTruthy();
		const enrollments = await mockApi.getEnrollments({
			class_id: user.class_id ?? undefined,
			year_id: 2
		});
		const items = enrollments.data.map((e) => ({
			enrollment_id: e.id,
			statut: 'present' as const,
			motif: null
		}));
		const client_id = crypto.randomUUID();
		const payload = {
			client_id,
			type: 'attendance' as const,
			payload: { session_id: session!.id, items },
			created_at: new Date().toISOString()
		};

		const first = await mockApi.sync([payload]);
		expect(first.results[0]).toEqual({ client_id, ok: true });

		const second = await mockApi.sync([payload]);
		expect(second.results[0]).toEqual({ client_id, ok: true });
	});

	it('refuse un doublon de client_id déjà présent dans la file', async () => {
		const client_id = crypto.randomUUID();
		const first = await enqueue({
			client_id,
			type: 'grade',
			payload: { evaluation_id: 1, class_id: 1, items: [] }
		});
		const second = await enqueue({
			client_id,
			type: 'grade',
			payload: { evaluation_id: 1, class_id: 1, items: [{ enrollment_id: 1, note: 12, absent: false }] }
		});
		expect(second.client_id).toBe(first.client_id);
		expect(await listQueue()).toHaveLength(1);
	});

	it('envoie bien client_id au backend réel', async () => {
		const fetchMock = vi.fn().mockResolvedValue(
			new Response(JSON.stringify({ results: [{ client_id: 'cid-1', ok: true }] }), {
				status: 200,
				headers: { 'Content-Type': 'application/json' }
			})
		);
		vi.stubGlobal('fetch', fetchMock);

		const client_id = 'cid-1';
		await realApi.sync([
			{
				client_id,
				type: 'attendance',
				payload: { session_id: 1, items: [] },
				created_at: new Date().toISOString()
			}
		]);

		expect(fetchMock).toHaveBeenCalled();
		const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
		const body = JSON.parse(String(init.body)) as { items: { client_id: string }[] };
		expect(body.items[0]?.client_id).toBe(client_id);
	});
});
