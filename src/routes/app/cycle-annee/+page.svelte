<script lang="ts">
	import { api, type ClosureIssue, type ClosureRecap, type Year } from '#lib/api';
	import { ui } from '#lib/stores/ui.svelte';
	import YearStatusStepper from '#lib/components/domain/YearStatusStepper.svelte';
	import ClosureCheckList from '#lib/components/domain/ClosureCheckList.svelte';
	import Card from '#lib/components/ui/Card.svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import ConfirmDialog from '#lib/components/ui/ConfirmDialog.svelte';
	let year = $state<Year | null>(null);
	let issues = $state<ClosureIssue[]>([]);
	let recap = $state<ClosureRecap | null>(null);
	let launchRecap = $state<{ payees: number; attente: number } | null>(null);
	let confirmClose = $state(false);
	async function load() {
		const years = await api.getYears();
		year =
			years.find((y) => y.statut === 'ouverte' || y.statut === 'en_deliberation') ||
			years.find((y) => y.statut === 'preparee') ||
			years.at(-1)!;
		issues = await api.closureCheck(year.id);
	}
	async function close() {
		try {
			recap = await api.closeYear(year!.id);
			ui.toast('Année clôturée', 'success');
			await load();
		} catch (e) {
			ui.toast(e instanceof Error ? e.message : 'Clôture impossible', 'error');
			await load();
		}
	}
	$effect(() => { void load(); });
</script>
<div class="page space-y-4">
	<h1 class="font-serif text-2xl text-[var(--color-primary)]">Cycle de l'année</h1>
	{#if year}
		<YearStatusStepper status={year.statut} />
		<div class="flex flex-wrap gap-2">
			<Button variant="secondary" onclick={async () => {
				try {
					const res = await api.launchYear(year!.id);
					year = res.year;
					launchRecap = { payees: res.reinscriptions_payees, attente: res.reinscriptions_en_attente };
					ui.toast('Année lancée', 'success');
					await load();
				} catch (e) {
					ui.toast(e instanceof Error ? e.message : 'Lancement impossible', 'error');
				}
			}}>Lancer l'année</Button>
			<Button variant="secondary" onclick={async () => { year = await api.openDeliberation(year!.id); ui.toast('Délibération ouverte', 'success'); }}>Ouvrir la délibération</Button>
			<Button disabled={issues.length > 0} onclick={() => (confirmClose = true)}>Clôturer</Button>
		</div>
		<Card title="Contrôle avant clôture" subtitle={issues.length + ' anomalie(s)'}>
			<ClosureCheckList {issues} />
		</Card>
		{#if launchRecap}
			<Card title="Récapitulatif du lancement">
				<p>{launchRecap.payees} réinscription{launchRecap.payees > 1 ? 's' : ''} payée{launchRecap.payees > 1 ? 's' : ''}, {launchRecap.attente} en attente de paiement</p>
			</Card>
		{/if}
		{#if recap}
			<Card title="Récapitulatif de clôture">
				<p>{recap.promus} promus · {recap.maintenus} maintenus · {recap.archives} archivés (niveau 5)</p>
				<p class="text-sm text-[var(--color-muted)]">{recap.attestations} attestation(s) générée(s)</p>
			</Card>
		{/if}
	{/if}
</div>
<ConfirmDialog bind:open={confirmClose} title="Clôturer l'année ?" message="Cette action verrouille l'année et lance les promotions." confirmLabel="Clôturer" danger onconfirm={close} />
