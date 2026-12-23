<script lang="ts">
	import { api, ApiClientError, type InscriptionResult, type ParentLien, type PaiementMode, type Site, type Tarifs, type User } from '#lib/api';
	import { ui } from '#lib/stores/ui.svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import Input from '#lib/components/ui/Input.svelte';
	import Select from '#lib/components/ui/Select.svelte';
	import Card from '#lib/components/ui/Card.svelte';
	import { formatFcfa, openBlob } from '#lib/utils/format';
	import {
		catechumeneBaptismDateError,
		catechumeneBirthDateError,
		maxCatechumeneBirthDateIso,
		todayIso
	} from '#lib/utils/dates';

	let step = $state(1);
	let nom = $state('');
	let prenoms = $state('');
	let date_naissance = $state('');
	let lieu_naissance = $state('Cotonou');
	let sexe = $state<'M' | 'F'>('M');
	let est_baptise = $state<boolean | null>(null);
	let date_bapteme = $state('');
	let paroisse_bapteme = $state('Paroisse Saint-Joseph');
	let photo = $state('');
	let dup = $state(false);
	let force = $state(false);

	let parentMode = $state<'existant' | 'nouveau'>('nouveau');
	let parentSearch = $state('');
	let parentHits = $state<User[]>([]);
	let selectedParent = $state<User | null>(null);
	let pNom = $state('');
	let pPrenoms = $state('');
	let pEmail = $state('');
	let pTel = $state('');
	let lien = $state<ParentLien>('mere');

	let sites = $state<Site[]>([]);
	let siteId = $state(1);
	let levelId = $state(1);
	let classeNom = $state('');

	let tarifs = $state<Tarifs | null>(null);
	let payeInscription = $state(true);
	let payeCarte = $state(true);
	let mode = $state<PaiementMode>('especes');
	let datePaiement = $state(new Date().toISOString().slice(0, 10));
	let derogation = $state(false);

	let result = $state<InscriptionResult | null>(null);
	let loading = $state(false);
	let naissanceError = $state('');
	let baptemeError = $state('');
	const today = todayIso();
	const maxNaissance = maxCatechumeneBirthDateIso(today);

	function validateCatechumeneDates(): boolean {
		naissanceError = '';
		baptemeError = '';
		const birthError = catechumeneBirthDateError(date_naissance, today);
		if (birthError) {
			naissanceError = birthError;
			return false;
		}
		if (est_baptise === true) {
			const baptismError = catechumeneBaptismDateError(date_bapteme, date_naissance, today);
			if (baptismError) {
				baptemeError = baptismError;
				return false;
			}
		}
		return true;
	}

	async function init() {
		sites = await api.getSites();
		const years = await api.getYears();
		const year = years.find((y) => y.statut === 'ouverte') ?? years.at(-1)!;
		tarifs = await api.getTarifs(year.id);
		await refreshClasse();
	}

	async function refreshClasse() {
		const years = await api.getYears();
		const year = years.find((y) => y.statut === 'ouverte') ?? years.at(-1)!;
		const classes = await api.getClasses({ year_id: year.id, site_id: Number(siteId), level_id: Number(levelId) });
		classeNom = classes[0]?.nom ?? 'Aucune classe pour ce site et ce niveau';
	}

	async function searchParent() {
		parentHits = await api.searchParents(parentSearch);
	}

	async function next() {
		if (step === 1) {
			if (!nom.trim() || !prenoms.trim() || !date_naissance) {
				ui.toast('Renseignez le nom, les prénoms et la date de naissance', 'error');
				return;
			}
			if (!validateCatechumeneDates()) return;
			if (est_baptise === null) {
				ui.toast('Indiquez si le catéchumène est baptisé', 'error');
				return;
			}
			dup = await api.checkDuplicate(nom, date_naissance);
			if (dup && !force) {
				ui.toast('Cette personne existe déjà. Voulez-vous la réinscrire ?', 'warning');
				return;
			}
			step = 2;
			return;
		}
		if (step === 2) {
			if (parentMode === 'existant' && !selectedParent) {
				ui.toast('Sélectionnez un parent existant', 'error');
				return;
			}
			if (parentMode === 'nouveau' && (!pNom.trim() || !pPrenoms.trim() || !pEmail.trim())) {
				ui.toast('Renseignez le nom, les prénoms et l’e-mail du parent', 'error');
				return;
			}
			step = 3;
			await refreshClasse();
			return;
		}
		if (step === 3) {
			step = 4;
			return;
		}
	}

	async function submit() {
		if (!validateCatechumeneDates()) {
			step = 1;
			return;
		}
		loading = true;
		try {
			result = await api.createInscription({
				catechumene: {
					nom,
					prenoms,
					date_naissance,
					lieu_naissance,
					sexe,
					est_baptise: est_baptise === true,
					date_bapteme: date_bapteme || undefined,
					paroisse_bapteme: paroisse_bapteme || undefined,
					photo: photo || undefined
				},
				parent:
					parentMode === 'existant' && selectedParent
						? { parent_id: selectedParent.id, lien }
						: { nom: pNom, prenoms: pPrenoms, email: pEmail, telephone: pTel, lien },
				site_id: Number(siteId),
				level_id: Number(levelId),
				paiement: {
					paye_inscription: payeInscription,
					paye_carte: payeCarte,
					mode: derogation ? 'derogation' : mode,
					date_paiement: datePaiement
				},
				force
			});
			ui.toast(derogation ? 'Demande de dérogation transmise au curé' : 'Inscription enregistrée', 'success');
		} catch (e) {
			if (e instanceof ApiClientError && e.status === 409) {
				dup = true;
				ui.toast(e.message, 'warning');
			} else {
				ui.toast(e instanceof Error ? e.message : 'Erreur', 'error');
			}
		} finally {
			loading = false;
		}
	}

	function resetForm() {
		result = null;
		step = 1;
		nom = '';
		prenoms = '';
		date_naissance = '';
		date_bapteme = '';
		dup = false;
		force = false;
		selectedParent = null;
		pNom = '';
		pPrenoms = '';
		pEmail = '';
		pTel = '';
		payeCarte = true;
		derogation = false;
		est_baptise = null;
		naissanceError = '';
		baptemeError = '';
	}

	$effect(() => {
		void init();
	});
	$effect(() => {
		const site = Number(siteId);
		const level = Number(levelId);
		void (async () => {
			const years = await api.getYears();
			const year = years.find((y) => y.statut === 'ouverte') ?? years.at(-1)!;
			const classes = await api.getClasses({ year_id: year.id, site_id: site, level_id: level });
			if (Number(siteId) === site && Number(levelId) === level) {
				classeNom = classes[0]?.nom ?? 'Aucune classe pour ce site et ce niveau';
			}
		})();
	});
