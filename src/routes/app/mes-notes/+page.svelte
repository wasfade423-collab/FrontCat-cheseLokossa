<script lang="ts">
	import { api, type Enrollment, type GradeWithEvaluation, type Year } from '#lib/api';
	import { auth } from '#lib/stores/auth.svelte';
	import { formatDate } from '#lib/utils/format';
	import EmptyState from '#lib/components/ui/EmptyState.svelte';
	import Skeleton from '#lib/components/ui/Skeleton.svelte';

	let rows = $state<GradeWithEvaluation[]>([]);
	let loading = $state(true);

	async function currentYear(): Promise<Year | undefined> {
		const years = await api.getYears();
		return (
			years.find((y) => y.statut === 'ouverte' || y.statut === 'en_deliberation') ??
			years.find((y) => y.statut !== 'preparee') ??
			years.at(-1)
		);
	}

	async function load() {
		loading = true;
		try {
			const identifiant = auth.user?.identifiant;
			if (!identifiant) return;
			const year = await currentYear();
			const enrs = await api.getEnrollments({ year_id: year?.id, q: identifiant, per_page: 100 });
			const mine: Enrollment | undefined = enrs.data.find((e) => e.catechumene.identifiant === identifiant);
			if (!mine) return;
			rows = await api.getGrades(mine.id);
		} finally {
			loading = false;
		}
	}

	$effect(() => {
		if (auth.user) void load();
	});
</script>

<div class="page space-y-4">
	<h1 class="font-serif text-2xl text-[var(--color-primary)]">Mes notes</h1>
	{#if loading}
		<Skeleton class="h-32" />
	{:else if rows.length === 0}
		<EmptyState title="Aucune note" description="Vos notes apparaîtront ici dès qu'elles seront saisies." />
	{:else}
		{#each rows as r (r.evaluation_id)}
			<div class="card-surface flex items-center justify-between p-4">
				<div>
					<p class="font-medium">{r.intitule}</p>
					<p class="text-sm text-[var(--color-muted)]">{formatDate(r.date)} · coef {r.coefficient}</p>
				</div>
				<p class="font-serif text-xl text-[var(--color-primary)]">{r.absent ? 'Absent' : (r.note ?? '—')}</p>
			</div>
		{/each}
	{/if}
</div>
