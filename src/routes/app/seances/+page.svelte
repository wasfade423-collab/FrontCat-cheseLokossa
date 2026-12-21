<script lang="ts">
	import { api, ApiClientError, type Session } from '#lib/api';
	import { auth } from '#lib/stores/auth.svelte';
	import { ui } from '#lib/stores/ui.svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import Card from '#lib/components/ui/Card.svelte';
	import Input from '#lib/components/ui/Input.svelte';
	import Select from '#lib/components/ui/Select.svelte';
	import { formatDate } from '#lib/utils/format';
	import { FUTURE_SESSION_MESSAGE, isFutureIso, todayIso } from '#lib/utils/dates';
	let sessions = $state<Session[]>([]);
	let date = $state(todayIso());
	let type = $state<'seance'|'messe'>('seance');
	let intitule = $state('');
	let dateError = $state('');
	const today = todayIso();
	async function load() {
		if (!auth.user?.class_id) return;
		sessions = await api.getSessions({ class_id: auth.user.class_id });
	}
	async function create() {
		if (isFutureIso(date)) {
			dateError = FUTURE_SESSION_MESSAGE;
			ui.toast(FUTURE_SESSION_MESSAGE, 'warning');
			return;
		}
		dateError = '';
		try {
			await api.createSession({ class_id: auth.user!.class_id!, date, type, intitule: intitule || undefined });
			ui.toast('Séance créée', 'success');
			intitule = '';
			await load();
		} catch (err) {
			const message = err instanceof ApiClientError ? err.message : 'Impossible de créer la séance';
			dateError = message;
			ui.toast(message, 'error');
		}
	}
	$effect(() => { if (auth.user) void load(); });
</script>
<div class="page space-y-4">
	<h1 class="font-serif text-2xl text-[var(--color-primary)]">Séances & messes</h1>
	<Card title="Nouvelle séance">
		<div class="grid gap-3 sm:grid-cols-3">
			<Input label="Date" type="date" bind:value={date} max={today} error={dateError} />
			<Select label="Type" bind:value={type} options={[{value:'seance',label:'Séance'},{value:'messe',label:'Messe'}]} />
			<Input label="Intitulé" bind:value={intitule} />
		</div>
		<Button class="mt-4" onclick={create}>Créer</Button>
	</Card>
	<div class="space-y-2">
		{#each sessions as s}
			<a class="card-surface flex items-center justify-between p-4 hover:border-[var(--color-primary)]" href={'/app/presences/' + s.id}>
				<div>
					<p class="font-medium">{s.intitule || (s.type === 'messe' ? 'Messe' : 'Séance')}</p>
					<p class="text-sm text-[var(--color-muted)]">{formatDate(s.date)} · {s.type}</p>
				</div>
				<span class="flex items-center gap-2">
					<span class="text-xs font-semibold {s.presences_saisies ? 'text-[var(--color-success)]' : 'text-[var(--color-warning)]'}">{s.presences_saisies ? 'Saisie' : 'À saisir'}</span>
					<Button variant="secondary">{s.presences_saisies ? 'Corriger' : 'Saisir'}</Button>
				</span>
			</a>
		{/each}
	</div>
</div>
