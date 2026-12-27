<script lang="ts">
	import { api, type Enrollment, type ResultRow, type Site, type Classe, type User, type Year } from '#lib/api';
	import SearchInput from '#lib/components/ui/SearchInput.svelte';
	import Avatar from '#lib/components/ui/Avatar.svelte';
	import Badge from '#lib/components/ui/Badge.svelte';
	import EmptyState from '#lib/components/ui/EmptyState.svelte';
	import Skeleton from '#lib/components/ui/Skeleton.svelte';
	import { formatName, formatPercent } from '#lib/utils/format';
	import { GraduationCap, Users, Droplets, RotateCcw, SlidersHorizontal } from '@lucide/svelte';
	import { auth } from '#lib/stores/auth.svelte';

	type GroupBy = 'niveau' | 'station' | 'classe' | 'aucun';

	let loading = $state(true);
	let years = $state<Year[]>([]);
	let sites = $state<Site[]>([]);
	let classes = $state<Classe[]>([]);
	let catechistes = $state<User[]>([]);
	let rows = $state<Enrollment[]>([]);
	let results = $state<Record<number, ResultRow>>({});

	let yearId = $state<number | ''>('');
	let q = $state('');
	let siteId = $state<string>('');
	let levelId = $state<string>('');
	let sexe = $state<string>('');
	let baptise = $state<string>('');
	let decision = $state<string>('');
	let presence = $state<string>('');
	let groupBy = $state<GroupBy>('niveau');
	let showFilters = $state(true);

	async function init() {
		const [y, s, u] = await Promise.all([
			api.getYears(),
			api.getSites(),
			api.getUsers().catch(() => [] as User[])
		]);
		years = y;
		sites = s;
		catechistes = u;
		yearId = (y.find((x) => x.statut === 'ouverte') ?? y[y.length - 1])?.id ?? '';
	}

	async function loadYear(id: number) {
		loading = true;
		const canSeeResults = ['cure', 'directeur', 'responsable_local', 'catechiste'].includes(
			auth.user?.role ?? ''
		);
		const [enr, res, cls] = await Promise.all([
			api.getEnrollments({ year_id: id, per_page: 10000 }),
			canSeeResults ? api.getResults({ year_id: id }) : Promise.resolve([]),
			api.getClasses({ year_id: id })
		]);
		rows =
			auth.user?.role === 'responsable_local' && auth.user.site_id
				? enr.data.filter((e) => e.site_id === auth.user!.site_id)
				: enr.data;
		results = Object.fromEntries(res.map((r) => [r.enrollment_id, r]));
		classes = cls;
		loading = false;
	}

	$effect(() => {
		void init();
	});
	$effect(() => {
		if (yearId !== '') void loadYear(Number(yearId));
	});

	const siteName = $derived(new Map(sites.map((s) => [s.id, s.nom])));
	const classById = $derived(new Map(classes.map((c) => [c.id, c])));
	const catName = $derived(new Map(catechistes.map((u) => [u.id, formatName(u.prenoms, u.nom)])));
	const siteOrder = $derived(
		new Map(
			[...sites]
				.sort((a, b) => Number(b.est_paroisse) - Number(a.est_paroisse) || a.id - b.id)
				.map((s, i) => [s.id, i])
		)
	);

	const filtered = $derived.by(() => {
		const term = q.trim().toLowerCase();
		return rows.filter((e) => {
			const c = e.catechumene;
			const r = results[e.id];
			if (siteId && e.site_id !== Number(siteId)) return false;
			if (levelId && e.level_id !== Number(levelId)) return false;
			if (sexe && c.sexe !== sexe) return false;
			if (baptise === 'oui' && !c.est_baptise) return false;
			if (baptise === 'non' && c.est_baptise) return false;
			if (decision && r?.decision_finale !== decision) return false;
			if (presence === 'faible' && (r?.taux_presence ?? 0) >= e.seuil_presence) return false;
			if (presence === 'ok' && (r?.taux_presence ?? 0) < e.seuil_presence) return false;
			if (term) {
				const hay = `${c.nom} ${c.prenoms} ${c.identifiant}`.toLowerCase();
				if (!hay.includes(term)) return false;
			}
			return true;
		});
	});

	const groups = $derived.by(() => {
		const map = new Map<string, { key: string; title: string; subtitle: string; order: number; items: Enrollment[] }>();
		for (const e of filtered) {
			let key: string;
			let title: string;
			let subtitle = '';
			let order: number;
			const sOrder = siteOrder.get(e.site_id) ?? 99;
			if (groupBy === 'niveau') {
				key = `n${e.level_id}`;
				title = `Niveau ${e.level_id}`;
				order = e.level_id;
			} else if (groupBy === 'station') {
				key = `s${e.site_id}`;
				title = siteName.get(e.site_id) ?? 'Site';
				order = sOrder;
			} else if (groupBy === 'classe') {
				key = `c${e.class_id}`;
				title = `${siteName.get(e.site_id) ?? 'Site'} · Niveau ${e.level_id}`;
				const cls = classById.get(e.class_id);
				subtitle = cls?.catechiste_id ? `Catéchiste : ${catName.get(cls.catechiste_id) ?? '—'}` : 'Sans catéchiste';
				order = sOrder * 10 + e.level_id;
			} else {
				key = 'all';
				title = 'Tous les catéchumènes';
				order = 0;
			}
			if (!map.has(key)) map.set(key, { key, title, subtitle, order, items: [] });
			map.get(key)!.items.push(e);
		}
		const list = [...map.values()].sort((a, b) => a.order - b.order);
		for (const g of list) {
			g.items.sort(
				(a, b) =>
					(siteOrder.get(a.site_id) ?? 99) - (siteOrder.get(b.site_id) ?? 99) ||
					a.level_id - b.level_id ||
					a.catechumene.nom.localeCompare(b.catechumene.nom)
			);
		}
		return list;
	});

	function stats(items: Enrollment[]) {
		const rs = items.map((e) => results[e.id]).filter(Boolean) as ResultRow[];
		const avgPresence = rs.length ? rs.reduce((s, r) => s + r.taux_presence, 0) / rs.length : null;
		const notes = rs.map((r) => r.moyenne).filter((m): m is number => m != null);
		const avgMoy = notes.length ? notes.reduce((s, m) => s + m, 0) / notes.length : null;
		return { avgPresence, avgMoy };
	}

	const totals = $derived({
		total: filtered.length,
		filles: filtered.filter((e) => e.catechumene.sexe === 'F').length,
		garcons: filtered.filter((e) => e.catechumene.sexe === 'M').length,
		baptises: filtered.filter((e) => e.catechumene.est_baptise).length
	});

	const isSecretaire = $derived(auth.user?.role === 'secretaire');
	const activeFilters = $derived(
		[siteId, levelId, sexe, baptise, decision, presence, q.trim()].filter(Boolean).length
	);

	function reset() {
		q = '';
		siteId = '';
		levelId = '';
		sexe = '';
		baptise = '';
		decision = '';
		presence = '';
	}

	function fmtMoy(m: number | null | undefined) {
		return m == null ? '—' : m.toFixed(2).replace('.', ',');
	}

	const groupOptions: { value: GroupBy; label: string }[] = [
		{ value: 'niveau', label: 'Niveau' },
		{ value: 'station', label: 'Station' },
		{ value: 'classe', label: 'Station + niveau' },
		{ value: 'aucun', label: 'Aucun' }
	];
