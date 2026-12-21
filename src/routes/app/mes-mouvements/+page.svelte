<script lang="ts">
	import { api, type Mouvement, type Repetition } from '#lib/api';
	import EmptyState from '#lib/components/ui/EmptyState.svelte';
	import Skeleton from '#lib/components/ui/Skeleton.svelte';
	import { formatDate } from '#lib/utils/format';

	let items = $state<Mouvement[]>([]);
	let last = $state<Record<number, Repetition | undefined>>({});
	let loading = $state(true);
	let error = $state('');

	async function load() {
		loading = true;
		try {
			items = await api.getMesMouvements();
			const map: Record<number, Repetition | undefined> = {};
			for (const m of items) {
				const reps = await api.getRepetitions(m.id);
				map[m.id] = reps[0];
			}
			last = map;
		} catch (e) {
			error = e instanceof Error ? e.message : 'Erreur';
		} finally {
			loading = false;
		}
	}

	$effect(() => {
		void load();
	});
</script>

<div class="page space-y-4">
	<h1 class="font-serif text-2xl text-[var(--color-primary)]">Mes mouvements</h1>
	{#if loading}
		<Skeleton class="h-32" />
	{:else if error}
		<p class="text-[var(--color-danger)]">{error}</p>
	{:else if items.length === 0}
		<EmptyState title="Aucun mouvement" description="Vous n'êtes responsable d'aucun mouvement." />
	{:else}
		<div class="grid gap-3 sm:grid-cols-2">
			{#each items as m (m.id)}
				<a href="/app/mes-mouvements/{m.id}" class="card-surface block p-4">
					<p class="font-semibold">{m.nom}</p>
					<p class="text-sm text-[var(--color-muted)]">{m.effectif} membres</p>
					<p class="text-sm">
						Dernière répétition :
						{last[m.id] ? formatDate(last[m.id]!.date) : '—'}
					</p>
				</a>
			{/each}
		</div>
	{/if}
</div>
