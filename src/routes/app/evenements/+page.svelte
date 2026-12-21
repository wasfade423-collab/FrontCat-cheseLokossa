<script lang="ts">
	import { api, type Evenement, type Level, type Site } from '#lib/api';
	import { auth } from '#lib/stores/auth.svelte';
	import Badge from '#lib/components/ui/Badge.svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import EmptyState from '#lib/components/ui/EmptyState.svelte';
	import Skeleton from '#lib/components/ui/Skeleton.svelte';
	import { formatDate } from '#lib/utils/format';
	import { canAction } from '#lib/utils/permissions';

	let items = $state<Evenement[]>([]);
	let sites = $state<Site[]>([]);
	let levels = $state<Level[]>([]);
	let loading = $state(true);
	let error = $state('');
	let filtre = $state<'avenir' | 'passes' | 'annules'>('avenir');
	let siteId = $state('0');
	let levelId = $state('0');

	const canCreate = $derived(canAction(auth.user?.role, 'creer_evenement'));
	const today = new Date().toISOString().slice(0, 10);

	async function load() {
		loading = true;
		error = '';
		try {
			const years = await api.getYears();
			const year = years.find((y) => y.statut !== 'cloturee') ?? years.at(-1);
			[sites, levels, items] = await Promise.all([
				api.getSites(),
				api.getLevels(),
				api.getEvenements({
					year_id: year?.id,
					site_id: siteId === '0' ? undefined : Number(siteId),
					level_id: levelId === '0' ? undefined : Number(levelId)
				})
			]);
		} catch (e) {
			error = e instanceof Error ? e.message : 'Erreur';
		} finally {
			loading = false;
		}
	}

	const filtered = $derived(
		items
			.filter((ev) => {
				const d = ev.debut.slice(0, 10);
				if (filtre === 'annules') return ev.annule;
				if (ev.annule) return false;
				if (filtre === 'avenir') return d >= today;
				return d < today;
			})
			.sort((a, b) =>
				filtre === 'avenir' ? a.debut.localeCompare(b.debut) : b.debut.localeCompare(a.debut)
			)
	);

	$effect(() => {
		void siteId;
		void levelId;
		void load();
	});
</script>

<div class="page space-y-4">
	<div class="flex flex-wrap items-end justify-between gap-3">
		<div>
			<h1 class="font-serif text-2xl text-[var(--color-primary)]">Événements</h1>
			<p class="text-sm text-[var(--color-muted)]">Retraites et événements libres de l'année.</p>
		</div>
		{#if canCreate}
			<a href="/app/evenements/nouveau"><Button>Créer un événement</Button></a>
		{/if}
	</div>

	<div class="flex flex-wrap gap-2">
		{#each [
			{ id: 'avenir', label: 'À venir' },
			{ id: 'passes', label: 'Passés' },
			{ id: 'annules', label: 'Annulés' }
		] as f}
			<button
				class="min-h-10 rounded-xl px-3 text-sm font-semibold {filtre === f.id
					? 'bg-[var(--color-primary)] text-white'
					: 'bg-[var(--color-primary-50)] text-[var(--color-primary)]'}"
				onclick={() => (filtre = f.id as typeof filtre)}>{f.label}</button
			>
		{/each}
	</div>
	<div class="grid gap-3 sm:grid-cols-2">
		<label class="text-sm">
			Station
			<select class="field mt-1" bind:value={siteId}>
				<option value="0">Toutes</option>
				{#each sites as s}<option value={String(s.id)}>{s.nom}</option>{/each}
			</select>
		</label>
		<label class="text-sm">
			Niveau
			<select class="field mt-1" bind:value={levelId}>
				<option value="0">Tous</option>
				{#each levels as l}<option value={String(l.id)}>{l.libelle}</option>{/each}
			</select>
		</label>
	</div>

	{#if loading}
		<Skeleton class="h-40" />
	{:else if error}
		<p class="text-[var(--color-danger)]">{error}</p>
		<Button onclick={load}>Réessayer</Button>
	{:else if filtered.length === 0}
		<EmptyState title="Aucun événement" description="Aucun événement ne correspond à ces filtres." />
	{:else}
		<div class="space-y-2">
			{#each filtered as ev (ev.id)}
				<a href="/app/evenements/{ev.id}" class="card-surface block p-4 hover:bg-[var(--color-primary-50)]">
					<div class="flex flex-wrap items-start justify-between gap-2">
						<div>
							<p class="font-semibold">{ev.titre}</p>
							<p class="text-sm text-[var(--color-muted)]">
								{formatDate(ev.debut)}{#if ev.lieu}&nbsp;· {ev.lieu}{/if}
							</p>
						</div>
						<div class="flex flex-wrap gap-2">
							{#if ev.obligatoire}<Badge tone="danger">Obligatoire</Badge>{/if}
							{#if ev.annule}<Badge tone="warning">Annulé</Badge>{/if}
							{#if ev.suivi_presence}
								<Badge tone="info">{ev.nb_presents ?? 0}/{ev.nb_concernes ?? 0} présents</Badge>
							{/if}
						</div>
					</div>
				</a>
			{/each}
		</div>
	{/if}
</div>