</script>

<div class="page space-y-6">
	<header class="flex flex-wrap items-end justify-between gap-4">
		<div>
			<h1>Catéchumènes</h1>
			<p class="mt-2 text-sm text-[var(--color-muted)]">
				{isSecretaire
					? 'Recherche, statut de paiement et fiches d’identité.'
					: 'Tous les inscrits de la paroisse et des stations, du niveau 1 au niveau 5.'}
			</p>
		</div>
		<label class="flex items-center gap-2 text-sm">
			<span class="text-[var(--color-muted)]">Année</span>
			<select class="field w-auto min-w-36" bind:value={yearId}>
				{#each years as y}
					<option value={y.id}>{y.libelle}{y.statut === 'ouverte' ? ' (en cours)' : ''}</option>
				{/each}
			</select>
		</label>
	</header>

	<section class="stagger grid grid-cols-2 gap-3 lg:grid-cols-4">
		<div class="card-surface flex items-center gap-3 p-4">
			<span class="flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--color-primary-50)] text-[var(--color-primary)]"><GraduationCap size={20} /></span>
			<div><p class="text-xs text-[var(--color-muted)]">Catéchumènes</p><p class="font-serif text-2xl font-semibold text-[var(--color-primary)]">{totals.total}</p></div>
		</div>
		<div class="card-surface flex items-center gap-3 p-4">
			<span class="flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--danger-soft)] text-[var(--color-danger)]"><Users size={20} /></span>
			<div><p class="text-xs text-[var(--color-muted)]">Filles</p><p class="font-serif text-2xl font-semibold text-[var(--color-primary)]">{totals.filles}</p></div>
		</div>
		<div class="card-surface flex items-center gap-3 p-4">
			<span class="flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--info-soft)] text-[var(--color-info)]"><Users size={20} /></span>
			<div><p class="text-xs text-[var(--color-muted)]">Garçons</p><p class="font-serif text-2xl font-semibold text-[var(--color-primary)]">{totals.garcons}</p></div>
		</div>
		<div class="card-surface flex items-center gap-3 p-4">
			<span class="flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--color-accent-50)] text-[var(--color-accent-600)]"><Droplets size={20} /></span>
			<div><p class="text-xs text-[var(--color-muted)]">Baptisés</p><p class="font-serif text-2xl font-semibold text-[var(--color-primary)]">{totals.baptises}</p></div>
		</div>
	</section>

	<section class="card-surface p-4 sm:p-5">
		<div class="flex flex-wrap items-center gap-3">
			<div class="min-w-56 flex-1">
				<SearchInput bind:value={q} placeholder="Rechercher par nom, prénom ou identifiant…" />
			</div>
			<button type="button" class="chip" aria-pressed={showFilters} onclick={() => (showFilters = !showFilters)}>
				<SlidersHorizontal size={15} /> Filtres{#if activeFilters}&nbsp;({activeFilters}){/if}
			</button>
			{#if activeFilters}
				<button type="button" class="chip" onclick={reset}><RotateCcw size={15} /> Réinitialiser</button>
			{/if}
		</div>

		{#if showFilters}
			<div class="mt-4 grid gap-3 border-t border-[var(--color-border)] pt-4 sm:grid-cols-2 lg:grid-cols-6">
				<label class="space-y-1.5 text-sm">
					<span class="font-medium">Station</span>
					<select class="field" bind:value={siteId}>
						<option value="">Toutes</option>
						{#each [...sites].sort((a, b) => (siteOrder.get(a.id) ?? 0) - (siteOrder.get(b.id) ?? 0)) as s}
							<option value={String(s.id)}>{s.nom}</option>
						{/each}
					</select>
				</label>
				<label class="space-y-1.5 text-sm">
					<span class="font-medium">Niveau</span>
					<select class="field" bind:value={levelId}>
						<option value="">Tous</option>
						{#each [1, 2, 3, 4, 5] as n}<option value={String(n)}>Niveau {n}</option>{/each}
					</select>
				</label>
				<label class="space-y-1.5 text-sm">
					<span class="font-medium">Sexe</span>
					<select class="field" bind:value={sexe}>
						<option value="">Tous</option>
						<option value="F">Filles</option>
						<option value="M">Garçons</option>
					</select>
				</label>
				<label class="space-y-1.5 text-sm">
					<span class="font-medium">Baptême</span>
					<select class="field" bind:value={baptise}>
						<option value="">Tous</option>
						<option value="oui">Baptisés</option>
						<option value="non">Non baptisés</option>
					</select>
				</label>
				<label class="space-y-1.5 text-sm">
					<span class="font-medium">Présence</span>
					<select class="field" bind:value={presence}>
						<option value="">Toutes</option>
						<option value="ok">Au-dessus du seuil</option>
						<option value="faible">Sous le seuil</option>
					</select>
				</label>
				<label class="space-y-1.5 text-sm">
					<span class="font-medium">Décision</span>
					<select class="field" bind:value={decision}>
						<option value="">Toutes</option>
						<option value="admis">Admis</option>
						<option value="refuse">Non admis</option>
					</select>
				</label>
			</div>
		{/if}

		<div class="mt-4 flex flex-wrap items-center gap-2 border-t border-[var(--color-border)] pt-4">
			<span class="mr-1 text-sm font-medium text-[var(--color-muted)]">Regrouper par</span>
			{#each groupOptions as g}
				<button type="button" class="chip" aria-pressed={groupBy === g.value} onclick={() => (groupBy = g.value)}>{g.label}</button>
			{/each}
		</div>
	</section>

	{#if loading}
		<div class="space-y-3">
			{#each Array(4) as _}<Skeleton class="h-16 w-full" />{/each}
		</div>
	{:else if filtered.length === 0}
		<EmptyState title="Aucun catéchumène" description="Aucun résultat ne correspond à ces filtres." />
	{:else}
		{#each groups as g (g.key)}
			{@const st = stats(g.items)}
			<section class="card-surface overflow-hidden">
				<header class="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-border)] bg-gradient-to-r from-[var(--color-primary-50)] to-transparent px-5 py-4">
					<div class="flex items-center gap-3">
						<span class="h-8 w-1.5 rounded-full bg-[var(--color-accent)]"></span>
						<div>
							<h2 class="text-lg font-semibold text-[var(--color-primary)]">{g.title}</h2>
							{#if g.subtitle}<p class="text-xs text-[var(--color-muted)]">{g.subtitle}</p>{/if}
						</div>
					</div>
					<div class="flex flex-wrap gap-2 text-xs">
						<Badge tone="info">{g.items.length} inscrit{g.items.length > 1 ? 's' : ''}</Badge>
						{#if !isSecretaire}
							<Badge tone="neutral">Présence moy. {formatPercent(st.avgPresence)}</Badge>
							<Badge tone="accent">Moyenne {fmtMoy(st.avgMoy)}</Badge>
						{/if}
					</div>
				</header>

				<ul class="divide-y divide-[var(--color-border)] md:hidden">
					{#each g.items as e (e.id)}
						{@const r = results[e.id]}
						<li class="flex items-center gap-3 px-4 py-3">
							<a href={'/app/catechumenes/' + e.catechumene.id} class="flex min-w-0 flex-1 items-center gap-3">
							<Avatar nom={e.catechumene.nom} prenoms={e.catechumene.prenoms} src={e.catechumene.photo_url} />
							<div class="min-w-0 flex-1">
								<p class="truncate font-medium">{formatName(e.catechumene.prenoms, e.catechumene.nom)}</p>
								<p class="truncate text-xs text-[var(--color-muted)]">
									{groupBy === 'niveau' ? siteName.get(e.site_id) : `Niveau ${e.level_id}`} · {e.catechumene.identifiant}
								</p>
							</div>
							<div class="text-right text-xs tabular-nums">
								{#if isSecretaire}
									<p>{e.statut === 'active' ? 'Payé' : e.statut === 'en_attente_paiement' ? 'En attente' : e.statut}</p>
								{:else}
									<p class={r && r.taux_presence < e.seuil_presence ? 'font-semibold text-[var(--color-danger)]' : ''}>{formatPercent(r?.taux_presence)}</p>
									<p class="text-[var(--color-muted)]">{fmtMoy(r?.moyenne)}</p>
								{/if}
							</div>
							</a>
						</li>
					{/each}
				</ul>

				<div class="hidden overflow-x-auto md:block">
					<table class="min-w-full text-left text-sm">
						<thead>
							<tr>
								<th class="px-5 py-3">Catéchumène</th>
								<th class="px-4 py-3">Identifiant</th>
								{#if groupBy !== 'station' && groupBy !== 'classe'}<th class="px-4 py-3">Station</th>{/if}
								{#if groupBy !== 'niveau' && groupBy !== 'classe'}<th class="px-4 py-3">Niveau</th>{/if}
								<th class="px-4 py-3">Sexe</th>
								<th class="px-4 py-3">Baptême</th>
								{#if isSecretaire}
									<th class="px-5 py-3">Paiement</th>
								{:else}
									<th class="px-4 py-3 text-right">Présence</th>
									<th class="px-4 py-3 text-right">Moyenne</th>
									<th class="px-5 py-3">Décision</th>
								{/if}
							</tr>
						</thead>
						<tbody class="divide-y divide-[var(--color-border)]">
							{#each g.items as e (e.id)}
								{@const r = results[e.id]}
								<tr class="hover:bg-[var(--color-primary-50)]/50">
									<td class="px-5 py-3">
										<a href={'/app/catechumenes/' + e.catechumene.id} class="flex items-center gap-3">
											<Avatar nom={e.catechumene.nom} prenoms={e.catechumene.prenoms} src={e.catechumene.photo_url} size="sm" />
											<span class="font-medium">{formatName(e.catechumene.prenoms, e.catechumene.nom)}</span>
										</a>
									</td>
									<td class="px-4 py-3 font-mono text-xs text-[var(--color-muted)]">{e.catechumene.identifiant}</td>
									{#if groupBy !== 'station' && groupBy !== 'classe'}<td class="px-4 py-3">{siteName.get(e.site_id)}</td>{/if}
									{#if groupBy !== 'niveau' && groupBy !== 'classe'}<td class="px-4 py-3">Niveau {e.level_id}</td>{/if}
									<td class="px-4 py-3">{e.catechumene.sexe === 'F' ? 'F' : 'M'}</td>
									<td class="px-4 py-3">
										{#if e.catechumene.est_baptise}<Badge tone="success">Baptisé{e.catechumene.sexe === 'F' ? 'e' : ''}</Badge>{:else}<Badge tone="neutral">Non</Badge>{/if}
									</td>
									{#if isSecretaire}
										<td class="px-5 py-3">{e.statut === 'active' ? 'Payé' : e.statut === 'en_attente_paiement' ? 'En attente de paiement' : e.statut}</td>
									{:else}
										<td class="px-4 py-3 text-right tabular-nums {r && r.taux_presence < e.seuil_presence ? 'font-semibold text-[var(--color-danger)]' : ''}">{formatPercent(r?.taux_presence)}</td>
										<td class="px-4 py-3 text-right font-medium tabular-nums">{fmtMoy(r?.moyenne)}</td>
										<td class="px-5 py-3">
											{#if r}
												{#if r.decision_finale === 'admis'}<Badge tone="success">Admis</Badge>{:else}<Badge tone="danger">Non admis</Badge>{/if}
											{/if}
										</td>
									{/if}
								</tr>
							{/each}
						</tbody>
					</table>
				</div>
			</section>
		{/each}
	{/if}
</div>
