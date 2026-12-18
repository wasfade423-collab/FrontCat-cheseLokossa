<script lang="ts">
	import { api } from '#lib/api';
	import { auth } from '#lib/stores/auth.svelte';
	import { formatDate } from '#lib/utils/format';
	import Badge from '#lib/components/ui/Badge.svelte';
	let rows = $state<any[]>([]);
	async function load() {
		const enrs = await api.getEnrollments({ year_id: 2, q: auth.user?.identifiant });
		const mine = enrs.data.find((e) => e.catechumene.identifiant === auth.user?.identifiant) || enrs.data[0];
		if (!mine) return;
		rows = await api.getAttendances(mine.id);
	}
	$effect(() => { if (auth.user) void load(); });
</script>
<div class="page space-y-4">
	<h1 class="font-serif text-2xl text-[var(--color-primary)]">Mes présences</h1>
	{#each rows as r}
		<div class="card-surface flex items-center justify-between p-4">
			<div>
				<p class="font-medium">{r.session.intitule || r.session.type}</p>
				<p class="text-sm text-[var(--color-muted)]">{formatDate(r.session.date)}</p>
			</div>
			<Badge tone={r.statut==='present'?'success':r.statut==='absent'?'danger':'warning'}>{r.statut}</Badge>
		</div>
	{/each}
</div>
