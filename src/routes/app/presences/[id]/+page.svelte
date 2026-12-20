<script lang="ts">
	import { page } from '$app/state';
	import { api, type Attendance, type Enrollment, type PresenceStatus } from '#lib/api';
	import { auth } from '#lib/stores/auth.svelte';
	import { ui } from '#lib/stores/ui.svelte';
	import { syncStore } from '#lib/stores/sync.svelte';
	import { enqueue } from '#lib/offline/queue';
	import AttendanceRow from '#lib/components/domain/AttendanceRow.svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import Input from '#lib/components/ui/Input.svelte';
	import Skeleton from '#lib/components/ui/Skeleton.svelte';
	import StatCard from '#lib/components/ui/StatCard.svelte';
	import { formatDate } from '#lib/utils/format';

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
	const sessionId = $derived(Number(page.params.id));
	const readOnly = $derived(auth.user?.role === 'responsable_local' || locked);

	async function load() {
		loading = true;
		const sessions = await api.getSessions({});
		const session = sessions.find((s) => s.id === sessionId);
		sessionDate = session?.date || '';
		sessionLabel = session?.intitule || (session?.type === 'messe' ? 'Messe' : 'Séance');
		classId = session?.class_id || 0;
		if (!classId) {
			loading = false;
			return;
		}
		const [res, existing, lock] = await Promise.all([
			api.getEnrollments({ class_id: classId, year_id: 2 }),
			api.getSessionAttendances(sessionId),
			api.getClassLock(classId)
		]);
		const nextMap: Record<number, PresenceStatus> = {};
		const nextMotifs: Record<number, string> = {};
		for (const e of res.data) {
			const row = existing.find((a) => a.enrollment_id === e.id);
			nextMap[e.id] = row?.statut || 'present';
			nextMotifs[e.id] = row?.motif ?? '';
		}
		map = nextMap;
		motifs = nextMotifs;
		enrollments = res.data;
		locked = lock.locked;
		lockReason = lock.reason ?? '';
		loading = false;
	}

	function allPresent() {
		if (readOnly) return;
		map = Object.fromEntries(enrollments.map((e) => [e.id, 'present' as PresenceStatus]));
	}

	async function save() {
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
			if (!syncStore.online) {
				await enqueue({
					type: 'attendance',
					payload: { session_id: sessionId, items, motif: motifCorrection || undefined }
				});
				await syncStore.refresh();
				ui.toast('Enregistré hors-ligne', 'success');
			} else {
				await api.putSessionAttendances(sessionId, items, motifCorrection || undefined);
				ui.toast('Présences enregistrées', 'success');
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
</script>

<div class="page space-y-4">
	<div class="flex flex-wrap items-end justify-between gap-3">
		<div>
			<h1 class="font-serif text-2xl text-[var(--color-primary)]">
				{readOnly ? 'Présences de la séance' : 'Saisie des présences'}
			</h1>
			<p class="text-sm text-[var(--color-muted)]">{sessionLabel} · {formatDate(sessionDate)}</p>
		</div>
		{#if !readOnly}
			<div class="flex gap-2">
				<Button variant="secondary" onclick={allPresent}>Tous présents</Button>
				<Button onclick={save}>Enregistrer</Button>
			</div>
		{/if}
	</div>
	{#if locked}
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
</div>
{#if auth.user?.role === 'catechiste'}
	<a
		href="/app/catechumene/nouveau"
		class="fixed bottom-24 right-4 z-20 flex h-14 w-14 items-center justify-center rounded-full bg-[var(--color-accent)] text-[var(--color-text)] shadow-lg lg:hidden"
		aria-label="Créer">+</a
	>
{/if}
