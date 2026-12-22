<script lang="ts">
	import { api, type Paiement, type PaiementStatut, type PaiementType, type Site, type DirecteurPaiementsTotaux, type PaiementsDashboard } from '#lib/api';
	import { auth } from '#lib/stores/auth.svelte';
	import { ui } from '#lib/stores/ui.svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import Card from '#lib/components/ui/Card.svelte';
	import EmptyState from '#lib/components/ui/EmptyState.svelte';
	import Input from '#lib/components/ui/Input.svelte';
	import Modal from '#lib/components/ui/Modal.svelte';
	import SearchInput from '#lib/components/ui/SearchInput.svelte';
	import Select from '#lib/components/ui/Select.svelte';
	import Skeleton from '#lib/components/ui/Skeleton.svelte';
	import StatCard from '#lib/components/ui/StatCard.svelte';
	import { downloadBlob, formatDate, formatFcfa, openBlob } from '#lib/utils/format';

	let loading = $state(true);
	let error = $state('');
	let rows = $state<Paiement[]>([]);
	let sites = $state<Site[]>([]);
	let dash = $state<PaiementsDashboard | null>(null);
	let totaux = $state<DirecteurPaiementsTotaux | null>(null);
	let q = $state('');
	let siteId = $state('');
	let statut = $state('');
	let type = $state('');
	let from = $state('');
	let to = $state('');
	let cancelOpen = $state(false);
	let cancelId = $state(0);
	let motif = $state('');

	const isDirecteur = $derived(auth.user?.role === 'directeur');
	const canCancel = $derived(auth.user?.role === 'secretaire');
	const canCorrect = $derived(auth.user?.role === 'cure');
	function labelType(t: string) {
		return t === 'inscription' ? 'Inscription' : t === 'reinscription' ? 'Réinscription' : 'Dérogation';
	}
	function labelStatut(s: string) {
		return s === 'valide' ? 'Validé' : s === 'en_attente' ? 'En attente' : s === 'annule' ? 'Annulé' : 'Échoué';
	}

	async function load() {
		loading = true;
		error = '';
		try {
			if (isDirecteur) {
				totaux = await api.getDirecteurPaiementsTotaux();
			} else {
				sites = await api.getSites();
				dash = await api.getPaiementsDashboard();
				const res = await api.getPaiements({
					q: q || undefined,
					site_id: siteId ? Number(siteId) : undefined,
					statut: (statut || undefined) as PaiementStatut | undefined,
					type: (type || undefined) as PaiementType | undefined,
					from: from || undefined,
					to: to || undefined,
					per_page: 100
				});
				rows = res.data;
			}
		} catch (e) {
			error = e instanceof Error ? e.message : 'Erreur';
		} finally {
			loading = false;
		}
	}

	async function cancel() {
		try {
			if (canCorrect) await api.corrigerPaiementCure(cancelId, motif);
			else await api.annulerPaiement(cancelId, motif);
			ui.toast('Paiement annulé', 'success');
			cancelOpen = false;
			motif = '';
			await load();
		} catch (e) {
			ui.toast(e instanceof Error ? e.message : 'Erreur', 'error');
		}
	}

	$effect(() => {
		void q;
		void siteId;
		void statut;
		void type;
		void from;
		void to;
		if (auth.user) void load();
	});
</script>

