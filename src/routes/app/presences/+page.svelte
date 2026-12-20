<script lang="ts">
	import { api, type Classe, type Session, type Site, type User } from '#lib/api';
	import { auth } from '#lib/stores/auth.svelte';
	import { ui } from '#lib/stores/ui.svelte';
	import Select from '#lib/components/ui/Select.svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import Input from '#lib/components/ui/Input.svelte';
	import EmptyState from '#lib/components/ui/EmptyState.svelte';
	import { formatDate, downloadBlob } from '#lib/utils/format';

	let sessions = $state<Session[]>([]);
	let classes = $state<Classe[]>([]);
	let sites = $state<Site[]>([]);
	let users = $state<User[]>([]);
	let siteId = $state('');
	let levelId = $state('');
	let catechisteId = $state('');
	let type = $state('');
	let etat = $state('');
	let date = $state('');
	let classId = $state('');
	let from = $state('');
	let to = $state('');
	let loading = $state(true);
	let rates = $state<Record<number, number | null>>({});

	const isCure = $derived(auth.user?.role === 'cure');
	const isResp = $derived(auth.user?.role === 'responsable_local');
	const isCat = $derived(auth.user?.role === 'catechiste');

	async function load() {
		loading = true;
		const yearId = 2;
		const siteFilter = isResp ? auth.user?.site_id : undefined;
		[classes, sites, users] = await Promise.all([
			api.getClasses({ year_id: yearId, site_id: siteFilter ?? undefined }),
			api.getSites(),
			api.getUsers()
		]);
		if (isCat && auth.user?.class_id) {
			classes = classes.filter((c) => c.id === auth.user!.class_id);
		}
		const classIds = new Set(classes.map((c) => c.id));
		const all = await api.getSessions({});
		sessions = all.filter((s) => classIds.has(s.class_id));
		const nextRates: Record<number, number | null> = {};
		await Promise.all(
			classes.map(async (c) => {
				const grid = await api.getAttendanceGrid(c.id);
				for (const s of grid.sessions) {
					if (!s.presences_saisies) {
						nextRates[s.id] = null;
						continue;
					}
					let present = 0;
					let total = 0;
					for (const e of grid.enrollments) {
						const cell = grid.cells[e.id + ':' + s.id];
						if (!cell) continue;
						total++;
						if (cell === 'present' || cell === 'absent_justifie') present++;
					}
					nextRates[s.id] = total ? Math.round((present / total) * 1000) / 10 : null;
				}
			})
		);
		rates = nextRates;
		loading = false;
	}

	const classById = $derived(new Map(classes.map((c) => [c.id, c])));
	const siteName = $derived(new Map(sites.map((s) => [s.id, s.nom])));
	const userName = $derived(new Map(users.map((u) => [u.id, `${u.prenoms} ${u.nom}`])));

	const filtered = $derived(
		sessions.filter((s) => {
			const cls = classById.get(s.class_id);
			if (!cls) return false;
			if (siteId && cls.site_id !== Number(siteId)) return false;
			if (levelId && cls.level_id !== Number(levelId)) return false;
			if (classId && s.class_id !== Number(classId)) return false;
			if (catechisteId && cls.catechiste_id !== Number(catechisteId)) return false;
			if (type && s.type !== type) return false;
			if (etat === 'a_saisir' && s.presences_saisies) return false;
			if (etat === 'saisie' && !s.presences_saisies) return false;
			if (date && s.date !== date) return false;
			if (from && s.date < from) return false;
			if (to && s.date > to) return false;
			return true;
		})
	);

	function taux(session: Session): string {
		if (!session.presences_saisies) return '—';
		const r = rates[session.id];
		return r == null ? '—' : r + ' %';
	}

	async function remind(session: Session) {
		await api.sendReminder(session.class_id, session.id);
		ui.toast('Relance envoyée au catéchiste', 'success');
	}

	async function exportCsv() {
		const header = 'date;type;classe;catechiste;etat;taux\n';
		const lines = filtered
			.map((s) => {
				const cls = classById.get(s.class_id);
				return `${s.date};${s.type};${cls?.nom ?? ''};${cls?.catechiste_id ? userName.get(cls.catechiste_id) : ''};${s.presences_saisies ? 'Saisie' : 'Non saisie'};${taux(s)}`;
			})
			.join('\n');
		downloadBlob(new Blob([header + lines], { type: 'text/csv' }), 'presences.csv');
	}

	$effect(() => {
		if (auth.user) void load();
	});
