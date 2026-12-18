<script lang="ts">
	import { api } from '#lib/api';
	import { auth } from '#lib/stores/auth.svelte';
	import { formatDate } from '#lib/utils/format';
	let rows = $state<any[]>([]);
	async function load() {
		const enrs = await api.getEnrollments({ year_id: 2 });
		const mine = enrs.data.find((e) => e.catechumene.identifiant === auth.user?.identifiant);
		if (!mine) return;
		rows = await api.getGrades(mine.id);
	}
	$effect(() => { if (auth.user) void load(); });
</script>
<div class="page space-y-4">
	<h1 class="font-serif text-2xl text-[var(--color-primary)]">Mes notes</h1>
	{#each rows as r}
		<div class="card-surface flex items-center justify-between p-4">
			<div>
				<p class="font-medium">{r.evaluation.intitule}</p>
				<p class="text-sm text-[var(--color-muted)]">{formatDate(r.evaluation.date)} · coef {r.evaluation.coefficient}</p>
			</div>
			<p class="font-serif text-xl text-[var(--color-primary)]">{r.absent ? 'Absent' : (r.note ?? '—')}</p>
		</div>
	{/each}
</div>
