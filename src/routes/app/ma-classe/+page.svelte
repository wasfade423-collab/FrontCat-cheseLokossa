<script lang="ts">
	import { api } from '#lib/api';
	import { auth } from '#lib/stores/auth.svelte';
	import { ui } from '#lib/stores/ui.svelte';
	import SearchInput from '#lib/components/ui/SearchInput.svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import EnrollmentTable from '#lib/components/domain/EnrollmentTable.svelte';
	import EmptyState from '#lib/components/ui/EmptyState.svelte';
	import Input from '#lib/components/ui/Input.svelte';
	import Modal from '#lib/components/ui/Modal.svelte';
	import Skeleton from '#lib/components/ui/Skeleton.svelte';
	import type { CodeVerification, Enrollment } from '#lib/api/types';
	import { formatDate } from '#lib/utils/format';

	let rows = $state<Enrollment[]>([]);
	let q = $state('');
	let loading = $state(true);
	let presence = $state<Record<number, number>>({});
	let moyennes = $state<Record<number, number | null>>({});
	let verifyOpen = $state(false);
	let code = $state('');
	let verification = $state<CodeVerification | null>(null);
	let verifyError = $state('');

	async function load() {
		loading = true;
		const classId = auth.user?.class_id;
		if (!classId) {
			loading = false;
			return;
		}
		const res = await api.getEnrollments({ class_id: classId, year_id: 2, q });
		rows = res.data;
		const results = await api.getResults({ class_id: classId, year_id: 2 });
		presence = Object.fromEntries(results.map((r) => [r.enrollment_id, r.taux_presence]));
		moyennes = Object.fromEntries(results.map((r) => [r.enrollment_id, r.moyenne]));
		loading = false;
	}

	async function verify() {
		verifyError = '';
		verification = null;
		try {
			verification = await api.verifyInscriptionCode(code);
			ui.toast('Payé', 'success');
		} catch (e) {
			verifyError = e instanceof Error ? e.message : 'Code inconnu. Orientez la famille vers le secrétariat.';
			ui.toast(verifyError, 'error');
		}
	}

	$effect(() => {
		void q;
		if (auth.user) void load();
	});
</script>
<div class="page space-y-4">
	<div class="flex flex-wrap items-center justify-between gap-3">
		<h1 class="font-serif text-2xl text-[var(--color-primary)]">Ma classe</h1>
		<Button variant="secondary" onclick={() => { verifyOpen = true; verification = null; verifyError = ''; code = ''; }}>Vérifier un code</Button>
	</div>
	<SearchInput bind:value={q} placeholder="Nom, prénom, identifiant…" />
	{#if loading}<Skeleton class="h-40" />
	{:else if rows.length === 0}
		<EmptyState title="Aucun élève inscrit pour l'instant" description="Les inscriptions se font au secrétariat." />
	{:else}
		<EnrollmentTable {rows} {presence} {moyennes} onopen={(e) => location.assign('/app/catechumenes/' + e.catechumene.id)} />
	{/if}
</div>

<Modal bind:open={verifyOpen} title="Vérifier un code">
	<div class="space-y-3">
		<Input label="Code d’inscription" bind:value={code} placeholder="INS-2026-000123-XXXX" />
		<Button class="w-full" onclick={verify}>Vérifier</Button>
		{#if verification}
			<div class="rounded-xl bg-[var(--color-primary-50)] p-3 text-sm">
				<p class="font-semibold">Payé</p>
				<p>{verification.nom}</p>
				<p>{verification.classe}</p>
				<p>{formatDate(verification.date)}</p>
			</div>
		{:else if verifyError}
			<p class="text-sm text-[var(--color-danger)]">{verifyError}</p>
		{/if}
	</div>
</Modal>
