<script lang="ts">
	import { api, type ParentDashboardEnfant } from '#lib/api';
	import Avatar from '#lib/components/ui/Avatar.svelte';
	import EmptyState from '#lib/components/ui/EmptyState.svelte';
	import Skeleton from '#lib/components/ui/Skeleton.svelte';
	import { formatPercent } from '#lib/utils/format';

	let enfants = $state<ParentDashboardEnfant[]>([]);
	let loading = $state(true);
	let error = $state('');

	async function load() {
		loading = true;
		try {
			enfants = await api.getParentEnfants();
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
	<h1 class="font-serif text-2xl text-[var(--color-primary)]">Mes enfants</h1>
	{#if loading}
		<Skeleton class="h-32" />
	{:else if error}
		<p class="text-[var(--color-danger)]">{error}</p>
	{:else if enfants.length === 0}
		<EmptyState title="Aucun enfant lié" />
	{:else}
		<div class="grid gap-3 sm:grid-cols-2">
			{#each enfants as e (e.catechumene.id)}
				<a href="/app/enfant/{e.catechumene.id}" class="card-surface flex items-center gap-3 p-4">
					<Avatar prenoms={e.catechumene.prenoms} nom={e.catechumene.nom} />
					<div>
						<p class="font-semibold">{e.catechumene.prenoms} {e.catechumene.nom}</p>
						<p class="text-sm text-[var(--color-muted)]">{e.classe_nom} · {formatPercent(e.taux_presence, 1)}</p>
					</div>
				</a>
			{/each}
		</div>
	{/if}
</div>
