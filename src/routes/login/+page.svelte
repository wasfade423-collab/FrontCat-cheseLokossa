<script lang="ts">
	import { goto } from '$app/navigation';
	import Button from '#lib/components/ui/Button.svelte';
	import Input from '#lib/components/ui/Input.svelte';
	import ThemeToggle from '#lib/components/ui/ThemeToggle.svelte';
	import { auth } from '#lib/stores/auth.svelte';
	import { ui } from '#lib/stores/ui.svelte';
	import { fr } from '#lib/i18n/fr';
	import { homePathForRole } from '#lib/utils/dashboard';
	import { USE_MOCK } from '#lib/api';
	import { reveal } from '#lib/actions/reveal';

	let identifiant = $state('');
	let password = $state('');
	let loading = $state(false);
	let error = $state('');
	const demos = [
		{ id: 'cure', label: 'Curé', hint: 'Pilotage paroissial' },
		{ id: 'directeur', label: 'Directeur', hint: 'Comité de catéchèse' },
		{ id: 'catechiste1', label: 'Catéchiste N3', hint: 'Paroisse Saint-Joseph' },
		{ id: 'catechiste2', label: 'Catéchiste Ste-Anne', hint: 'Station Sainte-Anne' },
		{ id: 'responsable1', label: 'Responsable local', hint: 'Station Sainte-Anne' },
		{ id: 'kt001', label: 'Catéchumène', hint: 'Espace élève' },
		{ id: 'admin', label: 'Admin', hint: 'Comptes et audit' },
		{ id: 'parent1', label: 'Parent (2 enfants)', hint: 'Lecture seule' },
		{ id: 'parent2', label: 'Parent', hint: 'Un enfant' },
		{ id: 'mouv1', label: 'Resp. Chorale', hint: 'Sainte-Anne' },
		{ id: 'mouv2', label: 'Resp. Lecteurs', hint: 'Paroisse' },
		{ id: 'secretaire1', label: 'Secrétaire', hint: 'Inscriptions et paiements' }
	];

	async function submit(e: Event) {
		e.preventDefault();
		loading = true;
		error = '';
		try {
			const user = await auth.login(identifiant.trim(), password);
			if (user.must_change_password) goto('/change-password');
			else goto(homePathForRole(user.role));
		} catch (err) {
			error = err instanceof Error ? err.message : 'Connexion impossible';
			ui.toast(error, 'error');
		} finally {
			loading = false;
		}
	}

	function fill(id: string) {
		identifiant = id;
		password = 'Demo1234';
	}
</script>

<div class="login-shell">
	<div class="login-pattern" aria-hidden="true"></div>
	<svg
		class="pointer-events-none absolute -top-16 -left-10 h-72 w-72 text-white/10"
		viewBox="0 0 200 200"
		fill="none"
		aria-hidden="true"
	>
		<path d="M40 20h20v160H40zM20 70h160v20H20z" fill="currentColor" />
		<circle cx="150" cy="46" r="28" stroke="currentColor" stroke-width="2" />
	</svg>

	<div class="absolute top-4 right-4 z-20 sm:top-6 sm:right-6">
		<ThemeToggle />
	</div>

	<div class="relative z-10 mx-auto grid min-h-dvh max-w-6xl items-center gap-8 px-4 py-10 lg:grid-cols-[1.05fr_0.95fr] lg:px-8">
		<section class="hidden text-white lg:block" use:reveal>
			<div class="mb-8 flex h-16 w-16 items-center justify-center rounded-2xl bg-white/10 text-[var(--accent-gold)] ring-1 ring-white/15">
				<svg viewBox="0 0 48 48" class="h-10 w-10" fill="currentColor"
					><path d="M22 6h4v36h-4zM10 18h28v4H10z" /></svg
				>
			</div>
			<p class="text-sm font-semibold tracking-[0.18em] text-[var(--accent-gold)] uppercase">
				Paroisse Saint-Joseph
			</p>
			<h1 class="mt-3 font-serif text-5xl leading-tight">Catéchèse<br />Paroissiale</h1>
			<p class="mt-5 max-w-md text-base text-white/78">
				Inscriptions, présences, notes et délibération réunis dans un espace clair pour chaque rôle
				de la paroisse.
			</p>
			<div class="mt-8 flex flex-wrap gap-2">
				<span class="rounded-full bg-white/10 px-3 py-1 text-xs ring-1 ring-white/15">Année 2026-2027</span>
				<span class="rounded-full bg-white/10 px-3 py-1 text-xs ring-1 ring-white/15">Mode démo</span>
				<span class="rounded-full bg-white/10 px-3 py-1 text-xs ring-1 ring-white/15">Hors ligne prêt</span>
			</div>
		</section>

		<section class="glass-panel rounded-[1.75rem] p-5 text-[var(--text)] sm:p-7" use:reveal={80}>
			<div class="mb-6 lg:hidden">
				<p class="font-serif text-3xl text-[var(--primary)]">Catéchèse Paroissiale</p>
				<p class="mt-1 text-sm text-[var(--text-muted)]">Paroisse Saint-Joseph</p>
			</div>
			<h2 class="font-serif text-2xl text-[var(--primary)]">{fr.login.title}</h2>
			<p class="mt-1 text-sm text-[var(--text-muted)]">{fr.login.subtitle}</p>

			<form class="mt-5 space-y-4" onsubmit={submit}>
				<Input label={fr.login.identifiant} bind:value={identifiant} required testid="login-identifiant" />
				<Input label={fr.login.password} type="password" bind:value={password} required testid="login-password" />
				{#if error}<p class="text-sm text-[var(--danger)]" data-testid="login-error">{error}</p>{/if}
				<Button type="submit" class="w-full" disabled={loading} data-testid="login-submit"
					>{loading ? 'Connexion…' : fr.login.submit}</Button
				>
				<p class="text-xs text-[var(--text-muted)]">{fr.login.forgot}</p>
			</form>

			{#if USE_MOCK}
				<div class="mt-5">
					<p class="mb-3 text-sm font-semibold text-[var(--primary)]">{fr.login.demoAccounts}</p>
					<div class="stagger grid grid-cols-1 gap-2 sm:grid-cols-2">
						{#each demos as demo}
							<button type="button" class="demo-role-card" onclick={() => fill(demo.id)}>
								<span class="block font-semibold text-[var(--text)]">{demo.label}</span>
								<span class="mt-0.5 block text-xs text-[var(--text-muted)]">{demo.hint}</span>
								<span class="mt-1.5 block text-[11px] font-medium text-[var(--primary)]">{demo.id} / Demo1234</span>
							</button>
						{/each}
					</div>
				</div>
			{/if}
		</section>
	</div>
</div>
