<script lang="ts">
	import { api } from '#lib/api';
	import { auth } from '#lib/stores/auth.svelte';
	import SearchInput from '#lib/components/ui/SearchInput.svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import EnrollmentTable from '#lib/components/domain/EnrollmentTable.svelte';
	import Skeleton from '#lib/components/ui/Skeleton.svelte';
	import type { Enrollment } from '#lib/api/types';
	let rows = $state<Enrollment[]>([]);
	let q = $state('');
	let loading = $state(true);
	let presence = $state<Record<number, number>>({});
	let moyennes = $state<Record<number, number|null>>({});
	async function load() {
		loading = true;
		const classId = auth.user?.class_id;
		if (!classId) { loading = false; return; }
		const res = await api.getEnrollments({ class_id: classId, year_id: 2, q });
		rows = res.data;
		const results = await api.getResults({ class_id: classId, year_id: 2 });
		presence = Object.fromEntries(results.map((r) => [r.enrollment_id, r.taux_presence]));
		moyennes = Object.fromEntries(results.map((r) => [r.enrollment_id, r.moyenne]));
		loading = false;
	}
	$effect(() => { void q; if (auth.user) void load(); });
</script>
<div class="page space-y-4">
	<div class="flex flex-wrap items-center justify-between gap-3">
		<h1 class="font-serif text-2xl text-[var(--color-primary)]">Ma classe</h1>
		<a href="/app/catechumene/nouveau"><Button>Créer un catéchumène</Button></a>
	</div>
	<SearchInput bind:value={q} placeholder="Nom, prénom, identifiant…" />
	{#if loading}<Skeleton class="h-40" />
	{:else}<EnrollmentTable {rows} {presence} {moyennes} onopen={(e) => location.assign('/app/catechumenes?id=' + e.catechumene.id)} />{/if}
</div>
