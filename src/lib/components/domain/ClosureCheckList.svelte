<script lang="ts">
	import { AlertTriangle, CheckCircle2, ExternalLink } from '@lucide/svelte';
	import type { ClosureIssue } from '#lib/api/types';
	import { fr } from '#lib/i18n/fr';
	import Button from '#lib/components/ui/Button.svelte';
	import EmptyState from '#lib/components/ui/EmptyState.svelte';

	interface Props {
		issues: ClosureIssue[];
		closing?: boolean;
		oncloseYear?: () => void;
	}

	let { issues, closing = false, oncloseYear }: Props = $props();

	const canClose = $derived(issues.length === 0);
</script>

<div class="space-y-4">
	{#if canClose}
		<EmptyState
			icon={CheckCircle2}
			title={fr.empty.issues}
			description="Toutes les vérifications sont passées."
		/>
	{:else}
		<ul class="space-y-2" aria-label="Anomalies de clôture">
			{#each issues as issue, i (issue.code + '-' + i)}
				<li>
					<a
						href={issue.link}
						class="flex items-start gap-3 rounded-2xl border border-[var(--color-warning)]/30 bg-[var(--color-accent-50)] p-3 transition-colors hover:opacity-90"
					>
						<AlertTriangle
							class="mt-0.5 size-5 shrink-0 text-[var(--color-warning)]"
							aria-hidden="true"
						/>
						<span class="min-w-0 flex-1 text-sm text-[var(--color-text)]">{issue.message}</span>
						<ExternalLink class="size-4 shrink-0 text-[var(--color-muted)]" aria-hidden="true" />
					</a>
				</li>
			{/each}
		</ul>
	{/if}

	{#if oncloseYear}
		<div class="flex justify-end">
			<Button
				variant="primary"
				disabled={!canClose}
				loading={closing}
				onclick={() => oncloseYear?.()}
			>
				Clôturer l’année
			</Button>
		</div>
	{/if}
</div>
