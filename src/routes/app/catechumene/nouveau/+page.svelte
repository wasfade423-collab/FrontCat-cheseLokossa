<script lang="ts">
	import { api } from '#lib/api';
	import { auth } from '#lib/stores/auth.svelte';
	import { ui } from '#lib/stores/ui.svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import Input from '#lib/components/ui/Input.svelte';
	import Select from '#lib/components/ui/Select.svelte';
	import Card from '#lib/components/ui/Card.svelte';
	let step = $state(1);
	let nom = $state(''); let prenoms = $state(''); let date_naissance = $state(''); let lieu_naissance = $state('Cotonou');
	let sexe = $state<'M'|'F'>('M'); let contact_tuteur = $state(''); let email = $state('');
	let est_baptise = $state(true); let date_bapteme = $state(''); let paroisse_bapteme = $state('Paroisse Saint-Joseph');
	let dup = $state(false); let result = $state<{identifiant:string; pwd:string}|null>(null);
	async function checkDup() {
		dup = await api.checkDuplicate(nom, date_naissance);
	}
	async function submit() {
		try {
			if (step === 1) { await checkDup(); step = 2; return; }
			const res = await api.createCatechumene({
				class_id: auth.user!.class_id!,
				force: dup,
				catechumene: { nom, prenoms, date_naissance, lieu_naissance, sexe, contact_tuteur, email: email || undefined, est_baptise, date_bapteme: date_bapteme || null, paroisse_bapteme: paroisse_bapteme || null, photo_url: null }
			});
			result = { identifiant: res.catechumene.identifiant, pwd: res.mot_de_passe_temporaire };
			ui.toast('Catéchumène créé', 'success');
		} catch (e) { ui.toast(e instanceof Error ? e.message : 'Erreur', 'error'); }
	}
</script>
<div class="page max-w-xl space-y-4">
	<h1 class="font-serif text-2xl text-[var(--color-primary)]">Nouveau catéchumène</h1>
	{#if result}
		<Card title="Compte créé">
			<p class="text-sm">Remettez ces identifiants à la famille :</p>
			<div class="mt-4 rounded-xl bg-[var(--color-primary-50)] p-4 font-mono text-sm">
				<p>Identifiant : <strong>{result.identifiant}</strong></p>
				<p>Mot de passe temporaire : <strong>{result.pwd}</strong></p>
			</div>
			<div class="mt-4 flex gap-2">
				<Button onclick={() => navigator.clipboard.writeText(result!.identifiant + ' / ' + result!.pwd)}>Copier</Button>
				<Button variant="secondary" onclick={() => window.print()}>Imprimer</Button>
				<a href="/app/ma-classe"><Button variant="ghost">Retour à la classe</Button></a>
			</div>
		</Card>
	{:else}
		<Card title={step === 1 ? 'Identité' : 'Contacts & baptême'}>
			{#if step === 1}
				<div class="space-y-3">
					<Input label="Nom" bind:value={nom} required />
					<Input label="Prénoms" bind:value={prenoms} required />
					<Input label="Date de naissance" type="date" bind:value={date_naissance} required />
					<Input label="Lieu de naissance" bind:value={lieu_naissance} required />
					<Select label="Sexe" bind:value={sexe} options={[{value:'M',label:'Masculin'},{value:'F',label:'Féminin'}]} />
					{#if dup}<p class="text-sm text-[var(--color-warning)]">Attention : un doublon possible (même nom + date) a été détecté.</p>{/if}
				</div>
			{:else}
				<div class="space-y-3">
					<Input label="Contact parent / tuteur" bind:value={contact_tuteur} required />
					<Input label="E-mail" type="email" bind:value={email} />
					<label class="flex items-center gap-2 text-sm"><input type="checkbox" bind:checked={est_baptise} class="h-5 w-5" /> Baptisé</label>
					{#if est_baptise}
						<Input label="Date de baptême" type="date" bind:value={date_bapteme} />
						<Input label="Paroisse de baptême" bind:value={paroisse_bapteme} />
					{/if}
				</div>
			{/if}
			<div class="mt-5 flex justify-between">
				{#if step === 2}<Button variant="ghost" onclick={() => (step = 1)}>Retour</Button>{:else}<span></span>{/if}
				<Button onclick={submit}>{step === 1 ? 'Continuer' : 'Créer le compte'}</Button>
			</div>
		</Card>
	{/if}
</div>
