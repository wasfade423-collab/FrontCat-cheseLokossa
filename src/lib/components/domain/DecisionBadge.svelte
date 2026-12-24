<script lang="ts">
	import Badge from '#lib/components/ui/Badge.svelte';
	import { fr } from '#lib/i18n/fr';
	import { Sparkles } from '@lucide/svelte';
	let {
		decision,
		modifiedByCure = false,
		testid = 'decision-badge'
	}: { decision?: 'admis' | 'refuse' | null; modifiedByCure?: boolean; testid?: string } = $props();
</script>
<span data-testid={testid}>
{#if !decision}
	<Badge tone="neutral">{fr.decisions.attente}</Badge>
{:else if modifiedByCure}
	<Badge tone="accent"><Sparkles size={12} /> {fr.decisions.modifie_cure} — {decision === 'admis' ? fr.decisions.admis : fr.decisions.refuse}</Badge>
{:else}
	<Badge tone={decision === 'admis' ? 'success' : 'danger'}>{decision === 'admis' ? fr.decisions.admis : fr.decisions.refuse}</Badge>
{/if}
</span>
