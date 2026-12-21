<script lang="ts">
	import { page } from '$app/state';
	import {
		api,
		type MouvementMembreDetail,
		type PresenceStatus,
		type Repetition,
		type RepetitionPresence
	} from '#lib/api';
	import { auth } from '#lib/stores/auth.svelte';
	import { ui } from '#lib/stores/ui.svelte';
	import { syncStore } from '#lib/stores/sync.svelte';
	import { persistThenSync } from '#lib/offline/save';
	import { listQueue } from '#lib/offline/queue';
	import { mergePendingRepetitionPresences, pendingBadge } from '#lib/offline/pending';
	import AttendanceRow from '#lib/components/domain/AttendanceRow.svelte';
	import PendingSyncBadge from '#lib/components/domain/PendingSyncBadge.svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import Card from '#lib/components/ui/Card.svelte';
	import Input from '#lib/components/ui/Input.svelte';
	import Skeleton from '#lib/components/ui/Skeleton.svelte';
	import StatCard from '#lib/components/ui/StatCard.svelte';
	import { formatDate } from '#lib/utils/format';

	const mouvementId = $derived(Number(page.params.id));
	const rid = $derived(Number(page.params.rid));
	let repetition = $state<Repetition | null>(null);
	let membres = $state<MouvementMembreDetail[]>([]);
	let map = $state<Record<number, PresenceStatus>>({});
	let motifs = $state<Record<number, string>>({});
	let motifCorrection = $state('');
	let loading = $state(true);
	let error = $state('');
	let pendingLabel = $state<string | null>(null);

	async function load() {
		loading = true;
		error = '';
		try {
			const reps = await api.getRepetitions(mouvementId);
			repetition = reps.find((r) => r.id === rid) ?? null;
			if (!repetition) throw new Error('Répétition introuvable');
			membres = await api.getMouvementMembres(mouvementId);
			let existing: RepetitionPresence[] = [];
			try {
				existing = await api.getRepetitionPresences(rid);
			} catch {
				existing = [];
			}
			const merged = mergePendingRepetitionPresences(
				existing,
				await listQueue(),
				auth.user?.id ?? null,
				rid
			);
			pendingLabel = merged.pending ? pendingBadge(merged.pending) : null;
			const nextMap: Record<number, PresenceStatus> = {};
			const nextMotifs: Record<number, string> = {};
			for (const m of membres) {
				const row = merged.items.find((a) => a.enrollment_id === m.enrollment_id);
				nextMap[m.enrollment_id] = row?.statut || 'present';
				nextMotifs[m.enrollment_id] = row?.motif ?? '';
			}
			map = nextMap;
			motifs = nextMotifs;
		} catch (e) {
			const merged = mergePendingRepetitionPresences(
				[],
				await listQueue(),
				auth.user?.id ?? null,
				rid
			);
			pendingLabel = merged.pending ? pendingBadge(merged.pending) : null;
			if (merged.pending) {
				repetition = repetition ?? {
					id: rid,
					mouvement_id: mouvementId,
					date: '',
					presences_saisies: false
				};
			} else {
				error = e instanceof Error ? e.message : 'Erreur';
			}
		} finally {
			loading = false;
		}
	}

	function allPresent() {
		map = Object.fromEntries(membres.map((m) => [m.enrollment_id, 'present' as PresenceStatus]));
	}

	async function save() {
		const items: RepetitionPresence[] = membres.map((m) => ({
			repetition_id: rid,
			enrollment_id: m.enrollment_id,
			statut: map[m.enrollment_id] ?? 'present',
			motif: map[m.enrollment_id] === 'absent_justifie' ? motifs[m.enrollment_id] || 'Justifié' : null
		}));
		const days = repetition?.date
			? (Date.now() - new Date(repetition.date + 'T12:00:00').getTime()) / 86400000
			: 0;
		if (repetition?.presences_saisies && days > 7 && !motifCorrection) {
			ui.toast('Motif obligatoire pour modifier une présence après coup', 'warning');
			return;
		}
		try {
			const { synced } = await persistThenSync(
				'repetition_presence',
				{
					repetition_id: rid,
					items,
					motif: motifCorrection || undefined
				},
				`/app/mes-mouvements/${mouvementId}/repetitions/${rid}`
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
		t: membres.length
	});

	$effect(() => {
		void rid;
		void load();
	});
</script>

<div class="page space-y-4">
	{#if loading}
		<Skeleton class="h-40" />
	{:else if error || !repetition}
		<Card><p class="text-[var(--color-danger)]">{error || 'Répétition introuvable'}</p></Card>
	{:else}
		<div class="flex flex-wrap items-end justify-between gap-3">
			<div>
				<h1 class="font-serif text-2xl text-[var(--color-primary)]">Saisie des présences</h1>
				<p class="text-sm text-[var(--color-muted)]">{repetition.intitule || 'Répétition'} · {formatDate(repetition.date)}</p>
				<PendingSyncBadge label={pendingLabel} />
			</div>
			<div class="flex gap-2">
				<Button variant="secondary" onclick={allPresent}>Tous présents</Button>
				<Button onclick={save}>Enregistrer</Button>
			</div>
		</div>
		<div class="grid gap-3 sm:grid-cols-4">
			<StatCard label="Présents" value={counts.p} />
			<StatCard label="Absents" value={counts.a} />
			<StatCard label="Justifiés" value={counts.j} />
			<StatCard label="Effectif" value={counts.t} />
		</div>
		<Input label="Motif de correction (si modification après coup)" bind:value={motifCorrection} />
		<div class="space-y-2">
			{#each membres as m (m.enrollment_id)}
				<AttendanceRow
					prenoms={m.catechumene.prenoms}
					nom={m.catechumene.nom}
					bind:value={map[m.enrollment_id]}
					bind:motif={motifs[m.enrollment_id]}
				/>
			{/each}
		</div>
	{/if}
</div>
