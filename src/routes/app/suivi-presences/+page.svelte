<script lang="ts">
	import {
		api,
		type Attendance,
		type AttendanceGrid,
		type Classe,
		type PresenceStatus,
		type Session,
		type Site,
		type User
	} from '#lib/api';
	import { auth } from '#lib/stores/auth.svelte';
	import Select from '#lib/components/ui/Select.svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import StatCard from '#lib/components/ui/StatCard.svelte';
	import Modal from '#lib/components/ui/Modal.svelte';
	import Badge from '#lib/components/ui/Badge.svelte';
	import EmptyState from '#lib/components/ui/EmptyState.svelte';
	import Skeleton from '#lib/components/ui/Skeleton.svelte';
	import { downloadBlob, formatDate, formatName, formatPercent } from '#lib/utils/format';
	import { sortClassesBySite } from '#lib/utils/classes';
	import { fr } from '#lib/i18n/fr';

	let classes = $state<Classe[]>([]);
	let sites = $state<Site[]>([]);
	let users = $state<User[]>([]);
	let siteId = $state('');
	let classId = $state(0);
	let month = $state('');
	let type = $state('');
	let grid = $state<AttendanceGrid | null>(null);
	let loading = $state(true);
	let detailOpen = $state(false);
	let detailSession = $state<Session | null>(null);
	let detailEnrollment = $state<{ id: number; nom: string; prenoms: string } | null>(null);
	let detailAttendance = $state<Attendance | null>(null);
	let detailLoading = $state(false);

	const multiStation = $derived(sites.length > 1);
	const visibleClasses = $derived(
		sortClassesBySite(
			classes.filter((c) => !siteId || c.site_id === Number(siteId)),
			sites
		)
	);
	const classSelectOptions = $derived(
		visibleClasses.map((c) => ({
			value: c.id,
			label: c.nom
		}))
	);
	const selectedClass = $derived(classes.find((c) => c.id === Number(classId)) ?? null);
	const catechistName = $derived.by(() => {
		const id = selectedClass?.catechiste_id;
		if (!id) return 'Sans catéchiste';
		const u = users.find((x) => x.id === id);
		return u ? formatName(u.prenoms, u.nom) : 'Sans catéchiste';
	});

	const months = $derived.by(() => {
		const set = new Set((grid?.sessions ?? []).map((s) => s.date.slice(0, 7)));
		return [...set].sort((a, b) => b.localeCompare(a));
	});

	const filteredSessions = $derived.by(() => {
		const list = [...(grid?.sessions ?? [])].sort(
			(a, b) => b.date.localeCompare(a.date) || b.id - a.id
		);
		return list.filter((s) => {
			if (month && !s.date.startsWith(month)) return false;
			if (type && s.type !== type) return false;
			return true;
		});
	});

	const counts = $derived.by(() => {
		if (!grid) return { p: 0, a: 0, j: 0, t: 0, rate: 0 };
		let p = 0,
			a = 0,
			j = 0,
			t = 0;
		for (const e of grid.enrollments) {
			for (const s of filteredSessions) {
				const v = grid.cells[e.id + ':' + s.id];
				if (!v) continue;
				t++;
				if (v === 'present') p++;
				else if (v === 'absent') a++;
				else j++;
			}
		}
		return { p, a, j, t, rate: t ? Math.round(((p + j) / t) * 1000) / 10 : 0 };
	});

	function monthLabel(ym: string) {
		const d = new Date(ym + '-01T12:00:00');
		return d.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
	}

	function headerDay(iso: string) {
		return new Date(iso + 'T12:00:00').toLocaleDateString('fr-FR', {
			day: '2-digit',
			month: 'short'
		});
	}

	function rateFor(enrollmentId: number) {
		if (!grid) return null;
		let present = 0;
		let total = 0;
		for (const s of filteredSessions) {
			const cell = grid.cells[enrollmentId + ':' + s.id];
			if (!cell) continue;
			total++;
			if (cell === 'present' || cell === 'absent_justifie') present++;
		}
		return total ? Math.round((present / total) * 1000) / 10 : null;
	}

	const color = (s: PresenceStatus | null) =>
		s === 'present'
			? 'bg-[var(--color-success)]'
			: s === 'absent'
				? 'bg-[var(--color-danger)]'
				: s === 'absent_justifie'
					? 'bg-[var(--color-warning)]'
					: 'bg-[var(--color-border)]';

	const letter = (s: PresenceStatus | null) =>
		s === 'present' ? 'P' : s === 'absent' ? 'A' : s === 'absent_justifie' ? 'J' : '·';

	async function loadMeta() {
		loading = true;
		[classes, sites, users] = await Promise.all([
			api.getClasses({ year_id: 2 }),
			api.getSites(),
			api.getUsers()
		]);
		if (!classId) classId = visibleClasses[0]?.id ?? classes[0]?.id ?? 0;
		loading = false;
	}

	async function loadGrid() {
		const id = Number(classId);
		if (!id) {
			grid = null;
			return;
		}
		grid = await api.getAttendanceGrid(id);
	}

	async function openDetail(session: Session, enrollment?: { id: number; nom: string; prenoms: string }) {
		detailSession = session;
		detailEnrollment = enrollment ?? null;
		detailAttendance = null;
		detailOpen = true;
		detailLoading = true;
		try {
			const items = await api.getSessionAttendances(session.id);
			detailAttendance = enrollment
				? (items.find((a) => a.enrollment_id === enrollment.id) ?? null)
				: null;
		} finally {
			detailLoading = false;
		}
	}

	function exportCsv() {
		if (!grid) return;
		const header = [
			'catechumene',
			'taux',
			...filteredSessions.map((s) => `${s.date} ${s.type === 'messe' ? 'Messe' : 'Seance'}`)
		].join(';');
		const lines = grid.enrollments.map((e) => {
			const cells = filteredSessions.map((s) => grid!.cells[e.id + ':' + s.id] ?? '');
			return [`${e.prenoms} ${e.nom}`, rateFor(e.id) ?? '', ...cells].join(';');
		});
		downloadBlob(new Blob([[header, ...lines].join('\n')], { type: 'text/csv' }), 'presences.csv');
	}

	$effect(() => {
		void loadMeta();
	});
	$effect(() => {
		void classId;
		void loadGrid();
	});
	$effect(() => {
		if (!visibleClasses.length) return;
		if (!visibleClasses.some((c) => c.id === Number(classId))) {
			classId = visibleClasses[0]!.id;
		}
	});
