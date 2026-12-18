<script lang="ts">
	import { page } from '$app/state';
	import { api, type Attendance, type Enrollment, type PresenceStatus } from '#lib/api';
	import { ui } from '#lib/stores/ui.svelte';
	import { syncStore } from '#lib/stores/sync.svelte';
	import { enqueue } from '#lib/offline/queue';
	import AttendanceRow from '#lib/components/domain/AttendanceRow.svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import Input from '#lib/components/ui/Input.svelte';
	import Skeleton from '#lib/components/ui/Skeleton.svelte';
	let enrollments = $state<Enrollment[]>([]);
	let map = $state<Record<number, PresenceStatus>>({});
	let motifs = $state<Record<number, string>>({});
	let motifCorrection = $state('');
	let loading = $state(true);
	let sessionDate = $state('');
	const sessionId = $derived(Number(page.params.id));
	async function load() {
		loading = true;
		const sessions = await api.getSessions({});
		const session = sessions.find((s) => s.id === sessionId);
		sessionDate = session?.date || '';
		const classId = session?.class_id;
		if (!classId) { loading = false; return; }
		const res = await api.getEnrollments({ class_id: classId, year_id: 2 });
		enrollments = res.data;
		const existing = await api.getSessionAttendances(sessionId);
		map = Object.fromEntries(enrollments.map((e) => {
			const row = existing.find((a) => a.enrollment_id === e.id);
			return [e.id, row?.statut || 'present'];
		}));
		motifs = Object.fromEntries(existing.filter((a) => a.motif).map((a) => [a.enrollment_id, a.motif!]));
		loading = false;
	}
	function allPresent() {
		map = Object.fromEntries(enrollments.map((e) => [e.id, 'present' as PresenceStatus]));
	}
	async function save() {
		const items: Attendance[] = enrollments.map((e) => ({
			enrollment_id: e.id,
			statut: map[e.id],
			motif: map[e.id] === 'absent_justifie' ? (motifs[e.id] || 'Justifié') : null
		}));
		const days = sessionDate ? (Date.now() - new Date(sessionDate + 'T12:00:00').getTime()) / 86400000 : 0;
		if (days > 7 && !motifCorrection) {
			ui.toast('Motif de correction requis (> 7 jours)', 'warning');
			return;
		}
		try {
			if (!syncStore.online) {
				await enqueue({ type: 'attendance', payload: { session_id: sessionId, items, motif: motifCorrection || undefined } });
				await syncStore.refresh();
				ui.toast('Enregistré hors-ligne', 'success');
			} else {
				await api.putSessionAttendances(sessionId, items, motifCorrection || undefined);
				ui.toast('Présences enregistrées', 'success');
			}
		} catch (e) {
			await enqueue({ type: 'attendance', payload: { session_id: sessionId, items, motif: motifCorrection || undefined } });
			await syncStore.refresh();
			ui.toast('Mis en file hors-ligne', 'warning');
		}
	}
	const counts = $derived({
		p: Object.values(map).filter((v) => v === 'present').length,
		a: Object.values(map).filter((v) => v === 'absent').length,
		j: Object.values(map).filter((v) => v === 'absent_justifie').length
	});
	$effect(() => { void sessionId; void load(); });
</script>
<div class="page space-y-4">
	<div class="flex flex-wrap items-end justify-between gap-3">
		<div>
			<h1 class="font-serif text-2xl text-[var(--color-primary)]">Saisie des présences</h1>
			<p class="text-sm text-[var(--color-muted)]">{counts.p} présents · {counts.a} absents · {counts.j} justifiés</p>
		</div>
		<div class="flex gap-2">
			<Button variant="secondary" onclick={allPresent}>Tous présents</Button>
			<Button onclick={save}>Enregistrer</Button>
		</div>
	</div>
	<Input label="Motif de correction (si > 7 jours)" bind:value={motifCorrection} />
	{#if loading}<Skeleton class="h-64" />
	{:else}
		<div class="space-y-2">
			{#each enrollments as e}
				<AttendanceRow prenoms={e.catechumene.prenoms} nom={e.catechumene.nom} bind:value={map[e.id]} />
			{/each}
		</div>
	{/if}
</div>
<a href="/app/catechumene/nouveau" class="fixed bottom-24 right-4 z-20 flex h-14 w-14 items-center justify-center rounded-full bg-[var(--color-accent)] text-[var(--color-text)] shadow-lg lg:hidden" aria-label="Créer">+</a>
