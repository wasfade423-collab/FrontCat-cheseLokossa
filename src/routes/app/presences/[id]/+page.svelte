<script lang="ts">
	import { page } from '$app/state';
	import { api, ApiClientError, type Attendance, type Enrollment, type PresenceStatus } from '#lib/api';
	import { auth } from '#lib/stores/auth.svelte';
	import { ui } from '#lib/stores/ui.svelte';
	import { syncStore } from '#lib/stores/sync.svelte';
	import { persistThenSync } from '#lib/offline/save';
	import { listQueue } from '#lib/offline/queue';
	import { mergePendingAttendances, pendingBadge } from '#lib/offline/pending';
	import AttendanceRow from '#lib/components/domain/AttendanceRow.svelte';
	import PendingSyncBadge from '#lib/components/domain/PendingSyncBadge.svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import Input from '#lib/components/ui/Input.svelte';
	import Card from '#lib/components/ui/Card.svelte';
	import Skeleton from '#lib/components/ui/Skeleton.svelte';
	import StatCard from '#lib/components/ui/StatCard.svelte';
	import { formatDate } from '#lib/utils/format';
	import { FUTURE_ATTENDANCE_MESSAGE, isFutureIso } from '#lib/utils/dates';

	let enrollments = $state<Enrollment[]>([]);
	let map = $state<Record<number, PresenceStatus>>({});
	let motifs = $state<Record<number, string>>({});
	let motifCorrection = $state('');
	let loading = $state(true);
	let sessionDate = $state('');
	let sessionLabel = $state('');
	let locked = $state(false);
	let lockReason = $state('');
	let classId = $state(0);
	let pendingLabel = $state<string | null>(null);
	let denied = $state(false);
	const sessionId = $derived(Number(page.params.id));
	const futureSession = $derived(isFutureIso(sessionDate));
	const readOnly = $derived(auth.user?.role === 'responsable_local' || locked || futureSession);

	function refuseAccess() {
		denied = true;
		enrollments = [];
		classId = 0;
		loading = false;
	}

	function isAccessError(e: unknown): boolean {
		return e instanceof ApiClientError && (e.status === 403 || e.status === 404);
	}

	async function load() {
		loading = true;
		denied = false;
		try {
			const sessions = await api.getSessions(
				auth.user?.role === 'catechiste' && auth.user.class_id
					? { class_id: auth.user.class_id }
					: {}
			);
			const session = sessions.find((s) => s.id === sessionId);
			if (!session) {
				refuseAccess();
				return;
			}
			if (
				auth.user?.role === 'catechiste' &&
				auth.user.class_id &&
				session.class_id !== auth.user.class_id
			) {
				refuseAccess();
				return;
			}
			sessionDate = session.date || '';
			sessionLabel = session.intitule || (session.type === 'messe' ? 'Messe' : 'Séance');
			classId = session.class_id || 0;
			if (isFutureIso(sessionDate)) ui.toast(FUTURE_ATTENDANCE_MESSAGE, 'warning');
		} catch (e) {
			if (isAccessError(e)) {
				refuseAccess();
				return;
			}
			classId = classId || 0;
		}
		if (!classId) {
			const merged = mergePendingAttendances([], await listQueue(), auth.user?.id ?? null, sessionId);
			pendingLabel = merged.pending ? pendingBadge(merged.pending) : null;
			loading = false;
			return;
		}
		let existing: Attendance[] = [];
		try {
			const [res, attendances, lock] = await Promise.all([
				api.getEnrollments({ class_id: classId }),
				api.getSessionAttendances(sessionId),
				api.getClassLock(classId)
			]);
			enrollments = res.data;
			existing = attendances;
			locked = lock.locked;
			lockReason = lock.reason ?? '';
		} catch (e) {
			if (isAccessError(e)) {
				refuseAccess();
				return;
			}
			/* hors-ligne : on affiche quand même les saisies locales */
		}
		const merged = mergePendingAttendances(existing, await listQueue(), auth.user?.id ?? null, sessionId);
		pendingLabel = merged.pending ? pendingBadge(merged.pending) : null;
		const nextMap: Record<number, PresenceStatus> = {};
		const nextMotifs: Record<number, string> = {};
		for (const e of enrollments) {
			const row = merged.items.find((a) => a.enrollment_id === e.id);
			nextMap[e.id] = row?.statut || 'present';
			nextMotifs[e.id] = row?.motif ?? '';
		}
		map = nextMap;
		motifs = nextMotifs;
		loading = false;
	}

	function allPresent() {
		if (readOnly) return;
		map = Object.fromEntries(enrollments.map((e) => [e.id, 'present' as PresenceStatus]));
	}

	async function save() {
		if (futureSession) {
			ui.toast(FUTURE_ATTENDANCE_MESSAGE, 'warning');
			return;
		}
		if (readOnly) return;
		const items: Attendance[] = enrollments.map((e) => ({
			enrollment_id: e.id,
			statut: map[e.id] ?? 'present',
			motif: map[e.id] === 'absent_justifie' ? motifs[e.id] || 'Justifié' : null
		}));
		const days = sessionDate
			? (Date.now() - new Date(sessionDate + 'T12:00:00').getTime()) / 86400000
			: 0;
		if (days > 7 && !motifCorrection) {
			ui.toast('Motif de correction requis (> 7 jours)', 'warning');
			return;
		}
		try {
			const { synced } = await persistThenSync(
				'attendance',
				{
					session_id: sessionId,
					items,
					motif: motifCorrection || undefined
				},
				`/app/presences/${sessionId}`
			);
			await syncStore.refresh();
			if (synced) {
				pendingLabel = null;
				ui.toast('Présences enregistrées', 'success');
			} else {
				pendingLabel = 'En attente de synchronisation';
				ui.toast('En attente de synchronisation', 'warning');
			}
		} catch (e) {
			ui.toast(e instanceof Error ? e.message : 'Erreur', 'error');
		}
	}

	const counts = $derived({
		p: Object.values(map).filter((v) => v === 'present').length,
		a: Object.values(map).filter((v) => v === 'absent').length,
		j: Object.values(map).filter((v) => v === 'absent_justifie').length,
		t: enrollments.length
	});
	const rate = $derived(counts.t ? Math.round(((counts.p + counts.j) / counts.t) * 1000) / 10 : 0);

	$effect(() => {
		void sessionId;
		void load();
	});

	$effect(() => {
		void syncStore.pending;
		void syncStore.syncing;
		if (loading) return;
		void listQueue().then((queue) => {
			const merged = mergePendingAttendances([], queue, auth.user?.id ?? null, sessionId);
			pendingLabel = merged.pending ? pendingBadge(merged.pending) : null;
		});
	});