</script>

<div class="page space-y-4">
	<div class="flex flex-wrap items-end justify-between gap-3">
		<div>
			<h1 class="font-serif text-2xl text-[var(--color-primary)]">Suivi des présences</h1>
			<p class="mt-1 text-sm text-[var(--color-muted)]">
				Grille des séances et messes, de la plus récente à la plus ancienne.
			</p>
		</div>
		<div class="flex flex-wrap gap-2">
			{#if auth.user?.role === 'cure'}
				<a href="/app/presences"><Button>Saisir des présences</Button></a>
			{/if}
			<Button variant="secondary" onclick={exportCsv} disabled={!grid}>Exporter CSV</Button>
		</div>
	</div>

	<div class="card-surface grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
		{#if multiStation}
			<Select
				label="Station"
				bind:value={siteId}
				options={[
					{ value: '', label: 'Toutes les stations' },
					...sites.map((s) => ({ value: String(s.id), label: s.nom }))
				]}
			/>
		{/if}
		<Select label="Classe" bind:value={classId} options={classSelectOptions} />
		<Select
			label="Mois / Période"
			bind:value={month}
			options={[
				{ value: '', label: 'Tous les mois' },
				...months.map((m) => ({ value: m, label: monthLabel(m) }))
			]}
		/>
		<Select
			label="Type"
			bind:value={type}
			options={[
				{ value: '', label: 'Toutes' },
				{ value: 'seance', label: 'Séances' },
				{ value: 'messe', label: 'Messes' }
			]}
		/>
	</div>

	<div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
		<StatCard label="Présents" value={counts.p} />
		<StatCard label="Absents non justifiés" value={counts.a} />
		<StatCard label="Absents justifiés" value={counts.j} />
		<StatCard label="Taux moyen" value={formatPercent(counts.rate, 1)} hint={counts.t + ' saisies filtrées'} />
	</div>

	{#if loading}
		<Skeleton class="h-64" />
	{:else if !grid || filteredSessions.length === 0}
		<EmptyState title="Aucune séance" description="Aucune séance ne correspond à ces filtres." />
	{:else}
		<div class="mb-1 flex flex-wrap gap-3 text-xs text-[var(--color-muted)]">
			<span class="inline-flex items-center gap-1"><span class="h-3 w-3 rounded bg-[var(--color-success)]"></span> Présent</span>
			<span class="inline-flex items-center gap-1"><span class="h-3 w-3 rounded bg-[var(--color-danger)]"></span> Absent non justifié</span>
			<span class="inline-flex items-center gap-1"><span class="h-3 w-3 rounded bg-[var(--color-warning)]"></span> Absent justifié</span>
		</div>
		<div class="card-surface max-h-[70vh] snap-x snap-mandatory overflow-auto">
			<table class="w-full min-w-max border-separate border-spacing-0 text-xs">
				<thead>
					<tr>
						<th
							class="sticky top-0 left-0 z-30 min-w-32 border-r border-b border-[var(--color-border)] bg-[var(--color-surface)] p-3 text-left shadow-[6px_0_10px_-8px_rgba(17,34,58,0.45)] sm:min-w-40"
						>
							Catéchumène
						</th>
						{#each filteredSessions as s (s.id)}
							<th class="sticky top-0 z-20 min-w-[4.5rem] snap-start border-b border-[var(--color-border)] bg-[var(--color-surface)] p-2 text-center">
								<button
									type="button"
									class="flex min-w-16 flex-col items-center gap-0.5 rounded-lg px-1 py-1 hover:bg-[var(--color-primary-50)]"
									onclick={() => openDetail(s)}
								>
									<span class="font-semibold text-[var(--color-text)]">{headerDay(s.date)}</span>
									<span class="text-[10px] text-[var(--color-muted)]">{s.date.slice(0, 4)}</span>
									<span
										class="rounded-full px-1.5 py-0.5 text-[9px] font-semibold {s.type === 'messe'
											? 'bg-[var(--color-accent-50)] text-[var(--color-accent-600)]'
											: 'bg-[var(--color-primary-50)] text-[var(--color-primary)]'}"
									>
										{s.type === 'messe' ? 'Messe' : 'Séance'}
									</span>
								</button>
							</th>
						{/each}
						<th
							class="sticky top-0 right-0 z-30 min-w-16 border-b border-l border-[var(--color-border)] bg-[var(--color-surface)] p-3 text-center shadow-[-6px_0_10px_-8px_rgba(17,34,58,0.45)]"
						>
							Taux
						</th>
					</tr>
				</thead>
				<tbody>
					{#each grid.enrollments as e (e.id)}
						<tr>
							<td
								class="sticky left-0 z-10 border-r border-b border-[var(--color-border)] bg-[var(--color-surface)] p-3 font-medium whitespace-nowrap shadow-[6px_0_10px_-8px_rgba(17,34,58,0.45)]"
							>
								{e.prenoms}
								{e.nom}
							</td>
							{#each filteredSessions as s (s.id)}
								{@const cell = grid.cells[e.id + ':' + s.id]}
								<td class="border-b border-[var(--color-border)] p-1 text-center">
									<button
										type="button"
										class="inline-flex h-7 w-7 items-center justify-center rounded {color(cell)} text-[10px] font-bold text-white"
										aria-label="{e.prenoms} {e.nom} — {headerDay(s.date)}"
										onclick={() => openDetail(s, e)}
									>
										{letter(cell)}
									</button>
								</td>
							{/each}
							<td
								class="sticky right-0 z-10 border-b border-l border-[var(--color-border)] bg-[var(--color-surface)] p-3 text-center font-semibold tabular-nums shadow-[-6px_0_10px_-8px_rgba(17,34,58,0.45)] {(rateFor(e.id) ?? 0) < 75
									? 'text-[var(--color-danger)]'
									: 'text-[var(--color-success)]'}"
							>
								{formatPercent(rateFor(e.id))}
							</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	{/if}
</div>

<Modal bind:open={detailOpen} title={detailSession?.intitule || (detailSession?.type === 'messe' ? 'Messe' : 'Séance')}>
	{#if detailSession}
		<div class="space-y-3 text-sm">
			<p><span class="text-[var(--color-muted)]">Date :</span> {formatDate(detailSession.date, { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' })}</p>
			<p class="flex items-center gap-2">
				<span class="text-[var(--color-muted)]">Type :</span>
				<Badge tone={detailSession.type === 'messe' ? 'accent' : 'info'}>
					{detailSession.type === 'messe' ? 'Messe' : 'Séance'}
				</Badge>
			</p>
			<p><span class="text-[var(--color-muted)]">Classe :</span> {selectedClass?.nom ?? '—'}</p>
			<p><span class="text-[var(--color-muted)]">Catéchiste :</span> {catechistName}</p>
			{#if detailEnrollment}
				<p>
					<span class="text-[var(--color-muted)]">Catéchumène :</span>
					{formatName(detailEnrollment.prenoms, detailEnrollment.nom)}
				</p>
				{#if detailLoading}
					<p class="text-[var(--color-muted)]">Chargement du motif…</p>
				{:else}
					<p>
						<span class="text-[var(--color-muted)]">Statut :</span>
						{detailAttendance ? fr.presence[detailAttendance.statut] : 'Non saisi'}
					</p>
					<p>
						<span class="text-[var(--color-muted)]">Motif :</span>
						{detailAttendance?.motif || '—'}
					</p>
				{/if}
			{:else}
				<p class="text-[var(--color-muted)]">Cliquez une case pour voir le statut et le motif d’un catéchumène.</p>
			{/if}
			{#if auth.user?.role === 'cure'}
				<a href={'/app/presences/' + detailSession.id}><Button class="w-full">Ouvrir la saisie</Button></a>
			{/if}
		</div>
	{/if}
</Modal>