</script>

<div class="page space-y-4">
	<div class="flex flex-wrap items-end justify-between gap-3">
		<div>
			<h1 class="font-serif text-2xl text-[var(--color-primary)]">
				{isCure ? 'Saisir des présences' : 'Présences'}
			</h1>
			<p class="text-sm text-[var(--color-muted)]">
				{isCure
					? 'Choisissez une séance ou une messe pour saisir ou corriger les présences.'
					: 'Séances et messes de votre station, de la plus récente à la plus ancienne.'}
			</p>
		</div>
		{#if isResp}
			<Button variant="secondary" onclick={exportCsv}>Exporter CSV</Button>
		{/if}
	</div>

	<div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
		{#if isCure}
			<Select
				label="Station"
				bind:value={siteId}
				options={[{ value: '', label: 'Toutes' }, ...sites.map((s) => ({ value: String(s.id), label: s.nom }))]}
			/>
		{/if}
		<Select
			label="Niveau / Classe"
			bind:value={classId}
			options={[
				{ value: '', label: 'Toutes' },
				...classes.map((c) => ({ value: String(c.id), label: c.nom }))
			]}
		/>
		{#if isCure}
			<Select
				label="Catéchiste"
				bind:value={catechisteId}
				options={[
					{ value: '', label: 'Tous' },
					...users
						.filter((u) => u.role === 'catechiste')
						.map((u) => ({ value: String(u.id), label: `${u.prenoms} ${u.nom}` }))
				]}
			/>
		{/if}
		<Select
			label="Type"
			bind:value={type}
			options={[
				{ value: '', label: 'Tous' },
				{ value: 'seance', label: 'Séance' },
				{ value: 'messe', label: 'Messe' }
			]}
		/>
		<Select
			label="État"
			bind:value={etat}
			options={[
				{ value: '', label: 'Tous' },
				{ value: 'a_saisir', label: 'À saisir' },
				{ value: 'saisie', label: 'Saisie' }
			]}
		/>
		<Input label="Date" type="date" bind:value={date} />
		{#if isResp}
			<Input label="Du" type="date" bind:value={from} />
			<Input label="Au" type="date" bind:value={to} />
		{/if}
	</div>

	{#if loading}
		<p class="text-sm text-[var(--color-muted)]">Chargement…</p>
	{:else if filtered.length === 0}
		<EmptyState title="Aucune séance" description="Aucune séance ne correspond à ces filtres." />
	{:else}
		<div class="space-y-2">
			{#each filtered as s (s.id)}
				{@const cls = classById.get(s.class_id)}
				<div class="card-surface flex flex-wrap items-center justify-between gap-3 p-4">
					<a href={'/app/presences/' + s.id} class="min-w-0 flex-1">
						<p class="font-medium">{s.intitule || (s.type === 'messe' ? 'Messe' : 'Séance')}</p>
						<p class="text-sm text-[var(--color-muted)]">
							{formatDate(s.date)} · {s.type === 'messe' ? 'Messe' : 'Séance'}
							{#if cls} · {cls.nom}{/if}
							{#if cls?.catechiste_id} · {userName.get(cls.catechiste_id)}{/if}
							{#if cls} · {siteName.get(cls.site_id)}{/if}
						</p>
					</a>
					<div class="flex items-center gap-2">
						<span
							class="text-xs font-semibold {s.presences_saisies
								? 'text-[var(--color-success)]'
								: 'text-[var(--color-warning)]'}"
						>
							{isResp ? (s.presences_saisies ? 'Saisie' : 'Non saisie') : s.presences_saisies ? 'Saisie' : 'À saisir'}
							{#if isResp} · {taux(s)}{/if}
						</span>
						{#if isResp && !s.presences_saisies}
							<Button variant="secondary" onclick={() => remind(s)}>Relancer</Button>
						{/if}
						<a href={'/app/presences/' + s.id}>
							<Button variant="secondary">{isCure ? 'Saisir' : 'Voir'}</Button>
						</a>
					</div>
				</div>
			{/each}
		</div>
	{/if}
</div>