</script>

<div class="page space-y-4">
	{#if denied}
		<Card>
			<p>Accès non autorisé</p>
		</Card>
	{:else}
	<div class="flex flex-wrap items-end justify-between gap-3">
		<div>
			<h1 class="font-serif text-2xl text-[var(--color-primary)]">
				{readOnly ? 'Présences de la séance' : 'Saisie des présences'}
			</h1>
			<p class="text-sm text-[var(--color-muted)]">{sessionLabel} · {formatDate(sessionDate)}</p>
			<PendingSyncBadge label={pendingLabel} />
		</div>
		{#if !readOnly}
			<div class="flex gap-2">
				<Button variant="secondary" data-testid="btn-tous-presents" onclick={allPresent}>Tous présents</Button>
				<Button onclick={save} data-testid="btn-enregistrer">Enregistrer</Button>
			</div>
		{/if}
	</div>
	{#if futureSession}
		<p class="rounded-xl bg-[var(--warning-soft)] px-3 py-2 text-sm font-semibold text-[var(--color-warning)]" role="alert">
			{FUTURE_ATTENDANCE_MESSAGE}
		</p>
	{:else if locked}
		<p class="rounded-xl bg-[var(--warning-soft)] px-3 py-2 text-sm font-semibold text-[var(--color-warning)]">
			{lockReason || 'Validé — verrouillé'}
		</p>
	{/if}
	<div class="grid gap-3 sm:grid-cols-4">
		<StatCard label="Présents" value={counts.p} />
		<StatCard label="Absents sans justification" value={counts.a} />
		<StatCard label="Absents justifiés" value={counts.j} />
		<StatCard label="Taux" value={rate + ' %'} hint={counts.t + ' catéchumènes'} />
	</div>
	{#if !readOnly}
		<Input label="Motif de correction (si > 7 jours)" bind:value={motifCorrection} />
	{/if}
	{#if loading}<Skeleton class="h-64" />
	{:else}
		<div class="space-y-2">
			{#each enrollments as e (e.id)}
				<AttendanceRow
					prenoms={e.catechumene.prenoms}
					nom={e.catechumene.nom}
					bind:value={map[e.id]}
					bind:motif={motifs[e.id]}
					disabled={readOnly}
				/>
			{/each}
		</div>
	{/if}
	{/if}
</div>
