<script lang="ts">
	import { api, type Classe, type Site } from '#lib/api';
	import { ui } from '#lib/stores/ui.svelte';
	import Card from '#lib/components/ui/Card.svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import ConfirmDialog from '#lib/components/ui/ConfirmDialog.svelte';
	let classes = $state<Classe[]>([]);
	let sites = $state<Site[]>([]);
	let validated = $state<Record<string, boolean>>({});
	let confirmOpen = $state(false);
	let pending = $state<{scope:'classe'|'station'|'paroisse'; id:number; label:string}|null>(null);
	async function load() {
		classes = await api.getClasses({ year_id: 2 });
		sites = await api.getSites();
	}
	function ask(scope:'classe'|'station'|'paroisse', id:number, label:string) {
		pending = { scope, id, label }; confirmOpen = true;
	}
	async function doValidate() {
		if (!pending) return;
		await api.validateScope({ scope: pending.scope, id: pending.id, year_id: 2 });
		validated = { ...validated, [pending.scope+'-'+pending.id]: true };
		ui.toast(pending.label + ' validé', 'success');
	}
	$effect(() => { void load(); });
</script>
<div class="page space-y-4">
	<h1 class="font-serif text-2xl text-[var(--color-primary)]">Validations</h1>
	<Card title="Par classe">
		<div class="space-y-2">
			{#each classes as c}
				<div class="flex items-center justify-between gap-2 rounded-xl border border-[var(--color-border)] p-3">
					<span>{c.nom}</span>
					{#if validated['classe-'+c.id]}<span class="text-sm font-semibold text-[var(--color-success)]">Validé ✓</span>
					{:else}<Button variant="secondary" onclick={() => ask('classe', c.id, c.nom)}>Valider</Button>{/if}
				</div>
			{/each}
		</div>
	</Card>
	<Card title="Par station">
		{#each sites.filter(s=>!s.est_paroisse) as s}
			<div class="mb-2 flex items-center justify-between gap-2 rounded-xl border border-[var(--color-border)] p-3">
				<span>{s.nom}</span>
				{#if validated['station-'+s.id]}<span class="text-sm font-semibold text-[var(--color-success)]">Validé ✓</span>
				{:else}<Button variant="secondary" onclick={() => ask('station', s.id, s.nom)}>Valider</Button>{/if}
			</div>
		{/each}
	</Card>
	<Card title="Paroisse">
		{#if validated['paroisse-1']}<p class="text-[var(--color-success)] font-semibold">Validé ✓</p>
		{:else}<Button onclick={() => ask('paroisse', 1, 'Paroisse')}>Valider la paroisse</Button>{/if}
	</Card>
</div>
<ConfirmDialog bind:open={confirmOpen} title="Confirmer la validation" message={'Valider ' + (pending?.label||'') + ' ?'} onconfirm={doValidate} />
