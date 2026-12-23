<script lang="ts">
	import { auth } from '#lib/stores/auth.svelte';
	import { ui } from '#lib/stores/ui.svelte';
	import { api } from '#lib/api';
	import { greetTitle } from '#lib/utils/dashboard';
	import { fr } from '#lib/i18n/fr';
	import StatCard from '#lib/components/ui/StatCard.svelte';
	import Card from '#lib/components/ui/Card.svelte';
	import ProgressRing from '#lib/components/ui/ProgressRing.svelte';
	import Skeleton from '#lib/components/ui/Skeleton.svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import YearStatusStepper from '#lib/components/domain/YearStatusStepper.svelte';
	import { formatDate, formatPercent } from '#lib/utils/format';
	import type { Site, Classe, CatechumeneActivites, SecretaireDashboard, StatutPaiementFamille, DirecteurPaiementsTotaux } from '#lib/api';
	import { formatFcfa, openBlob } from '#lib/utils/format';
	import { Users, CalendarCheck, Award } from '@lucide/svelte';
	import { can } from '#lib/utils/permissions';
	let data = $state<any>(null);
	let year = $state<any>(null);
	let error = $state('');
	let loading = $state(true);
	let matrix = $state<{ sites: Site[]; classes: Classe[]; users: Map<number, string>; presence: Record<number, number> } | null>(null);
	let activites = $state<CatechumeneActivites | null>(null);
	let paiementFamille = $state<StatutPaiementFamille | null>(null);
	let totauxDirecteur = $state<DirecteurPaiementsTotaux | null>(null);
	async function loadMatrix(yearId: number) {
		const [sites, classes, users, results] = await Promise.all([
			api.getSites(),
			api.getClasses({ year_id: yearId }),
			api.getUsers(),
			api.getResults({ year_id: yearId })
		]);
		const byClass: Record<number, number[]> = {};
		for (const r of results) (byClass[r.class_id] ??= []).push(r.taux_presence);
		const presence = Object.fromEntries(
			Object.entries(byClass).map(([k, v]) => [k, v.reduce((s, x) => s + x, 0) / v.length])
		);
		matrix = {
			sites: [...sites].sort((a, b) => Number(b.est_paroisse) - Number(a.est_paroisse) || a.id - b.id),
			classes,
			users: new Map(users.map((u) => [u.id, `${u.prenoms} ${u.nom}`])),
			presence
		};
	}
	function cell(siteId: number, level: number) {
		return matrix?.classes.find((c) => c.site_id === siteId && c.level_id === level);
	}
	async function load() {
		loading = true; error = '';
		try {
			const years = await api.getYears();
			year = years.find((y) => y.statut !== 'cloturee') || years.at(-1);
			const role = auth.user!.role;
			if (role === 'cure' || role === 'directeur') void loadMatrix(year.id);
			if (role === 'cure') data = await api.getCureDashboard();
			else if (role === 'directeur') {
				data = await api.getDirecteurDashboard();
				totauxDirecteur = await api.getDirecteurPaiementsTotaux();
			}
			else if (role === 'catechiste') data = await api.getCatechisteDashboard();
			else if (role === 'responsable_local') data = await api.getSiteDashboard(auth.user!.site_id || 2);
			else if (role === 'secretaire') data = await api.getSecretaireDashboard();
			else if (role === 'catechumene') {
				data = await api.getCatechumeneDashboard();
				paiementFamille = await api.getStatutPaiement();
				const enrs = await api.getEnrollments({ q: auth.user!.identifiant, per_page: 10 });
				const mine = enrs.data.find((e) => e.catechumene.identifiant === auth.user!.identifiant);
				if (mine) activites = await api.getCatechumeneActivites(mine.catechumene.id);
			}
			else if (role === 'parent') data = await api.getParentDashboard();
			else data = { ok: true };
		} catch (e) { error = e instanceof Error ? e.message : 'Erreur'; }
		finally { loading = false; }
	}
	$effect(() => { if (auth.user) void load(); });
