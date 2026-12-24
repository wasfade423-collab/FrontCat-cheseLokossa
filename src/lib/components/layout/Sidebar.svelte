<script lang="ts">
	import type { Component } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import type { Role } from '#lib/api/types';
	import { fr } from '#lib/i18n/fr';
	import { can } from '#lib/utils/permissions';
	import { auth } from '#lib/stores/auth.svelte';
	import { initials } from '#lib/utils/format';
	import {
		LayoutDashboard,
		Users,
		CalendarCheck,
		NotebookPen,
		BookOpenCheck,
		MapPin,
		ChartColumn,
		SlidersHorizontal,
		Scale,
		ClipboardCheck,
		BadgeCheck,
		UserCog,
		RefreshCw,
		GraduationCap,
		ListChecks,
		Award,
		History,
		FileText,
		ShieldCheck,
		UserRound,
		LogOut,
		Church,
		X,
		CalendarDays,
		Music,
		HeartHandshake,
		Bell,
		Wallet,
		UserPlus,
		RefreshCcw,
		HandHeart
	} from '@lucide/svelte';
	import ThemeToggle from '#lib/components/ui/ThemeToggle.svelte';
	import { portal, portalWhen } from '#lib/actions/portal';

	let {
		role,
		open = $bindable(false),
		collapsed = false
	}: { role: Role; open?: boolean; collapsed?: boolean } = $props();

	type Item = { href: string; label: string; icon: Component };
	const sections: { title: string; items: Item[] }[] = [
		{
			title: 'Principal',
			items: [
				{ href: '/app/dashboard', label: fr.nav.dashboard, icon: LayoutDashboard },
				{ href: '/app/ma-classe', label: fr.nav.maClasse, icon: Users },
				{ href: '/app/seances', label: fr.nav.seances, icon: CalendarCheck },
				{ href: '/app/presences', label: fr.nav.presences, icon: ListChecks },
				{ href: '/app/notes', label: fr.nav.notes, icon: NotebookPen },
				{ href: '/app/evaluations', label: fr.nav.evaluations, icon: BookOpenCheck },
				{ href: '/app/station', label: fr.nav.station, icon: MapPin },
				{ href: '/app/mes-presences', label: fr.nav.mesPresences, icon: ListChecks },
				{ href: '/app/mes-notes', label: fr.nav.mesNotes, icon: Award },
				{ href: '/app/historique', label: fr.nav.historique, icon: History },
				{ href: '/app/documents', label: fr.nav.documents, icon: FileText },
				{ href: '/app/evenements', label: fr.nav.evenements, icon: CalendarDays },
				{ href: '/app/mes-evenements', label: fr.nav.mesEvenements, icon: CalendarDays },
				{ href: '/app/mouvements', label: fr.nav.mouvements, icon: Music },
				{ href: '/app/mes-mouvements', label: fr.nav.mesMouvements, icon: Music },
				{ href: '/app/parents', label: fr.nav.parents, icon: HeartHandshake },
				{ href: '/app/enfants', label: fr.nav.enfants, icon: Users },
				{ href: '/app/calendrier', label: fr.nav.calendrier, icon: CalendarDays },
				{ href: '/app/notifications', label: fr.nav.notifications, icon: Bell },
				{ href: '/app/inscription', label: fr.nav.inscription, icon: UserPlus },
				{ href: '/app/reinscriptions', label: fr.nav.reinscriptions, icon: RefreshCcw },
				{ href: '/app/paiements', label: fr.nav.paiements, icon: Wallet },
				{ href: '/app/derogations', label: fr.nav.derogations, icon: HandHeart }
			]
		},
		{
			title: 'Pilotage',
			items: [
				{ href: '/app/catechumenes', label: fr.nav.catechumenes, icon: GraduationCap },
				{ href: '/app/suivi-presences', label: fr.nav.suivi, icon: ListChecks },
				{ href: '/app/resultats', label: fr.nav.resultats, icon: ChartColumn },
				{ href: '/app/deliberation', label: fr.nav.deliberation, icon: Scale },
				{ href: '/app/validations', label: fr.nav.validations, icon: ClipboardCheck },
				{ href: '/app/nominations', label: fr.nav.nominations, icon: BadgeCheck },
				{ href: '/app/parametres-annee', label: fr.nav.parametres, icon: SlidersHorizontal },
				{ href: '/app/cycle-annee', label: fr.nav.cycle, icon: RefreshCw }
			]
		},
		{
			title: 'Administration',
			items: [
				{ href: '/app/utilisateurs', label: fr.nav.utilisateurs, icon: UserCog },
				{ href: '/app/audit', label: fr.nav.audit, icon: ShieldCheck }
			]
		},
		{
			title: 'Compte',
			items: [{ href: '/app/profil', label: fr.nav.profil, icon: UserRound }]
		}
	];

	const visible = $derived(
		sections
			.map((s) => ({ ...s, items: s.items.filter((i) => can(role, i.href, auth.user)) }))
			.filter((s) => s.items.length > 0)
	);

	const roleLabel: Record<Role, string> = {
		catechumene: 'Catéchumène',
		catechiste: 'Catéchiste',
		responsable_local: 'Responsable local',
		cure: 'Curé de la paroisse',
		directeur: 'Directeur de la catéchèse',
		admin: 'Administrateur',
		parent: 'Parent / tuteur',
		responsable_mouvement: 'Responsable de mouvement',
		secretaire: 'Secrétaire paroissial'
	};

	const mini = $derived(collapsed && !open);
	let mobile = $state(false);

	$effect(() => {
		if (typeof window === 'undefined') return;
		const mq = window.matchMedia('(max-width: 1023px)');
		const sync = () => {
			mobile = mq.matches;
		};
		sync();
		mq.addEventListener('change', sync);
		return () => mq.removeEventListener('change', sync);
	});

	function isActive(href: string) {
		const p = page.url.pathname;
		return p === href || p.startsWith(href + '/');
	}

	async function logout() {
		open = false;
		await auth.logout();
		goto('/login');
	}
