<script lang="ts">
	import { Download, FileText } from '@lucide/svelte';
	import type { Decision } from '#lib/api/types';
	import { fr } from '#lib/i18n/fr';
	import { formatName, formatPercent } from '#lib/utils/format';
	import Button from '#lib/components/ui/Button.svelte';
	import DecisionBadge from './DecisionBadge.svelte';

	interface Props {
		nom: string;
		prenoms: string;
		yearLabel: string;
		levelLabel: string;
		moyenne?: number | null;
		tauxPresence?: number;
		decision?: Decision | null;
		ondownload?: () => void;
	}

	let {
		nom,
		prenoms,
		yearLabel,
		levelLabel,
		moyenne = null,
		tauxPresence = 0,
		decision = null,
		ondownload
	}: Props = $props();
</script>

<article class="card-surface p-4 sm:p-5">
	<div class="flex items-start gap-3">
		<div
			class="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--color-primary-50)] text-[var(--color-primary)]"
			aria-hidden="true"
		>
			<FileText size={20} />
		</div>
		<div class="min-w-0 flex-1 space-y-1">
			<p class="font-serif text-lg text-[var(--color-primary)]">
				{formatName(prenoms, nom)}
			</p>
			<p class="text-sm text-[var(--color-muted)]">{yearLabel} · {levelLabel}</p>
			<div class="flex flex-wrap items-center gap-2 pt-1">
				<span class="text-sm tabular-nums">
					Moy. {moyenne == null ? '—' : String(moyenne).replace('.', ',')}
				</span>
				<span class="text-[var(--color-muted)]">·</span>
				<span class="text-sm tabular-nums">{formatPercent(tauxPresence)}</span>
				<DecisionBadge {decision} />
			</div>
		</div>
		{#if ondownload}
			<Button variant="secondary" ariaLabel="Télécharger le bulletin" data-testid="btn-bulletin" onclick={ondownload}>
				<Download size={16} />
				<span class="hidden sm:inline">Télécharger</span>
			</Button>
		{/if}
	</div>
</article>