</script>

<div class="page max-w-2xl space-y-4">
	<h1 class="font-serif text-2xl text-[var(--color-primary)]">Nouvelle inscription</h1>
	{#if result}
		<Card title="Inscription enregistrée">
			<p class="text-sm text-[var(--color-muted)]">Code d’inscription à remettre à la famille</p>
			<p class="mt-2 font-mono text-3xl font-semibold text-[var(--color-primary)]">{result.paiement.code_inscription}</p>
			<p class="mt-2 text-sm">Reçu n° {result.paiement.numero_recu}</p>
			<div class="mt-4 rounded-xl bg-[var(--color-primary-50)] p-4 font-mono text-sm">
				<p>Catéchumène : <strong>{result.catechumene.identifiant}</strong></p>
				<p>Mot de passe temporaire : <strong>{result.mot_de_passe_temporaire}</strong></p>
				{#if result.parent}
					<p class="mt-2">Parent : <strong>{result.parent.user.identifiant}</strong></p>
					{#if result.parent.mot_de_passe_temporaire}
						<p>Mot de passe parent : <strong>{result.parent.mot_de_passe_temporaire}</strong></p>
					{/if}
				{/if}
			</div>
			<div class="mt-4 flex flex-wrap gap-2">
				<Button onclick={() => navigator.clipboard.writeText(result!.paiement.code_inscription).then(() => ui.toast('Code copié', 'success'))}>Copier le code</Button>
				<Button variant="secondary" onclick={async () => openBlob(await api.downloadRecu(result!.paiement.id))}>Imprimer le reçu</Button>
				<Button variant="secondary" onclick={async () => openBlob(await api.downloadFicheAcces(result!.paiement.id))}>Imprimer la fiche d’accès</Button>
				{#if result.paiement.paye_carte && result.paiement.statut === 'valide'}
					<Button variant="secondary" onclick={async () => openBlob(await api.downloadCarte(result!.catechumene.id))}>Imprimer la carte</Button>
				{/if}
				<Button variant="ghost" onclick={resetForm}>Nouvelle inscription</Button>
			</div>
		</Card>
	{:else}
		<div class="flex gap-2 text-xs font-semibold">
			{#each ['Catéchumène', 'Parent', 'Site et niveau', 'Paiement'] as label, i}
				<span class="rounded-full px-3 py-1 {step === i + 1 ? 'bg-[var(--color-primary)] text-white' : 'bg-[var(--color-primary-50)]'}">{i + 1}. {label}</span>
			{/each}
		</div>
		<Card title={step === 1 ? 'Identité du catéchumène' : step === 2 ? 'Parent / tuteur' : step === 3 ? 'Site et niveau' : 'Paiement'}>
			{#if step === 1}
				<div class="space-y-3">
					<Input label="Nom" bind:value={nom} required />
					<Input label="Prénoms" bind:value={prenoms} required />
					<Input
						label="Date de naissance"
						type="date"
						bind:value={date_naissance}
						max={maxNaissance}
						error={naissanceError}
						required
					/>
					<Input label="Lieu de naissance" bind:value={lieu_naissance} required />
					<Select label="Sexe" bind:value={sexe} options={[{ value: 'M', label: 'Masculin' }, { value: 'F', label: 'Féminin' }]} />
					<fieldset class="space-y-2">
						<legend class="text-sm font-medium">Baptême</legend>
						<label class="flex items-center gap-2 text-sm"><input type="radio" name="bapteme" checked={est_baptise === true} onchange={() => (est_baptise = true)} class="h-5 w-5" /> Baptisé</label>
						<label class="flex items-center gap-2 text-sm"><input type="radio" name="bapteme" checked={est_baptise === false} onchange={() => (est_baptise = false)} class="h-5 w-5" /> Non baptisé</label>
					</fieldset>
					{#if est_baptise === true}
						<Input
							label="Date de baptême"
							type="date"
							bind:value={date_bapteme}
							min={date_naissance || undefined}
							max={today}
							error={baptemeError}
						/>
						<Input label="Paroisse de baptême" bind:value={paroisse_bapteme} />
					{/if}
					<Input label="Photo (URL facultative)" bind:value={photo} />
					{#if dup}
						<p class="text-sm text-[var(--color-warning)]">Cette personne existe déjà. Voulez-vous la réinscrire ?</p>
						<label class="flex items-center gap-2 text-sm"><input type="checkbox" bind:checked={force} class="h-5 w-5" /> Continuer malgré le doublon (nouvelle fiche)</label>
						<a class="text-sm font-semibold text-[var(--color-primary)]" href="/app/reinscriptions">Ouvrir les réinscriptions</a>
					{/if}
				</div>
			{:else if step === 2}
				<div class="mb-3 flex flex-wrap gap-2">
					<button class="rounded-lg px-3 py-1 text-sm {parentMode === 'existant' ? 'bg-[var(--color-primary)] text-white' : 'bg-[var(--color-primary-50)]'}" onclick={() => (parentMode = 'existant')}>Parent existant</button>
					<button class="rounded-lg px-3 py-1 text-sm {parentMode === 'nouveau' ? 'bg-[var(--color-primary)] text-white' : 'bg-[var(--color-primary-50)]'}" onclick={() => (parentMode = 'nouveau')}>Nouveau parent</button>
				</div>
				{#if parentMode === 'existant'}
					<div class="flex gap-2">
						<Input label="E-mail ou téléphone" bind:value={parentSearch} />
						<Button variant="secondary" onclick={searchParent}>Chercher</Button>
					</div>
					{#each parentHits as p}
						<button class="mt-2 block w-full rounded-xl border p-2 text-left text-sm" onclick={() => (selectedParent = p)}>
							{p.prenoms} {p.nom} · {p.email} {selectedParent?.id === p.id ? '✓' : ''}
						</button>
					{/each}
				{:else}
					<div class="space-y-2">
						<Input label="Nom du parent" bind:value={pNom} />
						<Input label="Prénoms du parent" bind:value={pPrenoms} />
						<Input label="E-mail du parent" type="email" bind:value={pEmail} />
						<Input label="Téléphone" bind:value={pTel} />
					</div>
				{/if}
				<Select label="Lien" bind:value={lien} options={[{ value: 'pere', label: 'Père' }, { value: 'mere', label: 'Mère' }, { value: 'tuteur', label: 'Tuteur' }, { value: 'autre', label: 'Autre' }]} />
			{:else if step === 3}
				<div class="space-y-3">
					<Select label="Site" bind:value={siteId} options={sites.map((s) => ({ value: s.id, label: s.nom }))} />
					<Select label="Niveau" bind:value={levelId} options={[1, 2, 3, 4, 5].map((n) => ({ value: n, label: 'Niveau ' + n }))} />
					<p class="rounded-xl bg-[var(--color-primary-50)] p-3 text-sm">Classe déduite : <strong>{classeNom}</strong></p>
				</div>
			{:else}
				<div class="space-y-3">
					<p class="text-sm text-[var(--color-muted)]">Montants issus des tarifs de l’année, non modifiables.</p>
					<label class="flex items-center gap-2 text-sm"><input type="checkbox" bind:checked={payeInscription} class="h-5 w-5" /> Inscription · {formatFcfa(tarifs?.frais_inscription)}</label>
					<label class="flex items-center gap-2 text-sm"><input type="checkbox" bind:checked={payeCarte} class="h-5 w-5" /> Carte · {formatFcfa(tarifs?.frais_carte)}</label>
					<p class="font-semibold">Total : {formatFcfa((payeInscription ? tarifs?.frais_inscription ?? 0 : 0) + (payeCarte ? tarifs?.frais_carte ?? 0 : 0))}</p>
					<Select label="Mode" bind:value={mode} options={[{ value: 'especes', label: 'Espèces' }, { value: 'mobile_money', label: 'Mobile money' }, { value: 'autre', label: 'Autre' }]} />
					<Input label="Date de paiement" type="date" bind:value={datePaiement} />
					<label class="flex items-center gap-2 text-sm"><input type="checkbox" bind:checked={derogation} class="h-5 w-5" /> Dérogation demandée</label>
					<div class="rounded-xl border border-[var(--color-border)] p-3 text-sm">
						<p class="font-semibold">Récapitulatif</p>
						<p>{prenoms} {nom} · Niveau {levelId} · {classeNom}</p>
						<p>{parentMode === 'existant' ? `${selectedParent?.prenoms ?? ''} ${selectedParent?.nom ?? ''}` : `${pPrenoms} ${pNom}`}</p>
					</div>
				</div>
			{/if}
			<div class="mt-5 flex justify-between">
				{#if step > 1}<Button variant="ghost" onclick={() => (step -= 1)}>Retour</Button>{:else}<span></span>{/if}
				{#if step < 4}
					<Button onclick={next}>Continuer</Button>
				{:else}
					<Button onclick={submit} disabled={loading}>{loading ? 'Enregistrement…' : 'Enregistrer l’inscription'}</Button>
				{/if}
			</div>
		</Card>
	{/if}
</div>
