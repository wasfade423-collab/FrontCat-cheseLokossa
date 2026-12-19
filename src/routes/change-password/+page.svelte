<script lang="ts">
	import { goto } from '$app/navigation';
	import Button from '#lib/components/ui/Button.svelte';
	import Input from '#lib/components/ui/Input.svelte';
	import ThemeToggle from '#lib/components/ui/ThemeToggle.svelte';
	import { auth } from '#lib/stores/auth.svelte';
	import { ui } from '#lib/stores/ui.svelte';
	import { homePathForRole } from '#lib/utils/dashboard';
	let current = $state(''); let next = $state(''); let confirm = $state('');
	async function submit(e: Event) {
		e.preventDefault();
		if (next !== confirm) return ui.toast('Les mots de passe ne correspondent pas', 'error');
		try {
			await auth.changePassword(current, next);
			ui.toast('Mot de passe mis à jour', 'success');
			if (auth.user) goto(homePathForRole(auth.user.role));
		} catch (err) { ui.toast(err instanceof Error ? err.message : 'Erreur', 'error'); }
	}
</script>
<div class="relative mx-auto flex min-h-dvh max-w-md items-center px-4">
	<div class="absolute top-4 right-4"><ThemeToggle compact /></div>
	<form class="card-surface w-full space-y-4 p-6" onsubmit={submit}>
		<h1 class="font-serif text-2xl text-[var(--color-primary)]">Changer le mot de passe</h1>
		<p class="text-sm text-[var(--color-muted)]">Obligatoire à la première connexion.</p>
		<Input label="Mot de passe actuel" type="password" bind:value={current} required />
		<Input label="Nouveau mot de passe" type="password" bind:value={next} required />
		<Input label="Confirmation" type="password" bind:value={confirm} required />
		<Button type="submit" class="w-full">Enregistrer</Button>
	</form>
</div>
