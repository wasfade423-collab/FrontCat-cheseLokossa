<script lang="ts">
	import { api, type AttendanceWithSession, type Enrollment, type PresenceStatus, type Year } from '#lib/api';
	import { auth } from '#lib/stores/auth.svelte';
	import { formatDate } from '#lib/utils/format';
	import { fr } from '#lib/i18n/fr';
	import Badge from '#lib/components/ui/Badge.svelte';
	import EmptyState from '#lib/components/ui/EmptyState.svelte';
	import Skeleton from '#lib/components/ui/Skeleton.svelte';

	let rows = $state<AttendanceWithSession[]>([]);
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
			rows = await api.getAttendances(mine.id);
		} finally {
			loading = false;
		}
	}

	const tone = (s: PresenceStatus) => (s === 'present' ? 'success' : s === 'absent' ? 'danger' : 'warning');
	const typeLabel = (t: AttendanceWithSession['type']) => (t === 'messe' ? 'Messe' : 'Séance');

	$effect(() => {
		if (auth.user) void load();
	});
</script>

<div class="page space-y-4">
	<h1 class="font-serif text-2xl text-[var(--color-primary)]">Mes présences</h1>
	{#if loading}
		<Skeleton class="h-32" />
	{:else if rows.length === 0}
		<EmptyState title="Aucune présence" description="Vos présences aux séances et aux messes apparaîtront ici." />
	{:else}
		{#each rows as r (r.session_id)}
			<div class="card-surface flex items-center justify-between p-4">
				<div>
					<p class="font-medium">{r.intitule || typeLabel(r.type)}</p>
					<p class="text-sm text-[var(--color-muted)]">{formatDate(r.date)} · {typeLabel(r.type)}</p>
				</div>
				<Badge tone={tone(r.statut)}>{fr.presence[r.statut]}</Badge>
			</div>
		{/each}
	{/if}
</div>
