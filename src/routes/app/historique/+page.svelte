<script lang="ts">
	import { api, type Enrollment, type ResultRow, type Year, type Level, type Classe } from '#lib/api';
	import { auth } from '#lib/stores/auth.svelte';
	import DecisionBadge from '#lib/components/domain/DecisionBadge.svelte';
	import EmptyState from '#lib/components/ui/EmptyState.svelte';
	import Skeleton from '#lib/components/ui/Skeleton.svelte';

	let rows = $state<ResultRow[]>([]);
	let years = $state<Year[]>([]);
	let levels = $state<Level[]>([]);
	let classes = $state<Classe[]>([]);
	let loading = $state(true);

	async function findMyEnrollment(identifiant: string): Promise<Enrollment | undefined> {
		const direct = await api.getEnrollments({ q: identifiant, per_page: 100 });
		const found = direct.data.find((e) => e.catechumene.identifiant === identifiant);
		if (found) return found;
		for (const y of years) {
			const res = await api.getEnrollments({ year_id: y.id, q: identifiant, per_page: 100 });
			const mine = res.data.find((e) => e.catechumene.identifiant === identifiant);
			if (mine) return mine;
		}
		return undefined;
	}

	async function load() {
		loading = true;
		try {
			const identifiant = auth.user?.identifiant;
			if (!identifiant) return;
			[years, levels, classes] = await Promise.all([api.getYears(), api.getLevels(), api.getClasses({})]);
			const mine = await findMyEnrollment(identifiant);
			if (!mine) return;
			const hist = await api.getCatechumeneHistory(mine.catechumene.id);
			rows = [...hist].sort((a, b) => {
				const ya = classes.find((c) => c.id === a.class_id)?.year_id ?? 0;
				const yb = classes.find((c) => c.id === b.class_id)?.year_id ?? 0;
				return yb - ya;
			});
		} finally {
			loading = false;
		}
	}

	function yearLabel(r: ResultRow): string {
		const cls = classes.find((c) => c.id === r.class_id);
		return years.find((y) => y.id === cls?.year_id)?.libelle ?? '';
	}
	const levelLabel = (r: ResultRow) => levels.find((l) => l.id === r.level_id)?.libelle ?? 'Niveau ' + r.level_id;
	const classLabel = (r: ResultRow) => classes.find((c) => c.id === r.class_id)?.nom ?? '';

	$effect(() => {
		if (auth.user) void load();
	});
</script>

<div class="page space-y-4">
	<h1 class="font-serif text-2xl text-[var(--color-primary)]">Mon historique</h1>
	{#if loading}
		<Skeleton class="h-32" />
	{:else if rows.length === 0}
		<EmptyState title="Aucun historique" description="Votre historique apparaîtra ici après la première année de catéchèse." />
	{:else}
		{#each rows as r (r.enrollment_id)}
			<div class="card-surface p-4">
				<p class="font-semibold">{[yearLabel(r), levelLabel(r)].filter(Boolean).join(' — ')}</p>
				<p class="text-sm text-[var(--color-muted)]">{classLabel(r)}</p>
				<div class="mt-2 flex items-center gap-3">
					<DecisionBadge decision={r.decision_finale} modifiedByCure={!!r.decision_cure} />
					<span class="text-sm">Moy. {r.moyenne ?? '—'}</span>
				</div>
			</div>
		{/each}
	{/if}
</div>
