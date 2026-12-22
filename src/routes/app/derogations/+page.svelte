<script lang="ts">
	import { api, type DemandeDerogation } from '#lib/api';
	import { ui } from '#lib/stores/ui.svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import Card from '#lib/components/ui/Card.svelte';
	import EmptyState from '#lib/components/ui/EmptyState.svelte';
	import Input from '#lib/components/ui/Input.svelte';
	import Modal from '#lib/components/ui/Modal.svelte';
	import Skeleton from '#lib/components/ui/Skeleton.svelte';
	import { downloadBlob, formatDate } from '#lib/utils/format';

	let rows = $state<DemandeDerogation[]>([]);
	let loading = $state(true);
	let open = $state(false);
	let current = $state<DemandeDerogation | null>(null);
	let motif = $state('');
	let action = $state<'accorder' | 'refuser'>('accorder');

	async function load() {
		loading = true;
		rows = await api.getDerogations();
		loading = false;
	}

	function start(d: DemandeDerogation, a: 'accorder' | 'refuser') {
		current = d;
		action = a;
		motif = '';
		open = true;
	}

	async function decide() {
		if (!current) return;
		try {
			if (action === 'accorder') await api.accorderDerogation(current.id, motif);
			else await api.refuserDerogation(current.id, motif);
			ui.toast(action === 'accorder' ? 'Dérogation accordée' : 'Dérogation refusée', 'success');
			open = false;
			await load();
		} catch (e) {
			ui.toast(e instanceof Error ? e.message : 'Erreur', 'error');
		}
	}

	$effect(() => {
		void load();
	});
</script>

<div class="page space-y-4">
	<div class="flex flex-wrap items-center justify-between gap-3">
		<h1 class="font-serif text-2xl text-[var(--color-primary)]">Dérogations</h1>
		<Button variant="secondary" onclick={async () => downloadBlob(await api.exportDerogationsCsv(), 'derogations.csv')}>Exporter</Button>
	</div>
	{#if loading}
		<Skeleton class="h-40" />
	{:else if rows.length === 0}
		<EmptyState title="Aucune dérogation" description="Aucune demande n’a encore été enregistrée." />
	{:else}
		{#each rows as d (d.id)}
			<Card>
				<p class="font-semibold">{d.catechumene_nom}</p>
				<p class="text-sm text-[var(--color-muted)]">{d.site_nom} · {d.type === 'inscription' ? 'Inscription' : 'Réinscription'} · {formatDate(d.date_demande)} · {d.statut === 'en_attente' ? 'En attente' : d.statut === 'accordee' ? 'Accordée' : 'Refusée'}</p>
				{#if d.motif_decision}<p class="mt-1 text-sm">Motif : {d.motif_decision}</p>{/if}
				{#if d.statut === 'en_attente'}
					<div class="mt-3 flex gap-2">
						<Button onclick={() => start(d, 'accorder')}>Accorder</Button>
						<Button variant="danger" onclick={() => start(d, 'refuser')}>Refuser</Button>
					</div>
				{/if}
			</Card>
		{/each}
	{/if}
</div>

<Modal bind:open title={action === 'accorder' ? 'Accorder la dérogation' : 'Refuser la dérogation'}>
	<Input label="Motif obligatoire" bind:value={motif} />
	<Button class="mt-3 w-full" onclick={decide}>Confirmer</Button>
</Modal>
