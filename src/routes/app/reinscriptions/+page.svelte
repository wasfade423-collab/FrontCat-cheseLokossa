<script lang="ts">
	import { api, type Enrollment, type InscriptionResult, type PaiementMode, type Site, type Tarifs, type Year } from '#lib/api';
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
	import { formatFcfa, openBlob } from '#lib/utils/format';

	let rows = $state<Enrollment[]>([]);
	let years = $state<Year[]>([]);
	let sites = $state<Site[]>([]);
	let tarifs = $state<Tarifs | null>(null);
	let q = $state('');
	let siteId = $state('');
	let levelId = $state('');
	let loading = $state(true);
	let open = $state(false);
	let current = $state<Enrollment | null>(null);
	let payeInscription = $state(true);
	let payeCarte = $state(false);
	let mode = $state<PaiementMode>('especes');
	let datePaiement = $state(new Date().toISOString().slice(0, 10));
	let derogation = $state(false);
	let result = $state<InscriptionResult | null>(null);

	const canPay = $derived(auth.user?.role === 'secretaire');

	async function load() {
		loading = true;
		years = await api.getYears();
		const year =
			years.find((y) => y.statut === 'ouverte' || y.statut === 'en_deliberation') ||
			years.find((y) => y.statut === 'preparee') ||
			years.at(-1)!;
		sites = await api.getSites();
		if (auth.user?.role === 'secretaire' || auth.user?.role === 'cure') {
			tarifs = await api.getTarifs(year.id).catch(() => null);
		}
		const level = levelId === '' ? undefined : Number(levelId);
		const res = await api.getEnrollments({
			statut: 'en_attente_paiement',
			site_id: siteId ? Number(siteId) : undefined,
			level_id: Number.isFinite(level) ? level : undefined,
			q: q || undefined,
			per_page: 500
		});
		rows = res.data.filter((e) => e.statut === 'en_attente_paiement');
		loading = false;
	}

	function start(e: Enrollment) {
		current = e;
		payeInscription = true;
		payeCarte = false;
		derogation = false;
		result = null;
		open = true;
	}

	async function encaisser() {
		if (!current) return;
		try {
			result = await api.createReinscription({
				enrollment_id: current.id,
				paye_inscription: payeInscription,
				paye_carte: payeCarte,
				mode: derogation ? 'derogation' : mode,
				date_paiement: datePaiement
			});
			ui.toast(derogation ? 'Dérogation demandée' : 'Réinscription encaissée', 'success');
			await load();
		} catch (e) {
			ui.toast(e instanceof Error ? e.message : 'Erreur', 'error');
		}
	}

	$effect(() => {
		void q;
		void siteId;
		void levelId;
		if (auth.user) void load();
	});
</script>

<div class="page space-y-4">
	<h1 class="font-serif text-2xl text-[var(--color-primary)]">Réinscriptions</h1>
	<p class="text-sm text-[var(--color-muted)]">Catéchumènes en attente de paiement. Ils restent invisibles pour le catéchiste tant que le paiement n’est pas enregistré.</p>
	<div class="grid gap-3 sm:grid-cols-3">
		<SearchInput bind:value={q} placeholder="Nom, prénom, identifiant…" />
		<Select label="Site" bind:value={siteId} options={[{ value: '', label: 'Tous' }, ...sites.map((s) => ({ value: String(s.id), label: s.nom }))]} />
		<Select label="Niveau" bind:value={levelId} options={[{ value: '', label: 'Tous' }, ...[1, 2, 3, 4, 5].map((n) => ({ value: String(n), label: 'Niveau ' + n }))]} />
	</div>
	{#if loading}
		<Skeleton class="h-40" />
	{:else if rows.length === 0}
		<EmptyState title="Aucune réinscription en attente" description="Toutes les inscriptions de l’année sont à jour." />
	{:else}
		{#each rows as e (e.id)}
			<Card>
				<div class="flex flex-wrap items-center justify-between gap-3">
					<div>
						<p class="font-semibold">{e.catechumene.prenoms} {e.catechumene.nom}</p>
						<p class="text-sm text-[var(--color-muted)]">{e.catechumene.identifiant} · Niveau {e.level_id} · {years.find((y) => y.id === e.year_id)?.libelle ?? ''}</p>
					</div>
					{#if canPay}<Button onclick={() => start(e)}>Encaisser</Button>{/if}
				</div>
			</Card>
		{/each}
	{/if}
</div>

<Modal bind:open title="Encaisser la réinscription">
	{#if result}
		<p class="text-sm">Nouveau code :</p>
		<p class="font-mono text-2xl font-semibold text-[var(--color-primary)]">{result.paiement.code_inscription}</p>
		<div class="mt-3 flex flex-wrap gap-2">
			<Button onclick={() => navigator.clipboard.writeText(result!.paiement.code_inscription)}>Copier le code</Button>
			<Button variant="secondary" onclick={async () => openBlob(await api.downloadRecu(result!.paiement.id))}>Imprimer le reçu</Button>
		</div>
	{:else}
		<div class="space-y-3">
			<label class="flex items-center gap-2 text-sm"><input type="checkbox" bind:checked={payeInscription} class="h-5 w-5" /> Inscription · {formatFcfa(tarifs?.frais_inscription)}</label>
			<label class="flex items-center gap-2 text-sm"><input type="checkbox" bind:checked={payeCarte} class="h-5 w-5" /> Carte · {formatFcfa(tarifs?.frais_carte)}</label>
			<Select label="Mode" bind:value={mode} options={[{ value: 'especes', label: 'Espèces' }, { value: 'mobile_money', label: 'Mobile money' }, { value: 'autre', label: 'Autre' }]} />
			<Input label="Date" type="date" bind:value={datePaiement} />
			<label class="flex items-center gap-2 text-sm"><input type="checkbox" bind:checked={derogation} class="h-5 w-5" /> Dérogation demandée</label>
			<Button class="w-full" onclick={encaisser}>Confirmer</Button>
		</div>
	{/if}
</Modal>
