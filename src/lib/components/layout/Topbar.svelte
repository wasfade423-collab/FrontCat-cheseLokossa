<script lang="ts">
	import { page } from '$app/state';
	import NotificationBell from './NotificationBell.svelte';
	import { auth } from '#lib/stores/auth.svelte';
	import { initials } from '#lib/utils/format';
	import { Menu } from '@lucide/svelte';
	import ThemeToggle from '#lib/components/ui/ThemeToggle.svelte';

	let { onmenu }: { onmenu?: () => void } = $props();

	const titles: [string, string][] = [
		['/app/dashboard', 'Tableau de bord'],
		['/app/ma-classe', 'Ma classe'],
		['/app/catechumene/nouveau', 'Nouveau catéchumène'],
		['/app/catechumenes', 'Catéchumènes'],
		['/app/seances', 'Séances & messes'],
		['/app/presences', 'Présences'],
		['/app/notes', 'Saisie des notes'],
		['/app/evaluations', 'Évaluations'],
		['/app/parametres-annee', "Paramètres de l'année"],
		['/app/deliberation', 'Résultats & délibération'],
		['/app/resultats', 'Résultats'],
		['/app/suivi-presences', 'Suivi des présences'],
		['/app/validations', 'Validations'],
		['/app/nominations', 'Nominations'],
		['/app/cycle-annee', "Cycle de l'année"],
		['/app/mes-presences', 'Mes présences'],
		['/app/mes-notes', 'Mes notes'],
		['/app/historique', 'Mon historique'],
		['/app/documents', 'Mes documents'],
		['/app/utilisateurs', 'Utilisateurs'],
		['/app/audit', "Journal d'audit"],
		['/app/profil', 'Mon profil'],
		['/app/sync', 'Synchronisation'],
		['/app/evenements', 'Événements'],
		['/app/mouvements', 'Mouvements'],
		['/app/mes-mouvements', 'Mes mouvements'],
		['/app/parents', 'Parents'],
		['/app/enfants', 'Mes enfants'],
		['/app/enfant', 'Fiche enfant'],
		['/app/calendrier', 'Calendrier'],
		['/app/notifications', 'Notifications'],
		['/app/mes-evenements', 'Mes événements'],
		['/app/inscription', 'Nouvelle inscription'],
		['/app/reinscriptions', 'Réinscriptions'],
		['/app/paiements', 'Paiements'],
		['/app/derogations', 'Dérogations']
	];

	const title = $derived(
		titles.find(([p]) => page.url.pathname === p || page.url.pathname.startsWith(p + '/'))?.[1] ??
			'Catéchèse'
	);

	const today = new Intl.DateTimeFormat('fr-FR', {
		weekday: 'long',
		day: 'numeric',
		month: 'long'
	}).format(new Date());
</script>

<header
	class="z-30 flex items-center justify-between gap-3 border-b border-[var(--color-border)]/80 bg-[var(--surface-glass)] px-4 py-3 backdrop-blur-md sm:px-6 lg:px-8"
>
	<div class="flex min-w-0 items-center gap-3">
		<button
			type="button"
			class="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-primary)] shadow-sm transition hover:bg-[var(--color-primary-50)]"
			aria-label="Ouvrir / réduire le menu"
			onclick={() => onmenu?.()}><Menu size={20} /></button
		>
		<div class="min-w-0">
			<p class="truncate font-serif text-lg leading-tight font-semibold text-[var(--color-primary)]">
				{title}
			</p>
			<p class="truncate text-xs text-[var(--color-muted)] first-letter:uppercase">{today}</p>
		</div>
	</div>
	<div class="flex items-center gap-2">
		<ThemeToggle compact />
		<NotificationBell />
		{#if auth.user}
			<a
				href="/app/profil"
				class="hidden h-10 w-10 items-center justify-center rounded-full bg-[var(--primary-solid)] text-sm font-semibold text-white ring-2 ring-[var(--color-accent)]/60 sm:flex"
				title="Mon profil"
			>
				{initials(auth.user.prenoms, auth.user.nom)}
			</a>
		{/if}
	</div>
</header>
