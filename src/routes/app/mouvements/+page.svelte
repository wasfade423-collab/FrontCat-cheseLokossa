<script lang="ts">
	import { api, type Mouvement, type User } from '#lib/api';
	import { auth } from '#lib/stores/auth.svelte';
	import { ui } from '#lib/stores/ui.svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import Card from '#lib/components/ui/Card.svelte';
	import EmptyState from '#lib/components/ui/EmptyState.svelte';
	import Input from '#lib/components/ui/Input.svelte';
	import Modal from '#lib/components/ui/Modal.svelte';
	import Select from '#lib/components/ui/Select.svelte';
	import Skeleton from '#lib/components/ui/Skeleton.svelte';
	import { canAction } from '#lib/utils/permissions';

	let items = $state<Mouvement[]>([]);
	let users = $state<User[]>([]);
	let loading = $state(true);
	let error = $state('');
	let open = $state(false);
	let nom = $state('');
	let description = $state('');
	let responsableId = $state('');
	let createAccount = $state(false);
	let rNom = $state('');
	let rPrenoms = $state('');
	let createdCreds = $state<{ identifiant: string; pwd: string } | null>(null);

	const canCreate = $derived(canAction(auth.user?.role, 'creer_mouvement'));
	const siteId = $derived(auth.user?.site_id ?? undefined);

	async function load() {
		loading = true;
		error = '';
		try {
			items = await api.getMouvements({
				site_id: auth.user?.role === 'responsable_local' ? siteId : undefined
			});
			users = await api.getUsers(siteId ? { site_id: siteId } : {});
		} catch (e) {
			error = e instanceof Error ? e.message : 'Erreur';
		} finally {
			loading = false;
		}
	}

	function responsableName(id: number) {
		const u = users.find((x) => x.id === id);
		return u ? `${u.prenoms} ${u.nom}` : '—';
	}

	async function create() {
		try {
			const res = await api.createMouvement({
				site_id: siteId || 2,
				nom,
				description,
				responsable_id: createAccount ? undefined : Number(responsableId),
				nouveau_responsable: createAccount
					? { nom: rNom, prenoms: rPrenoms }
					: undefined
			});
			if (res.mot_de_passe_temporaire) {
				createdCreds = {
					identifiant: res.responsable.identifiant,
					pwd: res.mot_de_passe_temporaire
				};
			}
			ui.toast('Mouvement créé', 'success');
			open = false;
			await load();
		} catch (e) {
			ui.toast(e instanceof Error ? e.message : 'Erreur', 'error');
		}
	}

	$effect(() => {
		void load();
	});
</script>

<div class="page space-y-4">
	<div class="flex flex-wrap items-end justify-between gap-3">
		<h1 class="font-serif text-2xl text-[var(--color-primary)]">Mouvements</h1>
		{#if canCreate}
			<Button onclick={() => (open = true)}>Créer un mouvement</Button>
		{/if}
	</div>
	{#if createdCreds}
		<Card title="Compte responsable créé — identifiants à remettre une seule fois">
			<p class="font-mono text-sm">Identifiant : <strong>{createdCreds.identifiant}</strong></p>
			<p class="font-mono text-sm">Mot de passe temporaire : <strong>{createdCreds.pwd}</strong></p>
		</Card>
	{/if}
	{#if loading}
		<Skeleton class="h-32" />
	{:else if error}
		<p class="text-[var(--color-danger)]">{error}</p>
	{:else if items.length === 0}
		<EmptyState title="Aucun mouvement" description="Créez le premier mouvement de la station." />
	{:else}
		<div class="grid gap-3 sm:grid-cols-2">
			{#each items as m (m.id)}
				<a href="/app/mouvements/{m.id}" class="card-surface block p-4">
					<p class="font-semibold">{m.nom}</p>
					<p class="text-sm text-[var(--color-muted)]">Responsable : {responsableName(m.responsable_id)}</p>
					<p class="text-sm">{m.effectif} membre{m.effectif > 1 ? 's' : ''}{#if !m.actif} · inactif{/if}</p>
				</a>
			{/each}
		</div>
	{/if}
</div>

<Modal bind:open title="Créer un mouvement">
	<div class="space-y-3">
		<Input label="Nom" bind:value={nom} required />
		<Input label="Description" bind:value={description} />
		<label class="flex items-center gap-2 text-sm">
			<input type="checkbox" bind:checked={createAccount} class="h-5 w-5" />
			Créer un compte responsable de mouvement
		</label>
		{#if createAccount}
			<Input label="Nom du responsable" bind:value={rNom} required />
			<Input label="Prénoms du responsable" bind:value={rPrenoms} required />
		{:else}
			<Select
				label="Responsable"
				bind:value={responsableId}
				options={users.map((u) => ({ value: String(u.id), label: `${u.prenoms} ${u.nom} (${u.identifiant})` }))}
			/>
		{/if}
		<Button class="w-full" onclick={create}>Créer</Button>
	</div>
</Modal>
