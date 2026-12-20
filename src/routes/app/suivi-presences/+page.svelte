<script lang="ts">
	import { api, type AttendanceGrid, type Classe, type Site } from '#lib/api';
	import Select from '#lib/components/ui/Select.svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import { downloadBlob, formatPercent } from '#lib/utils/format';
	import StatCard from '#lib/components/ui/StatCard.svelte';
	import { classOptions } from '#lib/utils/classes';
	let classes = $state<Classe[]>([]);
	let sites = $state<Site[]>([]);
	let classId = $state(0);
	let grid = $state<AttendanceGrid | null>(null);
	const options = $derived(classOptions(classes, sites));
	async function loadClasses() {
		[classes, sites] = await Promise.all([api.getClasses({ year_id: 2 }), api.getSites()]);
		classId = Number(options[0]?.value) || 0;
	}
	async function loadGrid() {
		if (!classId) return;
		grid = await api.getAttendanceGrid(classId);
	}
	const color = (s: string | null) => s==='present'?'bg-[var(--color-success)]':s==='absent'?'bg-[var(--color-danger)]':s==='absent_justifie'?'bg-[var(--color-warning)]':'bg-[var(--color-border)]';
	const counts = $derived.by(() => {
		if (!grid) return { p: 0, a: 0, j: 0, t: 0, rate: 0 };
		let p = 0, a = 0, j = 0, t = 0;
		for (const v of Object.values(grid.cells)) {
			if (!v) continue;
			t++;
			if (v === 'present') p++;
			else if (v === 'absent') a++;
			else j++;
		}
		return { p, a, j, t, rate: t ? Math.round(((p + j) / t) * 1000) / 10 : 0 };
	});
	$effect(() => { void loadClasses(); });
	$effect(() => { void classId; void loadGrid(); });
</script>
<div class="page space-y-4">
	<div class="flex flex-wrap items-end justify-between gap-3">
		<h1 class="font-serif text-2xl text-[var(--color-primary)]">Suivi des présences</h1>
		<div class="flex flex-wrap gap-2">
			<a href="/app/presences"><Button>Saisir des présences</Button></a>
			<Button variant="secondary" onclick={async () => downloadBlob(await api.downloadResultsExport(), 'presences.csv')}>Exporter</Button>
		</div>
	</div>
	<Select label="Classe" bind:value={classId} {options} />
	{#if grid}
		<div class="grid gap-3 sm:grid-cols-4">
			<StatCard label="Présents" value={counts.p} />
			<StatCard label="Absents sans justification" value={counts.a} />
			<StatCard label="Absents justifiés" value={counts.j} />
			<StatCard label="Taux" value={formatPercent(counts.rate, 1)} />
		</div>
		<div class="card-surface overflow-auto">
			<table class="min-w-max text-xs">
				<thead><tr><th class="sticky left-0 bg-[var(--color-surface)] p-2 text-left">Catéchumène</th>
					{#each grid.sessions as s}<th class="p-2">{s.date.slice(5)}</th>{/each}
				</tr></thead>
				<tbody>
					{#each grid.enrollments as e}
						<tr class="border-t border-[var(--color-border)]">
							<td class="sticky left-0 bg-[var(--color-surface)] p-2 font-medium">{e.prenoms} {e.nom}</td>
							{#each grid.sessions as s}
								<td class="p-1 text-center"><span class="inline-block h-6 w-6 rounded {color(grid.cells[e.id+':'+s.id])} text-[10px] font-bold text-white leading-6">{(grid.cells[e.id+':'+s.id]||'?')[0]?.toUpperCase()}</span></td>
							{/each}
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	{/if}
</div>
