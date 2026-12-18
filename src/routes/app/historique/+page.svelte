<script lang="ts">
	import { api } from '#lib/api';
	import { auth } from '#lib/stores/auth.svelte';
	import DecisionBadge from '#lib/components/domain/DecisionBadge.svelte';
	let rows = $state<any[]>([]);
	async function load() {
		const cats = await api.getEnrollments({ year_id: 2 });
		const mine = cats.data.find((e) => e.catechumene.identifiant === auth.user?.identifiant);
		const all = await api.getEnrollments({ year_id: 1 });
		const histId = mine?.catechumene.id || all.data.find(e => e.catechumene.identifiant === auth.user?.identifiant)?.catechumene.id;
		if (!histId) return;
		rows = await api.getCatechumeneHistory(histId);
	}
	$effect(() => { if (auth.user) void load(); });
</script>
<div class="page space-y-4">
	<h1 class="font-serif text-2xl text-[var(--color-primary)]">Mon historique</h1>
	{#each rows as r}
		<div class="card-surface p-4">
			<p class="font-semibold">{r.year.libelle} — {r.level.libelle}</p>
			<p class="text-sm text-[var(--color-muted)]">{r.classe.nom}</p>
			<div class="mt-2 flex items-center gap-3"><DecisionBadge decision={r.decision} /><span class="text-sm">Moy. {r.moyenne ?? '—'}</span></div>
		</div>
	{/each}
</div>
