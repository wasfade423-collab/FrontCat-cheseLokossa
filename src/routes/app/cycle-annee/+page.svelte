<script lang="ts">
	import { api, isBlockingClosureIssue, type ClosureIssue, type ClosureRecap, type Year } from '#lib/api';
	import { ui } from '#lib/stores/ui.svelte';
	import YearStatusStepper from '#lib/components/domain/YearStatusStepper.svelte';
	import ClosureCheckList from '#lib/components/domain/ClosureCheckList.svelte';
	import Card from '#lib/components/ui/Card.svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import ConfirmDialog from '#lib/components/ui/ConfirmDialog.svelte';
	import { fr } from '#lib/i18n/fr';

	let years = $state<Year[]>([]);
	let year = $state<Year | null>(null);
	let issues = $state<ClosureIssue[]>([]);
	let recap = $state<ClosureRecap | null>(null);
	let closedYear = $state<Year | null>(null);
	let launchRecap = $state<{ payees: number; attente: number } | null>(null);
	let confirmClose = $state(false);

	const nextPrepared = $derived(years.find((y) => y.statut === 'preparee') ?? null);
	const showClosureCheck = $derived(year?.statut === 'ouverte' || year?.statut === 'en_deliberation');
	const blockingIssues = $derived(issues.filter(isBlockingClosureIssue));
	const warningIssues = $derived(issues.filter((issue) => !isBlockingClosureIssue(issue)));
	const closureSubtitle = $derived(
		blockingIssues.length > 0
			? blockingIssues.length + ' anomalie(s)'
			: warningIssues.length > 0
				? warningIssues.length + ' avertissement(s)'
				: '0 anomalie(s)'
	);

	async function load(preferredId?: number) {
		years = await api.getYears();
		const preferred = preferredId ? years.find((y) => y.id === preferredId) : null;
		year =
			preferred ||
			years.find((y) => y.statut === 'ouverte' || y.statut === 'en_deliberation') ||
			years.find((y) => y.statut === 'preparee') ||
			years.at(-1)!;
		issues =
			year.statut === 'ouverte' || year.statut === 'en_deliberation'
				? await api.closureCheck(year.id)
				: [];
	}

	async function close() {
		if (!year) return;
		const closingId = year.id;
		try {
			recap = await api.closeYear(closingId);
			closedYear = { ...year, statut: 'cloturee' };
			ui.toast('Année clôturée', 'success');
			await load(closingId);
		} catch (e) {
			ui.toast(e instanceof Error ? e.message : 'Clôture impossible', 'error');
			await load(closingId);
		}
	}

	$effect(() => {
		void load();
	});
</script>

<div class="page space-y-4">
	<h1 class="font-serif text-2xl text-[var(--color-primary)]">Cycle de l'année</h1>
	{#if year}
		<p class="text-sm text-[var(--color-muted)]">
			Année affichée : <strong>{year.libelle}</strong> · {fr.yearStatus[year.statut]}
		</p>
		<YearStatusStepper status={year.statut} />
		<div class="flex flex-wrap gap-2">
			{#if year.statut === 'preparee'}
				<Button
					variant="secondary"
					onclick={async () => {
						try {
							const res = await api.launchYear(year!.id);
							year = res.year;
							launchRecap = { payees: res.reinscriptions_payees, attente: res.reinscriptions_en_attente };
							ui.toast('Année lancée', 'success');
							await load(res.year.id);
						} catch (e) {
							ui.toast(e instanceof Error ? e.message : 'Lancement impossible', 'error');
						}
					}}>Lancer l'année</Button
				>
			{/if}
			{#if year.statut === 'ouverte'}
				<Button
					variant="secondary"
					onclick={async () => {
						try {
							year = await api.openDeliberation(year!.id);
							ui.toast('Délibération ouverte', 'success');
							await load(year.id);
						} catch (e) {
							ui.toast(e instanceof Error ? e.message : 'Ouverture impossible', 'error');
						}
					}}>Ouvrir la délibération</Button
				>
			{/if}
			{#if year.statut === 'ouverte' || year.statut === 'en_deliberation'}
				<Button disabled={blockingIssues.length > 0} data-testid="btn-cloturer" onclick={() => (confirmClose = true)}>Clôturer</Button>
			{/if}
			{#if year.statut === 'cloturee' && nextPrepared}
				<Button variant="secondary" onclick={() => load(nextPrepared!.id)}>Voir l'année suivante ({nextPrepared.libelle})</Button>
			{/if}
		</div>

		{#if closedYear && recap}
			<Card title="Clôture réussie" subtitle={'Année ' + closedYear.libelle}>
				<p>{recap.promus} promus · {recap.maintenus} maintenus · {recap.archives} archivés (niveau 5)</p>
				<p class="text-sm text-[var(--color-muted)]">{recap.attestations} attestation(s) générée(s)</p>
				<p class="mt-2 text-sm">Les réinscriptions de l’année suivante sont en attente de paiement.</p>
			</Card>
		{/if}

		{#if showClosureCheck}
			<Card title="Contrôle avant clôture" subtitle={closureSubtitle}>
				<ClosureCheckList {issues} />
			</Card>
		{:else if year.statut === 'preparee'}
			<Card title="Année préparée">
				<p class="text-sm text-[var(--color-muted)]">
					Cette année n’est pas encore lancée. Les classes seront validées pendant l’année, pas à la clôture précédente.
				</p>
			</Card>
		{:else if year.statut === 'cloturee' && !recap}
			<Card title="Année clôturée">
				<p class="text-sm text-[var(--color-muted)]">L’année {year.libelle} est clôturée.</p>
			</Card>
		{/if}

		{#if launchRecap}
			<Card title="Récapitulatif du lancement">
				<p>{launchRecap.payees} réinscription{launchRecap.payees > 1 ? 's' : ''} payée{launchRecap.payees > 1 ? 's' : ''}, {launchRecap.attente} en attente de paiement</p>
			</Card>
		{/if}
	{/if}
</div>
<ConfirmDialog bind:open={confirmClose} title="Clôturer l'année ?" message="Cette action verrouille l'année et lance les promotions." confirmLabel="Clôturer" danger onconfirm={close} />
