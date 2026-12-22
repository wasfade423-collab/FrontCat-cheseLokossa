import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { del } from 'idb-keyval';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api, USE_MOCK } from '#lib/api';
import { mockApi, setMockToken } from '#lib/api/mock/mockApi';
import { getDb, resetDb } from '#lib/api/mock/db';
import { persistThenSync } from './save';
import { setNetworkProbe } from './network';
import { bindQueueUser, listQueue, syncAll } from './queue';
import { syncStore } from '#lib/stores/sync.svelte';
import { auth } from '#lib/stores/auth.svelte';

const TOKEN_KEY = 'catechese-auth-token';
const USER_KEY = 'catechese-auth-user';
const srcRoot = join(dirname(fileURLToPath(import.meta.url)), '../..');

function setOnLine(value: boolean) {
	Object.defineProperty(navigator, 'onLine', { configurable: true, value });
}

async function loginAs(identifiant: string) {
	const res = await mockApi.login(identifiant, 'Demo1234');
	setMockToken(res.token);
	auth.user = res.user;
	auth.token = res.token;
	bindQueueUser(() => auth.user?.id ?? null);
	if (res.user.class_id) {
		getDb().validations = getDb().validations.filter(
			(v) => !(v.scope === 'classe' && v.id === res.user.class_id)
		);
	}
	return res.user;
}

async function attendancePayload(userClassId: number | null | undefined) {
	const sessions = await mockApi.getSessions({ class_id: userClassId ?? undefined });
	const session = sessions[0];
	expect(session).toBeTruthy();
	const enrollments = await mockApi.getEnrollments({
		class_id: userClassId ?? undefined,
		year_id: 2
	});
	return {
		session_id: session!.id,
		items: enrollments.data.map((e) => ({
			enrollment_id: e.id,
			statut: 'absent' as const,
			motif: null
		}))
	};
}

