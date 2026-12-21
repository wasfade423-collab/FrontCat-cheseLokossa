<script lang="ts">
	import { api, type CatechumeneActivites } from '#lib/api';
	import { auth } from '#lib/stores/auth.svelte';
	import Badge from '#lib/components/ui/Badge.svelte';
	import EmptyState from '#lib/components/ui/EmptyState.svelte';
	import Skeleton from '#lib/components/ui/Skeleton.svelte';
	import { formatDate } from '#lib/utils/format';
	import { fr } from '#lib/i18n/fr';

	let data = $state<CatechumeneActivites | null>(null);
	let loading = $state(true);
	let error = $state('');

	async function load() {
		loading = true;
		try {
			const identifiant = auth.user?.identifiant;
			if (!identifiant) return;
			const enrs = await api.getEnrollments({ q: identifiant, per_page: 20 });
			const mine = enrs.data.find((e) => e.catechumene.identifiant === identifiant);
			if (!mine) throw new Error('Inscription introuvable');
			data = await api.getCatechumeneActivites(mine.catechumene.id);
		} catch (e) {
			error = e instanceof Error ? e.message : 'Erreur';
		} finally {
			loading = false;
		}
	}

	$effect(() => {
		if (auth.user) void load();
	});
</script>

<div class="page space-y-4">
	<h1 class="font-serif text-2xl text-[var(--color-primary)]">Mes événements</h1>
	{#if loading}
		<Skeleton class="h-32" />
	{:else if error}
		<p class="text-[var(--color-danger)]">{error}</p>
	{:else if !data || data.evenements.length === 0}
		<EmptyState title="Aucun événement" description="Aucun événement ne vous concerne pour le moment." />
	{:else}
		<div class="space-y-2">
			{#each data.evenements as row (row.evenement.id)}
				<div class="card-surface flex items-center justify-between p-4">
					<div>
						<p class="font-medium">{row.evenement.titre}</p>
						<p class="text-sm text-[var(--color-muted)]">{formatDate(row.evenement.debut)}</p>
					</div>
					<div class="flex gap-2">
						{#if row.evenement.obligatoire}<Badge tone="danger">Obligatoire</Badge>{/if}
						{#if row.statut}
							<Badge tone={row.statut === 'present' ? 'success' : row.statut === 'absent' ? 'danger' : 'warning'}
								>{fr.presence[row.statut]}</Badge
							>
						{:else}
							<Badge>À venir</Badge>
						{/if}
					</div>
				</div>
			{/each}
		</div>
	{/if}
</div>
