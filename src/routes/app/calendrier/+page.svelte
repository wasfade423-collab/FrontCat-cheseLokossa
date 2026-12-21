<script lang="ts">
	import { api, type ParentCalendarItem } from '#lib/api';
	import EmptyState from '#lib/components/ui/EmptyState.svelte';
	import Skeleton from '#lib/components/ui/Skeleton.svelte';
	import { formatDate } from '#lib/utils/format';

	let items = $state<ParentCalendarItem[]>([]);
	let loading = $state(true);
	let error = $state('');

	async function load() {
		loading = true;
		try {
			items = await api.getParentCalendrier();
		} catch (e) {
			error = e instanceof Error ? e.message : 'Erreur';
		} finally {
			loading = false;
		}
	}

	const grouped = $derived.by(() => {
		const map = new Map<string, ParentCalendarItem[]>();
		for (const it of items) {
			const list = map.get(it.date) ?? [];
			list.push(it);
			map.set(it.date, list);
		}
		return [...map.entries()];
	});

	$effect(() => {
		void load();
	});
</script>

<div class="page space-y-4">
	<h1 class="font-serif text-2xl text-[var(--color-primary)]">Calendrier</h1>
	<p class="text-sm text-[var(--color-muted)]">Évaluations, événements et répétitions de vos enfants.</p>
	{#if loading}
		<Skeleton class="h-40" />
	{:else if error}
		<p class="text-[var(--color-danger)]">{error}</p>
	{:else if items.length === 0}
		<EmptyState title="Aucun rendez-vous" />
	{:else}
		{#each grouped as [date, rows]}
			<div class="space-y-2">
				<p class="text-sm font-semibold text-[var(--color-primary)]">{formatDate(date)}</p>
				{#each rows as it (it.id)}
					<div class="card-surface flex items-center gap-3 p-3">
						<span class="h-3 w-3 rounded-full" style="background:{it.couleur}"></span>
						<div>
							<p class="font-medium">{it.titre}</p>
							<p class="text-xs text-[var(--color-muted)]">{it.catechumene_nom} · {it.kind}</p>
						</div>
					</div>
				{/each}
			</div>
		{/each}
	{/if}
</div>
