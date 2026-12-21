<script lang="ts">
	import { api, type ParentAccount, type ParentLien } from '#lib/api';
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
	import { canAction } from '#lib/utils/permissions';

	let parents = $state<ParentAccount[]>([]);
	let q = $state('');
	let loading = $state(true);
	let error = $state('');
	let open = $state(false);
	let nom = $state('');
	let prenoms = $state('');
	let email = $state('');
	let telephone = $state('');
	let catechumeneId = $state('');
	let lien = $state<ParentLien>('mere');
	let created = $state<{ identifiant: string; pwd: string } | null>(null);

	const canCreate = $derived(canAction(auth.user?.role, 'creer_parent'));

	async function load() {
		loading = true;
		error = '';
		try {
			parents = await api.getParents({
				site_id: auth.user?.role === 'responsable_local' ? (auth.user.site_id ?? undefined) : undefined,
				q: q || undefined
			});
		} catch (e) {
			error = e instanceof Error ? e.message : 'Erreur';
		} finally {
			loading = false;
		}
	}

	async function create() {
		try {
			const res = await api.createParent({
				nom,
				prenoms,
				email,
				telephone,
				catechumene_ids: catechumeneId ? [Number(catechumeneId)] : [],
				lien
			});
			created = { identifiant: res.parent.identifiant, pwd: res.mot_de_passe_temporaire };
			ui.toast('Compte parent créé', 'success');
			if (res.mot_de_passe_temporaire) {
				ui.toast(`E-mail envoyé à ${email}`, 'info');
			}
			open = false;
			await load();
		} catch (e) {
			ui.toast(e instanceof Error ? e.message : 'Erreur', 'error');
		}
	}

	$effect(() => {
		void q;
		void load();
	});
</script>

<div class="page space-y-4">
	<div class="flex flex-wrap items-end justify-between gap-3">
		<h1 class="font-serif text-2xl text-[var(--color-primary)]">Parents et tuteurs</h1>
		{#if canCreate}
			<Button onclick={() => (open = true)}>Créer un compte parent</Button>
		{/if}
	</div>
	<SearchInput bind:value={q} placeholder="Nom, e-mail ou téléphone" />
	{#if created}
		<Card title="Identifiants à remettre une seule fois">
			<p class="font-mono text-sm">Identifiant : <strong>{created.identifiant}</strong></p>
			<p class="font-mono text-sm">Mot de passe temporaire : <strong>{created.pwd || 'compte existant rattaché'}</strong></p>
		</Card>
	{/if}
	{#if loading}
		<Skeleton class="h-32" />
	{:else if error}
		<p class="text-[var(--color-danger)]">{error}</p>
	{:else if parents.length === 0}
		<EmptyState title="Aucun parent" description="Aucun compte parent n'est encore lié." />
	{:else}
		<div class="space-y-2">
			{#each parents as p (p.id)}
				<div class="card-surface p-4">
					<p class="font-semibold">{p.prenoms} {p.nom}</p>
					<p class="text-sm text-[var(--color-muted)]">{p.identifiant} · {p.email ?? '—'} · {p.telephone ?? '—'}</p>
					<p class="mt-2 text-sm">
						Enfants :
						{p.enfants.map((e) => `${e.prenoms} ${e.nom} (${e.lien})`).join(', ') || '—'}
					</p>
				</div>
			{/each}
		</div>
	{/if}
</div>

<Modal bind:open title="Nouveau compte parent">
	<div class="space-y-3">
		<Input label="Nom" bind:value={nom} required />
		<Input label="Prénoms" bind:value={prenoms} required />
		<Input label="E-mail" type="email" bind:value={email} required />
		<Input label="Téléphone" bind:value={telephone} />
		<Input label="Identifiant catéchumène (id numérique)" bind:value={catechumeneId} />
		<Select
			label="Lien"
			bind:value={lien}
			options={[
				{ value: 'pere', label: 'Père' },
				{ value: 'mere', label: 'Mère' },
				{ value: 'tuteur', label: 'Tuteur' },
				{ value: 'autre', label: 'Autre' }
			]}
		/>
		<Button class="w-full" onclick={create}>Créer</Button>
	</div>
</Modal>
