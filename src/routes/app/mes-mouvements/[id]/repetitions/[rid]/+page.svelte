<script lang="ts">
	import { page } from '$app/state';
	import {
		api,
		type MouvementMembreDetail,
		type PresenceStatus,
		type Repetition,
		type RepetitionPresence
	} from '#lib/api';
	import { ui } from '#lib/stores/ui.svelte';
	import { syncStore } from '#lib/stores/sync.svelte';
	import { enqueue } from '#lib/offline/queue';
	import AttendanceRow from '#lib/components/domain/AttendanceRow.svelte';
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

	async function load() {
		loading = true;
		error = '';
		try {
			const reps = await api.getRepetitions(mouvementId);
			repetition = reps.find((r) => r.id === rid) ?? null;
			if (!repetition) throw new Error('Répétition introuvable');
			membres = await api.getMouvementMembres(mouvementId);
			const existing = await api.getRepetitionPresences(rid);
			const nextMap: Record<number, PresenceStatus> = {};
			const nextMotifs: Record<number, string> = {};
			for (const m of membres) {
				const row = existing.find((a) => a.enrollment_id === m.enrollment_id);
				nextMap[m.enrollment_id] = row?.statut || 'present';
				nextMotifs[m.enrollment_id] = row?.motif ?? '';
			}
			map = nextMap;
			motifs = nextMotifs;
		} catch (e) {
			error = e instanceof Error ? e.message : 'Erreur';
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
			if (!syncStore.online) {
				await enqueue({
					type: 'repetition_presence',
					payload: { repetition_id: rid, items, motif: motifCorrection || undefined }
				});
				await syncStore.refresh();
				ui.toast('Enregistré hors-ligne', 'success');
			} else {
				await api.putRepetitionPresences(rid, items, motifCorrection || undefined);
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
