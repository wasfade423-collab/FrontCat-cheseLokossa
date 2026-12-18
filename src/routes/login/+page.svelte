<script lang="ts">
	import { goto } from '$app/navigation';
	import Button from '#lib/components/ui/Button.svelte';
	import Input from '#lib/components/ui/Input.svelte';
	import { auth } from '#lib/stores/auth.svelte';
	import { ui } from '#lib/stores/ui.svelte';
	import { fr } from '#lib/i18n/fr';
	import { homePathForRole } from '#lib/utils/dashboard';
	import { USE_MOCK } from '#lib/api';
	let identifiant = $state('');
	let password = $state('');
	let loading = $state(false);
	let error = $state('');
	const demos = [
		['cure','Curé'],['directeur','Directeur'],['catechiste1','Catéchiste N3'],['catechiste2','Catéchiste Ste-Anne'],['responsable1','Responsable local'],['kt001','Catéchumène'],['admin','Admin']
	];
	async function submit(e: Event) {
		e.preventDefault();
		loading = true; error = '';
		try {
			const user = await auth.login(identifiant.trim(), password);
			if (user.must_change_password) goto('/change-password');
			else goto(homePathForRole(user.role));
		} catch (err) {
			error = err instanceof Error ? err.message : 'Connexion impossible';
			ui.toast(error, 'error');
		} finally { loading = false; }
	}
	function fill(id: string) { identifiant = id; password = 'Demo1234'; }
</script>
<div class="min-h-dvh lg:grid lg:grid-cols-2">
	<aside class="relative hidden overflow-hidden bg-[var(--color-primary)] p-10 text-white lg:flex lg:flex-col lg:justify-between">
		<div class="absolute inset-0 opacity-30" style="background: radial-gradient(circle at 20% 20%, #C9A227 0, transparent 40%), radial-gradient(circle at 80% 80%, #2B4C7E 0, transparent 45%), repeating-linear-gradient(45deg, transparent, transparent 12px, rgba(255,255,255,.04) 12px, rgba(255,255,255,.04) 24px);"></div>
		<div class="relative">
			<div class="mb-8 flex h-16 w-16 items-center justify-center rounded-2xl bg-white/10 text-[var(--color-accent)]">
				<svg viewBox="0 0 48 48" class="h-10 w-10" fill="currentColor"><path d="M22 6h4v36h-4zM10 18h28v4H10z"/></svg>
			</div>
			<h1 class="font-serif text-4xl leading-tight">Catéchèse<br/>Paroissiale</h1>
			<p class="mt-4 max-w-sm text-white/80">Paroisse Saint-Joseph — inscriptions, présences, notes et délibération en un seul lieu.</p>
		</div>
		<p class="relative text-sm text-white/60">Année 2026-2027</p>
	</aside>
	<main class="flex items-center justify-center px-4 py-10">
		<form class="w-full max-w-md space-y-5" onsubmit={submit}>
			<div class="lg:hidden">
				<p class="font-serif text-3xl text-[var(--color-primary)]">Catéchèse Paroissiale</p>
			</div>
			<h2 class="font-serif text-2xl text-[var(--color-primary)]">{fr.login.title}</h2>
			<Input label={fr.login.identifiant} bind:value={identifiant} required />
			<Input label={fr.login.password} type="password" bind:value={password} required />
			{#if error}<p class="text-sm text-[var(--color-danger)]">{error}</p>{/if}
			<Button type="submit" class="w-full" disabled={loading}>{loading ? 'Connexion…' : fr.login.submit}</Button>
			<p class="text-xs text-[var(--color-muted)]">{fr.login.forgot}</p>
			{#if USE_MOCK}
				<div class="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
					<p class="mb-3 text-sm font-semibold text-[var(--color-primary)]">{fr.login.demoAccounts}</p>
					<div class="grid grid-cols-1 gap-2 sm:grid-cols-2">
						{#each demos as [id, label]}
							<button type="button" class="rounded-xl border border-[var(--color-border)] px-3 py-2 text-left text-xs hover:bg-[var(--color-primary-50)]" onclick={() => fill(id)}>
								<span class="font-semibold">{label}</span><br/><span class="text-[var(--color-muted)]">{id} / Demo1234</span>
							</button>
						{/each}
					</div>
				</div>
			{/if}
		</form>
	</main>
</div>
