<script lang="ts">
	import { page } from '$app/state';
	import Button from '#lib/components/ui/Button.svelte';
</script>
<div class="flex min-h-dvh flex-col items-center justify-center gap-4 px-4 text-center">
	<p class="font-serif text-6xl text-[var(--color-primary)]">{page.status || 404}</p>
	<p class="text-[var(--color-muted)]">
		{page.status === 404 || page.error?.message === 'Not Found' || page.error?.message === 'Erreur inattendue' || !page.error?.message
			? 'Cette page est introuvable.'
			: page.error.message}
	</p>
	<a href="/app/dashboard"><Button>Retour au tableau de bord</Button></a>
</div>
