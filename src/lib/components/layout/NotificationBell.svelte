<script lang="ts">
	import { Bell } from '@lucide/svelte';
	import { fr } from '#lib/i18n/fr';
	import { formatDate } from '#lib/utils/format';
	import { notifications } from '#lib/stores/notifications.svelte';

	let open = $state(false);

	$effect(() => {
		if (open) void notifications.load();
	});
</script>

<svelte:window
	onclick={(e) => {
		const target = e.target as HTMLElement | null;
		if (!open || !target) return;
		if (target.closest('#notif-root')) return;
		open = false;
	}}
/>

<div id="notif-root" class="relative">
	<button
		type="button"
		class="btn-base relative min-h-11 min-w-11 rounded-xl bg-[var(--color-primary-50)] text-[var(--color-primary)]"
		aria-label={fr.notifications.title}
		aria-expanded={open}
		onclick={() => (open = !open)}
	>
		<Bell size={18} />
		{#if notifications.unread.length}
			<span
				class="absolute top-1 right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--color-danger)] px-1 text-[10px] font-bold text-white"
			>
				{notifications.unread.length > 9 ? '9+' : notifications.unread.length}
			</span>
		{/if}
	</button>

	{#if open}
		<div
			class="absolute right-0 z-40 mt-2 w-[min(100vw-2rem,22rem)] overflow-hidden rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] shadow-xl"
			role="menu"
		>
			<div
				class="flex items-center justify-between border-b border-[var(--color-border)] px-4 py-3"
			>
				<p class="font-semibold">{fr.notifications.title}</p>
				{#if notifications.unread.length}
					<button
						type="button"
						class="text-xs font-semibold text-[var(--color-primary)] hover:underline"
						onclick={() => notifications.markAllEvalRead()}
					>
						{fr.notifications.markRead}
					</button>
				{/if}
			</div>
			<ul class="max-h-80 overflow-auto">
				{#each notifications.items as n (n.id)}
					<li
						class="border-b border-[var(--color-border)] px-4 py-3 last:border-0 {!n.lu
							? 'bg-[var(--color-accent-50)]'
							: ''}"
					>
						<p class="text-sm font-semibold">{n.titre}</p>
						<p class="text-xs text-[var(--color-muted)]">{n.message}</p>
						<div class="mt-2 flex items-center justify-between">
							<span class="text-[10px] text-[var(--color-muted)]">{formatDate(n.date)}</span>
							{#if !n.lu}
								<button
									type="button"
									class="text-xs font-semibold text-[var(--color-primary)]"
									onclick={() => notifications.markRead(n.id)}
								>
									{fr.notifications.markRead}
								</button>
							{/if}
						</div>
					</li>
				{:else}
					<li class="px-4 py-6 text-center text-sm text-[var(--color-muted)]">
						{fr.empty.notifications}
					</li>
				{/each}
			</ul>
		</div>
	{/if}
</div>