<div class="page space-y-4">
	<h1 class="font-serif text-2xl text-[var(--color-primary)]">Paiements</h1>
	{#if loading}
		<Skeleton class="h-40" />
	{:else if error}
		<Card><p class="text-[var(--color-danger)]">{error}</p><Button class="mt-3" onclick={load}>Réessayer</Button></Card>
	{:else if isDirecteur && totaux}
		<div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
			<StatCard label="Encaissé" value={formatFcfa(totaux.encaisse_total)} />
			<StatCard label="Paiements" value={totaux.nombre_paiements} />
			<StatCard label="Dérogations accordées" value={totaux.nb_derogations} />
			<StatCard label="Réinscriptions en attente" value={totaux.reinscriptions_en_attente} />
		</div>
		<p class="text-sm text-[var(--color-muted)]">Totaux uniquement, sans détail nominatif.</p>
	{:else}
		{#if dash}
			<div class="grid gap-4 sm:grid-cols-3">
				<StatCard label="Encaissé" value={formatFcfa(dash.encaisse_total)} />
				<StatCard label="Dérogations à traiter" value={dash.nb_derogations} />
				<StatCard label="Réinscriptions en attente" value={dash.reinscriptions_en_attente} />
			</div>
			<Card title="Encaissé par site">
				{#each dash.par_site as s}
					<p class="text-sm">{s.nom} · {formatFcfa(s.total)} · {s.nombre} paiement(s)</p>
				{/each}
			</Card>
		{/if}
		<div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
			<SearchInput bind:value={q} placeholder="Nom, reçu, code…" />
			<Select label="Site" bind:value={siteId} options={[{ value: '', label: 'Tous' }, ...sites.map((s) => ({ value: String(s.id), label: s.nom }))]} />
			<Select label="Statut" bind:value={statut} options={[{ value: '', label: 'Tous' }, { value: 'valide', label: 'Validé' }, { value: 'en_attente', label: 'En attente' }, { value: 'annule', label: 'Annulé' }, { value: 'echoue', label: 'Échoué' }]} />
			<Select label="Type" bind:value={type} options={[{ value: '', label: 'Tous' }, { value: 'inscription', label: 'Inscription' }, { value: 'reinscription', label: 'Réinscription' }, { value: 'derogation', label: 'Dérogation' }]} />
			<Input label="Du" type="date" bind:value={from} />
			<Input label="Au" type="date" bind:value={to} />
		</div>
		<div class="flex gap-2">
			<Button variant="secondary" onclick={async () => downloadBlob(await api.exportPaiementsCsv({}), 'paiements.csv')}>Exporter CSV</Button>
		</div>
		{#if rows.length === 0}
			<EmptyState title="Aucun paiement" description="Aucun paiement ne correspond à ces filtres." />
		{:else}
			<div class="space-y-2">
				{#each rows as p (p.id)}
					<Card>
						<div class="flex flex-wrap items-start justify-between gap-3">
							<div>
								<p class="font-semibold">{p.catechumene_prenoms} {p.catechumene_nom}</p>
								<p class="text-sm text-[var(--color-muted)]">{p.numero_recu} · {p.code_inscription} · {formatDate(p.date_paiement)}</p>
								<p class="text-sm">{p.site_nom} · {labelType(p.type)} · {labelStatut(p.statut)} · {formatFcfa(p.montant_total)}</p>
							</div>
							<div class="flex flex-wrap gap-2">
								<Button variant="secondary" onclick={async () => openBlob(await api.downloadRecu(p.id))}>Reçu</Button>
								{#if auth.user?.role === 'secretaire'}
									<Button variant="secondary" onclick={async () => openBlob(await api.downloadFicheAcces(p.id))}>Fiche</Button>
								{/if}
								{#if canCorrect && p.statut === 'valide'}
									<Button variant="danger" onclick={() => { cancelId = p.id; cancelOpen = true; }}>Annuler</Button>
								{:else if canCancel && p.statut === 'valide' && p.annulation_secretaire_possible}
									<Button variant="danger" onclick={() => { cancelId = p.id; cancelOpen = true; }}>Annuler</Button>
								{:else if canCancel && p.statut === 'valide'}
									<p class="max-w-xs text-xs text-[var(--color-muted)]">Annulation impossible : une présence ou une note a déjà été saisie. La correction revient au curé.</p>
								{/if}
							</div>
						</div>
					</Card>
				{/each}
			</div>
		{/if}
	{/if}
</div>

<Modal bind:open={cancelOpen} title="Annuler le paiement">
	<Input label="Motif obligatoire" bind:value={motif} />
	<Button class="mt-3 w-full" variant="danger" onclick={cancel}>Confirmer l’annulation</Button>
</Modal>
