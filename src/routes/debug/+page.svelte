<script lang="ts">
	import { goto } from '$app/navigation';
	import { api, USE_MOCK, type EmailOutboxItem } from '#lib/api';
	import { syncStore } from '#lib/stores/sync.svelte';
	import { listQueue, type QueueItem } from '#lib/offline/queue';
	import { formatDate } from '#lib/utils/format';

	const allowed = import.meta.env.DEV;
	let queue = $state<QueueItem[]>([]);
	let emails = $state<EmailOutboxItem[]>([]);

	$effect(() => {
		if (!allowed) {
			void goto('/login', { replaceState: true });
			return;
		}
		void listQueue().then((q) => (queue = q));
		if (USE_MOCK) {
			void api.getEmailOutbox().then((e) => (emails = e)).catch(() => (emails = []));
		}
	});
</script>

{#if allowed}
	<div class="page space-y-3">
		<h1 class="font-serif text-2xl">Debug</h1>
		<p>Mode : {USE_MOCK ? 'mock' : 'réel'}</p>
		<p>API : {import.meta.env.VITE_API_URL}</p>
		<p>Réseau : {syncStore.online ? 'en ligne' : 'hors ligne'}</p>
		<p>File : {queue.length}</p>
		<p>Version : 0.0.1</p>
		<pre class="overflow-auto rounded-xl bg-[var(--neutral-soft)] p-3 text-xs">{JSON.stringify(queue, null, 2)}</pre>
		<h2 class="pt-4 font-serif text-xl">Boîte d'envoi (e-mails simulés)</h2>
		{#if emails.length === 0}
			<p class="text-sm text-[var(--color-muted)]">Aucun e-mail simulé. Connectez-vous en mode démo pour alimenter la boîte.</p>
		{:else}
			<ul class="space-y-2">
				{#each emails as mail (mail.id)}
					<li class="rounded-xl border border-[var(--color-border)] p-3 text-sm">
						<p class="font-semibold">{mail.subject}</p>
						<p class="text-[var(--color-muted)]">À : {mail.to} · {formatDate(mail.created_at)}</p>
						<p>{mail.body}</p>
					</li>
				{/each}
			</ul>
		{/if}
	</div>
{/if}
