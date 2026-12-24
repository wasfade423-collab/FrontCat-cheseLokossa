<script lang="ts">
	import { api, type Classe, type Site, type ValidationRecord, type Year } from '#lib/api';
	import { ui } from '#lib/stores/ui.svelte';
	import Card from '#lib/components/ui/Card.svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import ConfirmDialog from '#lib/components/ui/ConfirmDialog.svelte';
	import Modal from '#lib/components/ui/Modal.svelte';
	import Input from '#lib/components/ui/Input.svelte';

	let classes = $state<Classe[]>([]);
	let sites = $state<Site[]>([]);
	let year = $state<Year | null>(null);
	let records = $state<ValidationRecord[]>([]);
	let confirmOpen = $state(false);
	let cancelOpen = $state(false);
	let motif = $state('');
	let pending = $state<{ scope: 'classe' | 'station' | 'paroisse'; id: number; label: string } | null>(null);

	function isValidated(scope: string, id: number) {
		return records.some((v) => v.scope === scope && v.id === id);
	}

	async function load() {
		const years = await api.getYears();
		year = years.find((y) => y.statut !== 'cloturee') || years.at(-1)!;
		classes = await api.getClasses({ year_id: year.id });
		sites = await api.getSites();
		records = await api.getValidations(year.id);
	}

	function ask(scope: 'classe' | 'station' | 'paroisse', id: number, label: string) {
		pending = { scope, id, label };
		confirmOpen = true;
	}

	function askCancel(scope: 'classe' | 'station' | 'paroisse', id: number, label: string) {
		pending = { scope, id, label };
		motif = '';
		cancelOpen = true;
	}

	async function doValidate() {
		if (!pending || !year) return;
		await api.validateScope({ scope: pending.scope, id: pending.id, year_id: year.id });
		ui.toast(pending.label + ' validé', 'success');
		await load();
	}

	async function doCancel() {
		if (!pending || !year) return;
		if (!motif.trim()) {
			ui.toast('Le motif est obligatoire', 'error');
			return;
		}
		try {
			await api.cancelValidation({
				scope: pending.scope,
				id: pending.id,
				year_id: year.id,
				motif
			});
			ui.toast('Validation annulée', 'success');
			cancelOpen = false;
			await load();
		} catch (e) {
			ui.toast(e instanceof Error ? e.message : 'Erreur', 'error');
		}
	}

	const closed = $derived(year?.statut === 'cloturee');
	$effect(() => {
		void load();
	});
</script>

<div class="page space-y-4">
	<h1 class="font-serif text-2xl text-[var(--color-primary)]">Validations</h1>
	<Card title="Par classe">
		<div class="space-y-2">
			{#each classes as c}
				<div
					class="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--color-border)] p-3"
					data-testid="validation-row"
					data-class-name={c.nom}
				>
					<span>{c.nom}</span>
					{#if isValidated('classe', c.id)}
						<div class="flex items-center gap-2">
							<span class="text-sm font-semibold text-[var(--color-success)]" data-testid="validation-status">Validé — verrouillé</span>
							{#if !closed}
								<Button variant="secondary" onclick={() => askCancel('classe', c.id, c.nom)}>Annuler la validation</Button>
							{/if}
						</div>
					{:else}
						<Button variant="secondary" data-testid="btn-valider" onclick={() => ask('classe', c.id, c.nom)}>Valider</Button>
					{/if}
				</div>
			{/each}
		</div>
	</Card>
	<Card title="Par station">
		{#each sites.filter((s) => !s.est_paroisse) as s}
			<div class="mb-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--color-border)] p-3">
				<span>{s.nom}</span>
				{#if isValidated('station', s.id)}
					<div class="flex items-center gap-2">
						<span class="text-sm font-semibold text-[var(--color-success)]">Validé — verrouillé</span>
						{#if !closed}
							<Button variant="secondary" onclick={() => askCancel('station', s.id, s.nom)}>Annuler la validation</Button>
						{/if}
					</div>
				{:else}
					<Button variant="secondary" onclick={() => ask('station', s.id, s.nom)}>Valider</Button>
				{/if}
			</div>
		{/each}
	</Card>
	<Card title="Paroisse">
		{#if isValidated('paroisse', 1)}
			<div class="flex flex-wrap items-center gap-2">
				<p class="font-semibold text-[var(--color-success)]">Validé — verrouillé</p>
				{#if !closed}
					<Button variant="secondary" onclick={() => askCancel('paroisse', 1, 'Paroisse')}>Annuler la validation</Button>
				{/if}
			</div>
		{:else}
			<Button onclick={() => ask('paroisse', 1, 'Paroisse')}>Valider la paroisse</Button>
		{/if}
	</Card>
</div>
<ConfirmDialog
	bind:open={confirmOpen}
	title="Confirmer la validation"
	message={'Valider ' + (pending?.label || '') + ' ? Les saisies de cette entité seront verrouillées.'}
	onconfirm={doValidate}
/>
<Modal bind:open={cancelOpen} title="Annuler la validation">
	<div class="space-y-3">
		<p class="text-sm text-[var(--color-muted)]">Annuler la validation de {pending?.label} ? Un motif est obligatoire.</p>
		<Input label="Motif" bind:value={motif} required />
		<Button class="w-full" onclick={doCancel}>Annuler la validation</Button>
	</div>
</Modal>