describe('Mode démo — hors-ligne navigateur (mode Avion)', () => {
	beforeEach(async () => {
		await del('catechese-offline-queue');
		await del(TOKEN_KEY);
		await del(USER_KEY);
		await resetDb();
		setOnLine(true);
		bindQueueUser(() => null);
		auth.user = null;
		auth.token = null;
		syncStore.syncing = false;
		syncStore.pending = 0;
		syncStore.retryable = 0;
		syncStore.online = true;
		syncStore.lastConfirmed = false;
		syncStore.resetBackoff();
	});

	afterEach(() => {
		vi.restoreAllMocks();
		setMockToken(null);
		bindQueueUser(() => null);
		auth.user = null;
		auth.token = null;
		syncStore.resetBackoff();
		syncStore.syncing = false;
		setNetworkProbe(null);
		setOnLine(true);
	});

	it('est exécuté avec USE_MOCK=true', () => {
		expect(USE_MOCK).toBe(true);
	});

	it('conserve la saisie hors-ligne, isole les comptes, puis synchronise au retour du réseau', async () => {
		const userA = await loginAs('catechiste1');
		const payload = await attendancePayload(userA.class_id);
		const syncSpy = vi.spyOn(api, 'sync');

		setOnLine(false);
		const { item, synced } = await persistThenSync('attendance', payload, '/app/presences/1');

		expect(synced).toBe(false);
		expect(syncSpy).not.toHaveBeenCalled();
		expect(syncStore.pending).toBe(1);
		expect(syncStore.retryable).toBe(1);
		expect(syncStore.online).toBe(false);

		const queued = await listQueue();
		expect(queued).toHaveLength(1);
		expect(queued[0]?.client_id).toBe(item.client_id);
		expect(queued[0]?.user_id).toBe(userA.id);
		expect(queued[0]?.status).toBe('pending');

		const skipped = await syncAll();
		expect(skipped).toEqual({ synced: 0, failed: 0 });
		expect(await listQueue()).toHaveLength(1);

		await syncStore.sync();
		expect(syncSpy).not.toHaveBeenCalled();
		expect(syncStore.pending).toBe(1);
		expect(await listQueue()).toHaveLength(1);

		const userB = await loginAs('catechiste2');
		expect(userB.id).not.toBe(userA.id);
		await syncStore.refresh();
		expect(syncStore.pending).toBe(0);

		await syncStore.sync();
		expect(syncSpy).not.toHaveBeenCalled();
		expect((await listQueue()).map((row) => row.client_id)).toEqual([item.client_id]);

		setOnLine(true);
		syncStore.online = true;
		await syncStore.sync();
		expect(syncSpy).not.toHaveBeenCalled();
		const afterBOnline = await listQueue();
		expect(afterBOnline).toHaveLength(1);
		expect(afterBOnline[0]?.user_id).toBe(userA.id);
		expect(afterBOnline[0]?.client_id).toBe(item.client_id);

		await loginAs('catechiste1');
		setOnLine(false);
		syncStore.online = false;
		syncStore.init();
		setOnLine(true);
		window.dispatchEvent(new Event('online'));
		await vi.waitFor(async () => {
			expect(await listQueue()).toHaveLength(0);
		});
		expect(syncSpy).toHaveBeenCalled();
		const sent = syncSpy.mock.calls.at(-1)?.[0] ?? [];
		expect(sent.map((row) => row.client_id)).toEqual([item.client_id]);
		await syncStore.refresh();
		expect(syncStore.pending).toBe(0);
	});

	it('garde la saisie en attente si le réseau est injoignable alors que navigator.onLine est true', async () => {
		const userA = await loginAs('catechiste1');
		const payload = await attendancePayload(userA.class_id);
		const syncSpy = vi.spyOn(api, 'sync');
		setOnLine(true);
		setNetworkProbe(async () => false);

		const { synced } = await persistThenSync('attendance', payload, '/app/presences/1');

		expect(synced).toBe(false);
		expect(syncSpy).not.toHaveBeenCalled();
		expect(syncStore.online).toBe(false);
		expect(syncStore.pending).toBe(1);
		expect(await listQueue()).toHaveLength(1);

		await syncStore.sync();
		expect(syncSpy).not.toHaveBeenCalled();
		expect(await listQueue()).toHaveLength(1);
	});

	it('auth.restore() en mode démo hors-ligne conserve la session et le profil local', async () => {
		await auth.login('catechiste1', 'Demo1234');
		expect(auth.user?.identifiant).toBe('catechiste1');

		auth.user = null;
		auth.token = null;
		auth.ready = false;
		setOnLine(false);

		await auth.restore();

		expect(auth.token).toBeTruthy();
		expect(auth.user).toEqual(
			expect.objectContaining({ identifiant: 'catechiste1', id: 3 })
		);
	});

	it('les écrans de saisie, OfflineBanner et /app/sync exposent l’état En attente', () => {
		const screens = [
			'routes/app/presences/[id]/+page.svelte',
			'routes/app/notes/+page.svelte',
			'routes/app/evenements/[id]/presences/+page.svelte',
			'routes/app/mes-mouvements/[id]/repetitions/[rid]/+page.svelte'
		];
		for (const rel of screens) {
			const source = readFileSync(join(srcRoot, rel), 'utf8');
			expect(source).toContain('persistThenSync');
			expect(source).toContain("pendingLabel = 'En attente de synchronisation'");
			expect(source).toContain('PendingSyncBadge');
		}

		const banner = readFileSync(join(srcRoot, 'lib/components/layout/OfflineBanner.svelte'), 'utf8');
		expect(banner).toContain('syncStore.pending');
		expect(banner).toContain('En attente de synchronisation');
		expect(banner).toContain('!syncStore.online');

		const syncPage = readFileSync(join(srcRoot, 'routes/app/sync/+page.svelte'), 'utf8');
		expect(syncPage).toContain('En attente de synchronisation');
		expect(syncPage).toContain('syncStore.pending');
		expect(syncPage).toContain('subscribeQueue');
	});
});
