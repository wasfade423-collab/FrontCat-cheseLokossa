<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { untrack } from 'svelte';
	import AppShell from '#lib/components/layout/AppShell.svelte';
	import Modal from '#lib/components/ui/Modal.svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import { auth } from '#lib/stores/auth.svelte';
	import { notifications } from '#lib/stores/notifications.svelte';
	import { ui } from '#lib/stores/ui.svelte';
	import { can } from '#lib/utils/permissions';
	import { homePathForRole } from '#lib/utils/dashboard';
	import type { LayoutProps } from './$types';
	let { children }: LayoutProps = $props();
	let evalModal = $state(false);
	let eventModal = $state(false);
	let lastDenied = '';
	$effect(() => {
		if (!auth.ready) return;
		if (!auth.user) { goto('/login'); return; }
		if (auth.user.must_change_password) { goto('/change-password'); return; }
		const path = page.url.pathname;
		const role = auth.user.role;
		if (path === '/app/catechumene/nouveau' || path.startsWith('/app/catechumene/nouveau')) {
			if (lastDenied !== path) {
				lastDenied = path;
				untrack(() => ui.toast('Action réservée au secrétariat', 'warning'));
			}
			goto(homePathForRole(role));
			return;
		}
		if (!can(role, path, auth.user)) {
			if (lastDenied !== path) {
				lastDenied = path;
				untrack(() => ui.toast('Accès non autorisé pour votre rôle', 'warning'));
			}
			goto(homePathForRole(role));
		} else {
			lastDenied = '';
		}
	});
	$effect(() => {
		if (auth.user) {
			void notifications.load().then(() => {
				if (notifications.unread.some((n) => n.type === 'evaluation') &&
					(auth.user?.role === 'catechiste' || auth.user?.role === 'responsable_local')) {
					evalModal = true;
				}
				if (notifications.unread.some((n) => n.type === 'evenement') &&
					(auth.user?.role === 'catechiste' || auth.user?.role === 'responsable_local')) {
					eventModal = true;
				}
			});
		}
	});
</script>
{#if auth.loading || !auth.user}
	<div class="flex min-h-dvh items-center justify-center text-[var(--color-muted)]">Chargement…</div>
{:else}
	<AppShell role={auth.user.role} title="Catéchèse">
		{@render children()}
	</AppShell>
	{#if evalModal}
	<Modal bind:open={evalModal} title="Nouvelle évaluation">
		<ul class="mb-4 space-y-2">
			{#each notifications.unread.filter((n) => n.type === 'evaluation') as n}
				<li class="rounded-xl bg-[var(--color-accent-50)] p-3 text-sm">{n.message}</li>
			{/each}
		</ul>
		<Button class="w-full" data-testid="btn-acknowledge" onclick={async () => { await notifications.markAllEvalRead(); evalModal = false; }}>J'ai pris connaissance</Button>
	</Modal>
	{:else if eventModal}
	<Modal bind:open={eventModal} title="Nouvel événement">
		<ul class="mb-4 space-y-2">
			{#each notifications.unread.filter((n) => n.type === 'evenement') as n}
				<li class="rounded-xl bg-[var(--color-accent-50)] p-3 text-sm">{n.message}</li>
			{/each}
		</ul>
		<Button class="w-full" onclick={async () => {
			for (const n of notifications.unread.filter((x) => x.type === 'evenement')) {
				await notifications.markRead(n.id);
			}
			eventModal = false;
		}}>J'ai pris connaissance</Button>
	</Modal>
	{/if}
{/if}
