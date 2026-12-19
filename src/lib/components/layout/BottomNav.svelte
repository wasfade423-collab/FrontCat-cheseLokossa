<script lang="ts">
	import { page } from '$app/state';
	import type { Role } from '#lib/api/types';
	import { Home, Users, ClipboardList, CalendarDays, UserRound } from '@lucide/svelte';
	import { can } from '#lib/utils/permissions';
	let { role }: { role: Role } = $props();
	const all = [
		{ href: '/app/dashboard', label: 'Accueil', icon: Home },
		{ href: '/app/ma-classe', label: 'Classe', icon: Users },
		{ href: '/app/seances', label: 'Séances', icon: ClipboardList },
		{ href: '/app/evaluations', label: 'Évals', icon: CalendarDays },
		{ href: '/app/catechumenes', label: 'Inscrits', icon: Users },
		{ href: '/app/deliberation', label: 'Délib.', icon: ClipboardList },
		{ href: '/app/station', label: 'Station', icon: Users },
		{ href: '/app/mes-presences', label: 'Présences', icon: ClipboardList },
		{ href: '/app/profil', label: 'Profil', icon: UserRound }
	];
	const items = $derived(all.filter((i) => can(role, i.href)).slice(0, 5));
</script>
<nav class="fixed bottom-0 inset-x-0 z-30 border-t border-[var(--color-border)] bg-[var(--surface-glass)] px-2 py-1 shadow-[0_-8px_24px_-12px_rgba(17,34,58,0.25)] backdrop-blur-md lg:hidden" style="padding-bottom: max(0.25rem, env(safe-area-inset-bottom))">
	<ul class="grid gap-1" style="grid-template-columns: repeat({items.length}, minmax(0, 1fr))">
		{#each items as item}
			{@const Icon = item.icon}
			{@const active = page.url.pathname.startsWith(item.href)}
			<li>
				<a href={item.href} class="flex min-h-14 flex-col items-center justify-center gap-1 rounded-xl text-[10px] font-semibold {active ? 'text-[var(--color-primary)]' : 'text-[var(--color-muted)]'}">
					<span class="flex h-7 w-12 items-center justify-center rounded-full transition {active ? 'bg-[var(--color-accent-50)] text-[var(--color-accent-600)] shadow-[0_0_16px_var(--border-glow)]' : ''}">
						<Icon size={18} />
					</span>
					{item.label}
				</a>
			</li>
		{/each}
	</ul>
</nav>