</script>

{#if open}
	<button
		use:portal
		class="fixed inset-0 z-[70] bg-[#0b1628]/50 backdrop-blur-[2px] lg:hidden"
		aria-label="Fermer le menu"
		onclick={() => (open = false)}
	></button>
{/if}

<aside
	use:portalWhen={open && mobile}
	class="fixed inset-y-0 left-0 z-[71] flex h-dvh max-h-dvh flex-col overflow-hidden bg-gradient-to-b from-[var(--sidebar-from)] via-[var(--sidebar-via)] to-[var(--sidebar-to)] text-white shadow-2xl transition-all duration-300 lg:sticky lg:top-0 lg:z-50 lg:h-dvh lg:shadow-none
	{open ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}
	{mini ? 'w-72 lg:w-20' : 'w-72'}"
	aria-label="Navigation principale"
	data-testid="sidebar-nav"
>
	<div class="flex items-center gap-3 px-5 pt-6 pb-5 {mini ? 'lg:justify-center lg:px-0' : ''}">
		<div
			class="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[var(--color-accent)] text-[var(--color-primary-800)] shadow-lg shadow-black/20"
		>
			<Church size={22} />
		</div>
		<div class="min-w-0 flex-1 {mini ? 'lg:hidden' : ''}">
			<p class="font-serif text-lg leading-tight font-semibold">Catéchèse</p>
			<p class="truncate text-xs text-white/60">Paroisse Saint-Joseph</p>
		</div>
		<button
			class="flex h-9 w-9 items-center justify-center rounded-lg text-white/70 hover:bg-white/10 lg:hidden"
			aria-label="Fermer le menu"
			onclick={() => (open = false)}><X size={18} /></button
		>
	</div>

	<div class="mx-5 h-px bg-gradient-to-r from-transparent via-white/15 to-transparent"></div>

	<nav class="min-h-0 flex-1 overflow-y-auto px-3 py-4">
		{#each visible as section}
			<p
				class="px-3 pt-3 pb-1.5 text-[10px] font-semibold tracking-[0.14em] text-[var(--color-accent)]/80 uppercase {mini
					? 'lg:hidden'
					: ''}"
			>
				{section.title}
			</p>
			<ul class="space-y-0.5">
				{#each section.items as item}
					{@const Icon = item.icon}
					{@const active = isActive(item.href)}
					<li>
						<a
							href={item.href}
							title={mini ? item.label : undefined}
							onclick={() => (open = false)}
							class="group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition
							{mini ? 'lg:justify-center lg:px-0' : ''}
							{active
								? 'bg-white/12 text-white shadow-inner shadow-black/10'
								: 'text-white/70 hover:bg-white/6 hover:text-white'}"
						>
							{#if active}
								<span
									class="absolute top-1/2 left-0 h-6 w-1 -translate-y-1/2 rounded-r-full bg-[var(--color-accent)]"
								></span>
							{/if}
							<Icon
								size={19}
								class="shrink-0 {active ? 'text-[var(--color-accent)]' : 'text-white/60 group-hover:text-white'}"
							/>
							<span class="truncate {mini ? 'lg:hidden' : ''}">{item.label}</span>
						</a>
					</li>
				{/each}
			</ul>
		{/each}
	</nav>

	<div class="px-3 pb-2 {mini ? 'lg:flex lg:justify-center' : ''}">
		<ThemeToggle compact={mini} class="w-full justify-center border-white/10 bg-white/10 text-white" />
	</div>

	{#if auth.user}
		<div class="border-t border-white/10 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
			<div class="flex items-center gap-3 rounded-xl bg-white/5 p-2.5 {mini ? 'lg:justify-center lg:bg-transparent lg:p-1' : ''}">
				<div
					class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--color-accent)]/90 text-sm font-semibold text-[var(--color-primary-800)]"
				>
					{initials(auth.user.prenoms, auth.user.nom)}
				</div>
				<div class="min-w-0 flex-1 {mini ? 'lg:hidden' : ''}">
					<p class="truncate text-sm font-semibold">{auth.user.prenoms} {auth.user.nom}</p>
					<p class="truncate text-xs text-white/55">{roleLabel[auth.user.role]}</p>
				</div>
				<button
					class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-white/60 transition hover:bg-white/10 hover:text-white {mini
						? 'lg:hidden'
						: ''}"
					title={fr.nav.logout}
					aria-label={fr.nav.logout}
					onclick={logout}><LogOut size={17} /></button
				>
			</div>
		</div>
	{/if}
</aside>
