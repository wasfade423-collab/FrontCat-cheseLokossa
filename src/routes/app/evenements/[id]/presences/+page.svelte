<script lang="ts">
	import { page } from '$app/state';
	import { api, type Enrollment, type Evenement, type EvenementPresence, type PresenceStatus } from '#lib/api';
	import { auth } from '#lib/stores/auth.svelte';
	import { ui } from '#lib/stores/ui.svelte';
	import { syncStore } from '#lib/stores/sync.svelte';
	import { persistThenSync } from '#lib/offline/save';
	import { listQueue } from '#lib/offline/queue';
	import { mergePendingEvenementPresences, pendingBadge } from '#lib/offline/pending';
	import AttendanceRow from '#lib/components/domain/AttendanceRow.svelte';
	import PendingSyncBadge from '#lib/components/domain/PendingSyncBadge.svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import Card from '#lib/components/ui/Card.svelte';
	import Input from '#lib/components/ui/Input.svelte';
	import Skeleton from '#lib/components/ui/Skeleton.svelte';
	import StatCard from '#lib/components/ui/StatCard.svelte';
	import { formatDate } from '#lib/utils/format';

	const id = $derived(Number(page.params.id));
	let ev = $state<Evenement | null>(null);
	let enrollments = $state<Enrollment[]>([]);
	let map = $state<Record<number, PresenceStatus>>({});
	let motifs = $state<Record<number, string>>({});
	let motifCorrection = $state('');
	let loading = $state(true);
	let error = $state('');
	let classId = $state(0);
	let classes = $state<{ id: number; nom: string }[]>([]);
	let pendingLabel = $state<string | null>(null);

	async function load() {
		loading = true;
		error = '';
		try {
			ev = await api.getEvenement(id);
			const all = await api.getEvenementConcernes(id);
			if (auth.user?.role === 'catechiste' && auth.user.class_id) {
				classId = auth.user.class_id;
				enrollments = all.filter((e) => e.class_id === classId);
			} else {
				const cls = await api.getClasses({
					site_id: auth.user?.role === 'responsable_local' ? (auth.user.site_id ?? undefined) : undefined
				});
				classes = cls
					.filter((c) => all.some((e) => e.class_id === c.id))
					.map((c) => ({ id: c.id, nom: c.nom }));
				classId = classId || classes[0]?.id || 0;
				enrollments = all.filter((e) => e.class_id === classId);
			}
			let existing: EvenementPresence[] = [];
			try {
				existing = await api.getEvenementPresences(id, classId || undefined);
			} catch {
				existing = [];
			}
			const merged = mergePendingEvenementPresences(
				existing,
				await listQueue(),
				auth.user?.id ?? null,
				id,
				classId
			);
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
		} catch (e) {
			const merged = mergePendingEvenementPresences(
				[],
				await listQueue(),
				auth.user?.id ?? null,
				id,
				classId
			);
			pendingLabel = merged.pending ? pendingBadge(merged.pending) : null;
			if (!merged.pending) error = e instanceof Error ? e.message : 'Erreur';
		} finally {
			loading = false;
		}
	}

	function allPresent() {
		map = Object.fromEntries(enrollments.map((e) => [e.id, 'present' as PresenceStatus]));
	}

	async function save() {
		const items: EvenementPresence[] = enrollments.map((e) => ({
			evenement_id: id,
			enrollment_id: e.id,
			statut: map[e.id] ?? 'present',
			motif: map[e.id] === 'absent_justifie' ? motifs[e.id] || 'Justifié' : null
		}));
		const days = ev?.debut
			? (Date.now() - new Date(ev.debut.slice(0, 10) + 'T12:00:00').getTime()) / 86400000
			: 0;
		const already = Object.keys(map).length > 0;
		if (already && days > 7 && !motifCorrection) {
			ui.toast('Motif obligatoire pour modifier une présence après coup', 'warning');
			return;
		}
		try {
			const { synced } = await persistThenSync(
				'evenement_presence',
				{
					evenement_id: id,
					class_id: classId,
					items,
					motif: motifCorrection || undefined
				},
				`/app/evenements/${id}/presences`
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

	$effect(() => {
		void id;
		void classId;
		void load();
	});
</script>

<div class="page space-y-4">
	{#if loading}
		<Skeleton class="h-40" />
	{:else if error || !ev}
		<Card>
			<p class="text-[var(--color-danger)]">{error || 'Événement introuvable'}</p>
		</Card>
	{:else}
		<div class="flex flex-wrap items-end justify-between gap-3">
			<div>
				<h1 class="font-serif text-2xl text-[var(--color-primary)]">Présences — {ev.titre}</h1>
				<p class="text-sm text-[var(--color-muted)]">{formatDate(ev.debut)}</p>
				<PendingSyncBadge label={pendingLabel} />
			</div>
			<div class="flex gap-2">
				<Button variant="secondary" onclick={allPresent}>Tous présents</Button>
				<Button onclick={save}>Enregistrer</Button>
			</div>
		</div>
		{#if ev.est_retraite}
			<p class="rounded-xl bg-[var(--danger-soft)] px-3 py-2 text-sm text-[var(--color-danger)]">
				Présence obligatoire : l'absence entraîne un refus automatique.
			</p>
		{/if}
		{#if classes.length > 1}
			<label class="text-sm">
				Classe
				<select class="field mt-1" bind:value={classId}>
					{#each classes as c}<option value={c.id}>{c.nom}</option>{/each}
				</select>
			</label>
		{/if}
		<div class="grid gap-3 sm:grid-cols-4">
			<StatCard label="Présents" value={counts.p} />
			<StatCard label="Absents" value={counts.a} />
			<StatCard label="Justifiés" value={counts.j} />
			<StatCard label="Effectif" value={counts.t} />
		</div>
		<Input label="Motif de correction (si modification après coup)" bind:value={motifCorrection} />
		<div class="space-y-2">
			{#each enrollments as e (e.id)}
				<AttendanceRow
					prenoms={e.catechumene.prenoms}
					nom={e.catechumene.nom}
					bind:value={map[e.id]}
					bind:motif={motifs[e.id]}
				/>
			{:else}
				<p class="text-sm text-[var(--color-muted)]">Aucun catéchumène concerné dans cette classe.</p>
			{/each}
		</div>
	{/if}
</div>
