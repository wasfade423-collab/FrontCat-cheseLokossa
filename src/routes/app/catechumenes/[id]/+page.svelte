<script lang="ts">
	import { page } from '$app/state';
	import {
		api,
		type AttendanceWithSession,
		type Catechumene,
		type Classe,
		type Enrollment,
		type GradeWithEvaluation,
		type Level,
		type ResultRow,
		type Site,
		type User,
		type Year,
		type CatechumeneActivites,
		type Paiement,
		type StatutPaiementFamille
	} from '#lib/api';
	import { openBlob } from '#lib/utils/format';
	import { auth } from '#lib/stores/auth.svelte';
	import { ui } from '#lib/stores/ui.svelte';
	import Avatar from '#lib/components/ui/Avatar.svelte';
	import Badge from '#lib/components/ui/Badge.svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import Card from '#lib/components/ui/Card.svelte';
	import Input from '#lib/components/ui/Input.svelte';
	import Modal from '#lib/components/ui/Modal.svelte';
	import ProgressRing from '#lib/components/ui/ProgressRing.svelte';
	import Tabs from '#lib/components/ui/Tabs.svelte';
	import DecisionBadge from '#lib/components/domain/DecisionBadge.svelte';
	import { formatDate, formatName, formatPercent } from '#lib/utils/format';
	import {
		catechumeneBaptismDateError,
		catechumeneBirthDateError,
		maxCatechumeneBirthDateIso,
		todayIso
	} from '#lib/utils/dates';
	import { fr } from '#lib/i18n/fr';
	import { activeYear, bulletinAvailable, latestClosedYear } from '#lib/utils/years';

	const id = $derived(Number(page.params.id));
	let cat = $state<Catechumene | null>(null);
	let enrollment = $state<Enrollment | null>(null);
	let result = $state<ResultRow | null>(null);
	let classe = $state<Classe | null>(null);
	let site = $state<Site | null>(null);
	let catechiste = $state<User | null>(null);
	let level = $state<Level | null>(null);
	let attendances = $state<AttendanceWithSession[]>([]);
	let grades = $state<GradeWithEvaluation[]>([]);
	let history = $state<ResultRow[]>([]);
	let activites = $state<CatechumeneActivites | null>(null);
	let years = $state<Year[]>([]);
	let classes = $state<Classe[]>([]);
	let levels = $state<Level[]>([]);
	let tab = $state('presences');
	let loading = $state(true);
	let error = $state('');
	let contactOpen = $state(false);
	let contact = $state('');
	let email = $state('');
	let identiteOpen = $state(false);
	let editNom = $state('');
	let editPrenoms = $state('');
	let editDateNaissance = $state('');
	let editEstBaptise = $state(false);
	let editDateBapteme = $state('');
	let editNaissanceError = $state('');
	let editBaptemeError = $state('');
	const today = todayIso();
	const maxNaissance = maxCatechumeneBirthDateIso(today);
	let paiements = $state<Paiement[]>([]);
	let statutPaiement = $state<StatutPaiementFamille | null>(null);
	let bulletinEnrollment = $state<Enrollment | null>(null);
	const isSecretaire = $derived(auth.user?.role === 'secretaire' || auth.user?.role === 'cure');
	const bulletinLocked = $derived(!bulletinAvailable(years) || !bulletinEnrollment);

	async function load() {
		loading = true;
		error = '';
		try {
			cat = await api.getCatechumene(id);
			const [enrs, hist, ys, cls, lvls, sites] = await Promise.all([
				api.getEnrollments({ q: cat.identifiant, per_page: 100 }),
				auth.user?.role === 'secretaire' ? Promise.resolve([]) : api.getCatechumeneHistory(id),
				api.getYears(),
				api.getClasses({}),
				api.getLevels(),
				api.getSites()
			]);
			years = ys;
			classes = cls;
			levels = lvls;
			history = hist.filter((h) => {
				const c = cls.find((x) => x.id === h.class_id);
				return c && ys.find((y) => y.id === c.year_id)?.statut === 'cloturee';
			});
			const displayYear = activeYear(ys);
			const closedYear = latestClosedYear(ys);
			const mine = enrs.data.filter((e) => e.catechumene.id === id);
			enrollment =
				mine.find((e) => e.year_id === displayYear?.id) ??
				mine[0] ??
				null;
			bulletinEnrollment =
				closedYear != null ? (mine.find((e) => e.year_id === closedYear.id) ?? null) : null;
			if (enrollment) {
				classe = cls.find((c) => c.id === enrollment!.class_id) ?? null;
				site = sites.find((s) => s.id === enrollment!.site_id) ?? null;
				level = lvls.find((l) => l.id === enrollment!.level_id) ?? null;
				if (classe?.catechiste_id) {
					const users = await api.getUsers();
					catechiste = users.find((u) => u.id === classe?.catechiste_id) ?? null;
				}
				if (auth.user?.role !== 'secretaire' && auth.user?.role !== 'admin') {
					const results = await api.getResults({ class_id: enrollment.class_id, year_id: enrollment.year_id });
					result = results.find((r) => r.enrollment_id === enrollment!.id) ?? null;
					attendances = await api.getAttendances(enrollment.id);
					grades = await api.getGrades(enrollment.id);
					activites = await api.getCatechumeneActivites(id);
				} else if (auth.user?.role === 'secretaire') {
					statutPaiement = await api.getStatutPaiement(id);
					const pays = await api.getPaiements({ q: cat.identifiant, per_page: 50 });
					paiements = pays.data.filter((p) => p.catechumene_id === id);
				}
			}
			contact = cat.contact_tuteur;
			email = cat.email ?? '';
			editNom = cat.nom;
			editPrenoms = cat.prenoms;
			editDateNaissance = cat.date_naissance;
			editEstBaptise = cat.est_baptise;
			editDateBapteme = cat.date_bapteme ?? '';
			editNaissanceError = '';
			editBaptemeError = '';
		} catch (e) {
			error = e instanceof Error ? e.message : 'Erreur';
		} finally {
			loading = false;
		}
	}

	function yearLabel(r: ResultRow) {
		const cls = classes.find((c) => c.id === r.class_id);
		return years.find((y) => y.id === cls?.year_id)?.libelle ?? '';
	}

	async function saveContact() {
		if (!cat) return;
		try {
			cat = await api.updateCatechumeneContact(cat.id, {
				contact_tuteur: contact,
				email: email || undefined
			});
			ui.toast('Coordonnées mises à jour', 'success');
			contactOpen = false;
		} catch (e) {
			ui.toast(e instanceof Error ? e.message : 'Erreur', 'error');
		}
	}

	const canEditContact = $derived(
		auth.user?.role === 'catechiste' || auth.user?.role === 'cure' || auth.user?.role === 'responsable_local'
	);

	function openIdentite() {
		if (!cat) return;
		editNom = cat.nom;
		editPrenoms = cat.prenoms;
		editDateNaissance = cat.date_naissance;
		editEstBaptise = cat.est_baptise;
		editDateBapteme = cat.date_bapteme ?? '';
		editNaissanceError = '';
		editBaptemeError = '';
		identiteOpen = true;
	}

	async function saveIdentite() {
		if (!cat) return;
		editNaissanceError = '';
		editBaptemeError = '';
		const birthError = catechumeneBirthDateError(editDateNaissance, today);
		if (birthError) {
			editNaissanceError = birthError;
			return;
		}
		if (editEstBaptise) {
			const baptismError = catechumeneBaptismDateError(editDateBapteme, editDateNaissance, today);
			if (baptismError) {
				editBaptemeError = baptismError;
				return;
			}
		}
		try {
			cat = await api.updateCatechumeneIdentite(cat.id, {
				nom: editNom,
				prenoms: editPrenoms,
				date_naissance: editDateNaissance,
				est_baptise: editEstBaptise,
				date_bapteme: editEstBaptise ? editDateBapteme || null : null
			});
			ui.toast('Identité corrigée', 'success');
			identiteOpen = false;
		} catch (e) {
			ui.toast(e instanceof Error ? e.message : 'Erreur', 'error');
		}
	}

	$effect(() => {
		void id;
		if (auth.user) void load();
	});