</script>
<div class="page space-y-6">
	<section class="hero-banner p-6 sm:p-8">
		<svg class="pointer-events-none absolute -top-6 -right-6 h-48 w-48 text-white/[0.07]" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M10.5 2h3v6h6v3h-6v11h-3V11h-6V8h6z"/></svg>
		<div class="absolute right-0 bottom-0 h-1 w-full bg-gradient-to-r from-transparent via-[var(--color-accent)] to-transparent opacity-80"></div>
		<div class="relative flex flex-wrap items-center gap-2">
			<span class="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-[var(--color-accent)] ring-1 ring-white/15">
				<span class="h-1.5 w-1.5 rounded-full bg-[var(--color-accent)]"></span>
				Année {year ? year.libelle : '…'} · {year ? fr.yearStatus[year.statut as keyof typeof fr.yearStatus] : ''}
			</span>
			{#if auth.user}
				<span class="rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-white/90 ring-1 ring-white/15">{fr.roles[auth.user.role]}</span>
			{/if}
		</div>
		<h2 class="relative mt-4 font-serif text-3xl font-semibold sm:text-4xl">{auth.user ? greetTitle(auth.user.role, auth.user.prenoms, auth.user.nom) : ''}</h2>
		<p class="relative mt-2 max-w-xl text-sm text-white/75">Paroisse Saint-Joseph — suivi de la catéchèse dans la paroisse et ses stations.</p>
		<div class="relative mt-5 flex flex-wrap gap-2">
			{#if auth.user && can(auth.user.role, '/app/catechumenes')}
				<a href="/app/catechumenes"><Button variant="accent">Voir les inscrits</Button></a>
			{/if}
			{#if auth.user && can(auth.user.role, '/app/deliberation')}
				<a href="/app/deliberation"><Button variant="accent">Délibération</Button></a>
			{/if}
			{#if auth.user && can(auth.user.role, '/app/ma-classe')}
				<a href="/app/ma-classe"><Button variant="accent">Ma classe</Button></a>
			{/if}
			{#if auth.user && can(auth.user.role, '/app/mes-notes')}
				<a href="/app/mes-notes"><Button variant="accent">Mes notes</Button></a>
			{/if}
			{#if auth.user && can(auth.user.role, '/app/suivi-presences')}
				<a href="/app/suivi-presences"><Button variant="accent">Suivi des présences</Button></a>
			{/if}
			{#if auth.user?.role === 'cure'}
				<a href="/app/presences"><Button variant="accent">Saisir des présences</Button></a>
			{/if}
			{#if auth.user?.role === 'directeur' || auth.user?.role === 'cure'}
				<a href="/app/evaluations"><Button variant="accent">Évaluations</Button></a>
			{/if}
			{#if auth.user?.role === 'responsable_local'}
				<a href="/app/presences"><Button variant="accent">Présences</Button></a>
			{/if}
			{#if auth.user?.role === 'secretaire'}
				<a href="/app/inscription"><Button variant="accent">Nouvelle inscription</Button></a>
			{/if}
			{#if auth.user?.role === 'cure'}
				<a href="/app/paiements"><Button variant="accent">Paiements</Button></a>
				<a href="/app/derogations"><Button variant="accent">Dérogations</Button></a>
			{/if}
		</div>
	</section>
	{#if loading}<div class="space-y-3"><Skeleton class="h-24" /><Skeleton class="h-40" /></div>
	{:else if error}<Card><p class="text-[var(--color-danger)]">{error}</p><Button class="mt-3" onclick={load}>Réessayer</Button></Card>
	{:else if auth.user?.role === 'cure' && data}
		<div class="stagger grid gap-4 sm:grid-cols-3">
			<StatCard label="Inscrits" value={data.kpis.inscrits} icon={Users} hint="Niveaux 1 à 5, toutes stations" />
			<StatCard label="Présence moyenne" value={formatPercent(data.kpis.presence_moyenne,1)} icon={CalendarCheck} />
			<StatCard label="Admission prévisionnelle" value={formatPercent(data.kpis.taux_admission,1)} icon={Award} />
		</div>
		{@render classMatrix()}
		<Card title="Répartition par station">
			<div class="space-y-3">
				{#each data.repartition_stations as s}
					<div>
						<div class="mb-1 flex justify-between text-sm"><span>{s.nom}</span><span>{s.effectif} · {formatPercent(s.presence,0)}</span></div>
						<div class="h-3 overflow-hidden rounded-full bg-[var(--color-border)]"><div class="h-full rounded-full bg-[var(--color-primary)]" style="width:{Math.min(100,s.presence)}%"></div></div>
					</div>
				{/each}
			</div>
		</Card>
		<div class="grid gap-4 sm:grid-cols-2">
			<StatCard label="Réinscriptions en attente" value={data.reinscriptions_en_attente ?? 0} />
			<StatCard label="Dérogations à traiter" value={data.derogations_a_traiter ?? 0} />
		</div>
		<Card title="Avancement de la clôture"><YearStatusStepper status={data.avancement_cloture.statut} /><p class="mt-3 text-sm text-[var(--color-muted)]">{data.avancement_cloture.pct} % prêt</p></Card>
	{:else if auth.user?.role === 'catechiste' && data}
		<div class="grid gap-4 md:grid-cols-2">
			<Card title="Ma classe" subtitle={data.classe?.nom || 'Aucune classe'}>
				<p class="text-3xl font-serif text-[var(--color-primary)]">{data.classe?.effectif ?? 0} <span class="text-base font-sans text-[var(--color-muted)]">élèves</span></p>
				<div class="mt-4 flex flex-wrap gap-2">
					<a href="/app/ma-classe"><Button variant="secondary">Voir la classe</Button></a>
				</div>
			</Card>
			<Card title="Prochaine évaluation">
				{#if data.prochaine_evaluation}
					<p class="font-semibold">{data.prochaine_evaluation.intitule}</p>
					<p class="text-sm text-[var(--color-muted)]">{formatDate(data.prochaine_evaluation.date)}</p>
				{:else}<p class="text-sm text-[var(--color-muted)]">Aucune évaluation à venir</p>{/if}
			</Card>
		</div>
		<Card title="Séances à saisir">
			{#each data.seances_a_saisir as s}
				<a class="mb-2 flex items-center justify-between rounded-xl border border-[var(--color-border)] p-3 hover:bg-[var(--color-primary-50)]" href={`/app/presences/${s.id}`}>
					<span>{s.intitule || s.type} — {formatDate(s.date)}</span>
					<span class="text-sm font-semibold text-[var(--color-primary)]">Saisir</span>
				</a>
			{:else}<p class="text-sm text-[var(--color-muted)]">Tout est à jour</p>{/each}
		</Card>
		{#if data.alertes_absenteisme?.length}
			<Card title="Alertes d'absentéisme">
				{#each data.alertes_absenteisme as a}
					<p class="text-sm">{a.nom} — {formatPercent(a.taux)}</p>
				{/each}
			</Card>
		{/if}
	{:else if auth.user?.role === 'directeur' && data}
		{@render classMatrix()}
		<Card title="Notes par évaluation">
			{#each data.notes_par_evaluation as e}
				<div class="mb-3"><div class="mb-1 flex justify-between text-sm"><span>{e.intitule}</span><span>{e.pct}%</span></div>
				<div class="h-2 rounded-full bg-[var(--color-border)]"><div class="h-full rounded-full bg-[var(--color-accent)]" style="width:{e.pct}%"></div></div></div>
			{/each}
		</Card>
		{#if totauxDirecteur}
			<Card title="Paiements (totaux)">
				<p>Encaissé : <strong>{formatFcfa(totauxDirecteur.encaisse_total)}</strong></p>
				<p class="text-sm text-[var(--color-muted)]">{totauxDirecteur.nombre_paiements} paiement(s) · {totauxDirecteur.reinscriptions_en_attente} réinscription(s) en attente</p>
			</Card>
		{/if}
		<Card title="Délibération par niveau">
			{#each data.deliberation_par_niveau as l}
				<div class="mb-3"><div class="mb-1 flex justify-between text-sm"><span>{l.libelle}</span><span>{l.pct}%</span></div>
				<div class="h-2 rounded-full bg-[var(--color-border)]"><div class="h-full rounded-full bg-[var(--color-primary)]" style="width:{l.pct}%"></div></div></div>
			{/each}
		</Card>
	{:else if auth.user?.role === 'secretaire' && data}
		{@const dash = data as SecretaireDashboard}
		<div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
			<StatCard label="Encaissé du jour" value={formatFcfa(dash.encaisse_jour)} />
			<StatCard label="Encaissé de la semaine" value={formatFcfa(dash.encaisse_semaine)} />
			<StatCard label="Encaissé de l'année" value={formatFcfa(dash.encaisse_annee)} />
			<StatCard label="Inscriptions" value={dash.nb_inscriptions} />
		</div>
		<Card title="Réinscriptions en attente" subtitle={dash.reinscriptions_en_attente + ' dossier(s)'}>
			{#each dash.file_reinscriptions as e (e.id)}
				<a class="mb-2 flex items-center justify-between rounded-xl border border-[var(--color-border)] p-3" href="/app/reinscriptions">
					<span>{e.catechumene.prenoms} {e.catechumene.nom}</span>
					<span class="text-sm text-[var(--color-primary)]">Encaisser</span>
				</a>
			{:else}
				<p class="text-sm text-[var(--color-muted)]">Aucune réinscription en attente</p>
			{/each}
		</Card>
		<Card title="Dernières inscriptions">
			{#each dash.dernieres_inscriptions as p (p.id)}
				<p class="text-sm">{p.catechumene_prenoms} {p.catechumene_nom} · {p.code_inscription} · {formatFcfa(p.montant_total)}</p>
			{:else}
				<p class="text-sm text-[var(--color-muted)]">Aucune inscription récente</p>
			{/each}
		</Card>
	{:else if auth.user?.role === 'responsable_local' && data}
		<div class="grid gap-4 sm:grid-cols-3">
			<StatCard label="Admis provisoires" value={data.resultats_provisoires.admis} />
			<StatCard label="Refusés provisoires" value={data.resultats_provisoires.refuses} />
			<StatCard label="Réinscriptions en attente" value={data.reinscriptions_en_attente ?? 0} hint="Sans noms ni montants" />
		</div>
		<Card title="Présence par classe">
			{#each data.presence_par_classe as c}
				<div class="mb-3"><div class="mb-1 flex justify-between text-sm"><span>{c.nom}</span><span>{formatPercent(c.presence)}</span></div>
				<div class="h-2 rounded-full bg-[var(--color-border)]"><div class="h-full rounded-full bg-[var(--color-success)]" style="width:{c.presence}%"></div></div></div>
			{/each}
		</Card>
		<Card title="Saisies manquantes">
			{#each data.saisies_manquantes as s}
				<div class="mb-2 flex items-center justify-between gap-2 rounded-xl border border-[var(--color-border)] p-3">
					<div><p class="font-medium">{s.catechiste}{#if s.level_id}&nbsp;· N{s.level_id}{/if}</p><p class="text-xs text-[var(--color-muted)]">{s.manquants} séance(s)</p></div>
					<Button variant="secondary" onclick={async () => { await api.sendReminder(s.class_id); ui.toast('Relance envoyée', 'success'); }}>Relancer</Button>
				</div>
			{:else}<p class="text-sm text-[var(--color-muted)]">Aucune saisie manquante</p>{/each}
		</Card>
	{:else if auth.user?.role === 'catechumene' && data}
		<div class="grid gap-4 md:grid-cols-[auto_1fr]">
			<Card class="flex justify-center"><ProgressRing value={data.presence_pct} /></Card>
			<div class="grid gap-4 sm:grid-cols-2">
				<StatCard label="Niveau" value={data.niveau} />
				<StatCard label="Moyenne" value={data.moyenne ?? '—'} hint={data.classe} />
				<StatCard label="Catéchiste" value={data.catechiste_nom} />
				<StatCard label="Décision" value={data.decision_finale ? (data.decision_finale === 'admis' ? 'Admis' : 'Refusé') : 'En attente'} />
			</div>
		</div>
		<div class="flex flex-wrap gap-2">
			<a href="/app/mes-evenements"><Button variant="secondary">Mes événements</Button></a>
		</div>
		{#if paiementFamille}
			<Card title="Paiement">
				<p>{paiementFamille.paye ? 'Payé' : 'En attente de paiement'}</p>
				{#if paiementFamille.date_paiement}<p class="text-sm text-[var(--color-muted)]">Date : {formatDate(paiementFamille.date_paiement)}</p>{/if}
				{#if paiementFamille.paiement_id}
					<Button class="mt-3" variant="secondary" onclick={async () => openBlob(await api.downloadRecu(paiementFamille!.paiement_id!))}>Télécharger le reçu</Button>
				{/if}
			</Card>
		{/if}
		{#if activites}
			<Card title="Mes mouvements">
				{#each activites.mouvements as m (m.mouvement.id)}
					<p class="text-sm">{m.mouvement.nom} · {m.taux == null ? '—' : formatPercent(m.taux, 1)}</p>
				{:else}
					<p class="text-sm text-[var(--color-muted)]">Aucun mouvement.</p>
				{/each}
			</Card>
			<Card title="Mes événements">
				{#each activites.evenements as ev (ev.evenement.id)}
					<p class="text-sm">
						{ev.evenement.titre}
						{#if ev.evenement.obligatoire} · Obligatoire{/if}
						· {ev.statut ?? 'à venir'}
					</p>
				{/each}
			</Card>
		{/if}
	{:else if auth.user?.role === 'parent' && data}
		{@const enfants = data.enfants ?? []}
		{#if enfants.length > 1}
			<div class="flex flex-wrap gap-2">
				{#each enfants as e}
					<a href="/app/enfant/{e.catechumene.id}" class="flex items-center gap-2 rounded-full bg-[var(--color-primary-50)] px-3 py-2 text-sm">
						<span class="font-semibold">{e.catechumene.prenoms}</span>
					</a>
				{/each}
			</div>
		{/if}
		{#each enfants as e (e.catechumene.id)}
			<Card title="{e.catechumene.prenoms} {e.catechumene.nom}" subtitle="{e.classe_nom} · {e.catechiste_nom}">
				<div class="grid gap-4 md:grid-cols-[auto_1fr]">
					<ProgressRing value={e.taux_presence} />
					<div class="space-y-2">
						<p>Moyenne provisoire : <strong>{e.moyenne ?? '—'}</strong></p>
						<p class="text-sm font-semibold">Prochains rendez-vous</p>
						{#each e.prochains as p}
							<p class="text-sm text-[var(--color-muted)]">
								{'intitule' in p ? p.intitule : 'titre' in p ? p.titre : p.date}
							</p>
						{:else}
							<p class="text-sm text-[var(--color-muted)]">Aucun rendez-vous à venir</p>
						{/each}
						{#each e.alertes as a}
							<p class="text-sm text-[var(--color-warning)]">{a}</p>
						{/each}
						<a href="/app/enfant/{e.catechumene.id}"><Button variant="secondary">Voir la fiche</Button></a>
					</div>
				</div>
			</Card>
		{/each}
	{:else if auth.user?.role === 'admin'}
		<Card title="Administration"><p class="text-sm text-[var(--color-muted)]">Gérez les comptes et consultez le journal d'audit.</p>
			<div class="mt-4 flex gap-2"><a href="/app/utilisateurs"><Button>Utilisateurs</Button></a><a href="/app/audit"><Button variant="secondary">Audit</Button></a></div>
		</Card>
	{/if}
</div>

{#snippet classMatrix()}
	<Card title="Classes par station et par niveau" subtitle="Une classe et un catéchiste par niveau, dans chaque station">
		{#if !matrix}
			<Skeleton class="h-48" />
		{:else}
			<div class="-mx-5 overflow-x-auto px-5 sm:-mx-6 sm:px-6">
				<table class="w-full min-w-[760px] border-separate border-spacing-2 text-sm">
					<thead>
						<tr>
							<th class="rounded-lg px-3 py-2 text-left">Station</th>
							{#each [1, 2, 3, 4, 5] as n}<th class="rounded-lg px-3 py-2 text-center">Niveau {n}</th>{/each}
						</tr>
					</thead>
					<tbody>
						{#each matrix.sites as s}
							<tr>
								<td class="rounded-xl bg-[var(--color-primary-50)] px-3 py-3 font-semibold text-[var(--color-primary)]">
									{s.nom}
								</td>
								{#each [1, 2, 3, 4, 5] as n}
									{@const c = cell(s.id, n)}
									<td class="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2.5 align-top">
										{#if c}
											<a href="/app/catechumenes" class="block">
												<div class="flex items-baseline justify-between gap-2">
													<span class="font-serif text-xl font-semibold text-[var(--color-primary)]">{c.effectif}</span>
													<span
														class="text-right text-xs font-medium {(matrix.presence[c.id] ?? 0) < 75 ? 'text-[var(--color-danger)]' : 'text-[var(--color-success)]'}"
														title="Taux de présence moyen de la classe"
													>
														{formatPercent(matrix.presence[c.id])}
														<span class="block text-[10px] font-normal text-[var(--color-muted)]">prés.</span>
													</span>
												</div>
												<p class="mt-1 truncate text-xs text-[var(--color-muted)]" title={c.catechiste_id ? matrix.users.get(c.catechiste_id) : ''}>
													{c.catechiste_id ? matrix.users.get(c.catechiste_id) : 'Sans catéchiste'}
												</p>
											</a>
										{:else}
											<p class="py-2 text-center text-xs text-[var(--color-muted)]">—</p>
										{/if}
									</td>
								{/each}
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		{/if}
	</Card>
{/snippet}
