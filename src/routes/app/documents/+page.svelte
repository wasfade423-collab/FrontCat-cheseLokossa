<script lang="ts">
	import { api } from '#lib/api';
	import { auth } from '#lib/stores/auth.svelte';
	import BulletinCard from '#lib/components/domain/BulletinCard.svelte';
	import { downloadBlob } from '#lib/utils/format';
	let enrollmentId = $state(0);
	let catechumeneId = $state(0);
	async function load() {
		const enrs = await api.getEnrollments({ year_id: 2 });
		const mine = enrs.data.find((e) => e.catechumene.identifiant === auth.user?.identifiant);
		if (mine) { enrollmentId = mine.id; catechumeneId = mine.catechumene.id; }
	}
	$effect(() => { if (auth.user) void load(); });
</script>
<div class="page space-y-4">
	<h1 class="font-serif text-2xl text-[var(--color-primary)]">Mes documents</h1>
	{#if enrollmentId}
		<BulletinCard title="Bulletin 2026-2027" subtitle="PDF" ondownload={async () => {
			const blob = await api.downloadBulletin(enrollmentId);
			const url = URL.createObjectURL(blob);
			window.open(url, '_blank');
		}} />
	{/if}
	<BulletinCard title="Attestation niveau 5" subtitle="Si parcours achevé" ondownload={async () => {
		if (!catechumeneId) return;
		const blob = await api.downloadAttestation(catechumeneId);
		window.open(URL.createObjectURL(blob), '_blank');
	}} />
</div>