</script>

<div class="page space-y-4">
	{#if loading}
		<p class="text-sm text-[var(--color-muted)]">Chargement…</p>
	{:else if error}
		<Card><p class="text-[var(--color-danger)]">{error}</p></Card>
	{:else if cat}
		<Card>
			<div class="flex flex-wrap items-start gap-4">
				<Avatar nom={cat.nom} prenoms={cat.prenoms} src={cat.photo_url} />
				<div class="min-w-0 flex-1">
					<h1 class="font-serif text-2xl text-[var(--color-primary)]">{formatName(cat.prenoms, cat.nom)}</h1>
					<p class="text-sm text-[var(--color-muted)]">
						{cat.identifiant}
						{#if level} · {level.libelle}{/if}
						{#if classe} · {classe.nom}{/if}
						{#if site} · {site.nom}{/if}
					</p>
					<p class="text-sm text-[var(--color-muted)]">
						Catéchiste : {catechiste ? formatName(catechiste.prenoms, catechiste.nom) : '—'}
					</p>
				</div>
				{#if canEditContact}
					<Button variant="secondary" onclick={() => (contactOpen = true)}>Corriger les coordonnées</Button>
				{/if}
				{#if auth.user?.role === 'cure' || auth.user?.role === 'directeur' || auth.user?.role === 'admin'}
					<Button
						variant="secondary"
						disabled={bulletinLocked}
						data-testid="btn-bulletin"
						onclick={async () => {
							if (!bulletinEnrollment || bulletinLocked) return;
							openBlob(await api.downloadBulletin(bulletinEnrollment.id));
						}}
					>
						Télécharger le bulletin
					</Button>
				{/if}
				{#if isSecretaire}
					<Button variant="secondary" onclick={openIdentite}>Corriger l’identité</Button>
				{/if}
			</div>
		</Card>

		<div class="grid gap-4 lg:grid-cols-2">
			<Card title="Identité">
				<dl class="grid gap-2 text-sm sm:grid-cols-2">
					<div><dt class="text-[var(--color-muted)]">Date de naissance</dt><dd>{formatDate(cat.date_naissance)}</dd></div>
					<div><dt class="text-[var(--color-muted)]">Lieu de naissance</dt><dd>{cat.lieu_naissance}</dd></div>
					<div><dt class="text-[var(--color-muted)]">Sexe</dt><dd>{cat.sexe === 'F' ? 'Féminin' : 'Masculin'}</dd></div>
					<div><dt class="text-[var(--color-muted)]">Contact parent / tuteur</dt><dd>{cat.contact_tuteur}</dd></div>
					<div><dt class="text-[var(--color-muted)]">E-mail</dt><dd>{cat.email || '—'}</dd></div>
					<div>
						<dt class="text-[var(--color-muted)]">Baptême</dt>
						<dd>
							{#if cat.est_baptise}
								Baptisé{cat.sexe === 'F' ? 'e' : ''} · {formatDate(cat.date_bapteme)} · {cat.paroisse_bapteme}
							{:else}Non baptisé{cat.sexe === 'F' ? 'e' : ''}{/if}
						</dd>
					</div>
				</dl>
			</Card>
			{#if auth.user?.role === 'secretaire'}
				<Card title="Paiement">
					<p>{statutPaiement?.paye ? 'Payé' : 'En attente de paiement'}</p>
					{#if statutPaiement?.code_inscription}<p class="font-mono text-sm">{statutPaiement.code_inscription}</p>{/if}
					<div class="mt-3 space-y-2">
						{#each paiements as p (p.id)}
							<div class="flex flex-wrap items-center justify-between gap-2 text-sm">
								<span>{p.numero_recu} · {p.statut}</span>
								<Button variant="secondary" onclick={async () => openBlob(await api.downloadRecu(p.id))}>Réimprimer le reçu</Button>
							</div>
						{/each}
					</div>
				</Card>
			{:else}
			<Card title="Indicateurs de l'année">
				<div class="flex flex-wrap items-center gap-6">
					<ProgressRing value={result?.taux_presence ?? 0} />
					<div class="space-y-2">
						<p>Moyenne pondérée provisoire : <strong>{result?.moyenne ?? '—'}</strong></p>
						<p class="flex items-center gap-2">Décision automatique : <DecisionBadge decision={result?.decision_auto ?? null} /></p>
						{#if result}
							<p class="text-sm text-[var(--color-muted)]">
								Catéchèse {formatPercent(result.taux_presence_catechese, 1)}
								· Mouvement {result.taux_mouvements == null ? '—' : formatPercent(result.taux_mouvements, 1)}
								· Global {formatPercent(result.taux_presence, 1)}
							</p>
							{#if result.motif_auto}<p class="text-sm text-[var(--color-danger)]">{result.motif_auto}</p>{/if}
						{/if}
					</div>
				</div>
			</Card>
			{/if}
		</div>

		{#if auth.user?.role !== 'secretaire'}
		<Tabs
			bind:value={tab}
			tabs={[
				{ id: 'presences', label: 'Présences' },
				{ id: 'notes', label: 'Notes' },
				{ id: 'activites', label: 'Mouvements & événements' },
				{ id: 'historique', label: 'Historique' }
			]}
		/>

		{#if tab === 'presences'}
			<div class="space-y-2">
				{#each attendances as a (a.session_id)}
					<div class="card-surface flex items-center justify-between p-4">
						<div>
							<p class="font-medium">{a.intitule || (a.type === 'messe' ? 'Messe' : 'Séance')}</p>
							<p class="text-sm text-[var(--color-muted)]">{formatDate(a.date)} · {a.type === 'messe' ? 'Messe' : 'Séance'}</p>
							{#if a.motif}<p class="text-xs text-[var(--color-muted)]">Motif : {a.motif}</p>{/if}
						</div>
						<Badge tone={a.statut === 'present' ? 'success' : a.statut === 'absent' ? 'danger' : 'warning'}
							>{fr.presence[a.statut]}</Badge
						>
					</div>
				{:else}
					<p class="text-sm text-[var(--color-muted)]">Aucune présence enregistrée.</p>
				{/each}
			</div>
		{:else if tab === 'notes'}
			<div class="card-surface overflow-x-auto">
				<table class="min-w-full text-sm">
					<thead>
						<tr>
							<th class="px-4 py-3 text-left">Devoir</th>
							<th class="px-4 py-3">Coefficient</th>
							<th class="px-4 py-3">Note</th>
						</tr>
					</thead>
					<tbody>
						{#each grades as g (g.evaluation_id)}
							<tr class="border-t border-[var(--color-border)]">
								<td class="px-4 py-3">{g.intitule}</td>
								<td class="px-4 py-3 text-center">{g.coefficient}</td>
								<td class="px-4 py-3 text-center">{g.absent ? 'Absent' : (g.note ?? '—')}</td>
							</tr>
						{/each}
					</tbody>
				</table>
				<p class="border-t border-[var(--color-border)] px-4 py-3 font-semibold">
					Moyenne : {result?.moyenne ?? '—'}
				</p>
			</div>
		{:else if tab === 'activites'}
			<div class="space-y-3">
				<Card title="Mouvements">
					{#each activites?.mouvements ?? [] as m (m.mouvement.id)}
						<p class="text-sm">{m.mouvement.nom} · {m.taux == null ? '—' : formatPercent(m.taux, 1)}</p>
					{:else}
						<p class="text-sm text-[var(--color-muted)]">Aucun mouvement.</p>
					{/each}
				</Card>
				<Card title="Événements">
					{#each activites?.evenements ?? [] as ev (ev.evenement.id)}
						<p class="text-sm">
							{ev.evenement.titre} · {ev.statut ? fr.presence[ev.statut] : '—'}
							{#if ev.evenement.obligatoire} · Obligatoire{/if}
						</p>
					{/each}
				</Card>
			</div>
		{:else}
			{#if history.length === 0}
				<p class="text-sm text-[var(--color-muted)]">Première année</p>
			{:else}
				<div class="space-y-2">
					{#each history as h (h.enrollment_id)}
						<div class="card-surface p-4">
							<p class="font-semibold">{yearLabel(h)} · Niveau {h.level_id}</p>
							<p class="text-sm text-[var(--color-muted)]">{classes.find((c) => c.id === h.class_id)?.nom}</p>
							<p class="mt-1 text-sm">Moyenne {h.moyenne ?? '—'} · <DecisionBadge decision={h.decision_finale} /></p>
						</div>
					{/each}
				</div>
			{/if}
		{/if}
		{/if}
	{/if}
</div>

<Modal bind:open={identiteOpen} title="Corriger l’identité">
	<div class="space-y-3">
		<Input label="Nom" bind:value={editNom} />
		<Input label="Prénoms" bind:value={editPrenoms} />
		<Input
			label="Date de naissance"
			type="date"
			bind:value={editDateNaissance}
			max={maxNaissance}
			error={editNaissanceError}
			required
		/>
		<fieldset class="space-y-2">
			<legend class="text-sm font-medium">Baptême</legend>
			<label class="flex items-center gap-2 text-sm">
				<input type="radio" name="edit-bapteme" checked={editEstBaptise} onchange={() => (editEstBaptise = true)} class="h-5 w-5" />
				Baptisé
			</label>
			<label class="flex items-center gap-2 text-sm">
				<input type="radio" name="edit-bapteme" checked={!editEstBaptise} onchange={() => (editEstBaptise = false)} class="h-5 w-5" />
				Non baptisé
			</label>
		</fieldset>
		{#if editEstBaptise}
			<Input
				label="Date de baptême"
				type="date"
				bind:value={editDateBapteme}
				min={editDateNaissance || undefined}
				max={today}
				error={editBaptemeError}
			/>
		{/if}
		<Button class="w-full" onclick={saveIdentite}>Enregistrer</Button>
	</div>
</Modal>

<Modal bind:open={contactOpen} title="Corriger les coordonnées">
	<div class="space-y-3">
		<Input label="Contact parent / tuteur" bind:value={contact} />
		<Input label="E-mail" type="email" bind:value={email} />
		<Button class="w-full" onclick={saveContact}>Enregistrer</Button>
	</div>
</Modal>
