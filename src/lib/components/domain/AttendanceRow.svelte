<script lang="ts">
	import type { PresenceStatus } from '#lib/api/types';
	import { fr } from '#lib/i18n/fr';
	import Avatar from '#lib/components/ui/Avatar.svelte';
	import Input from '#lib/components/ui/Input.svelte';

	interface Props {
		prenoms: string;
		nom: string;
		photoUrl?: string | null;
		value?: PresenceStatus;
		motif?: string;
		disabled?: boolean;
		onchange?: (v: PresenceStatus) => void;
	}

	let {
		prenoms,
		nom,
		photoUrl = null,
		value = $bindable<PresenceStatus>('present'),
		motif = $bindable(''),
		disabled = false,
		onchange
	}: Props = $props();

	const opts: { v: PresenceStatus; l: string; c: string }[] = [
		{ v: 'present', l: fr.presence.present, c: 'bg-[var(--color-success)] text-white' },
		{ v: 'absent', l: fr.presence.absent, c: 'bg-[var(--color-danger)] text-white' },
		{
			v: 'absent_justifie',
			l: fr.presence.absent_justifie,
			c: 'bg-[var(--color-warning)] text-white'
		}
	];

	function set(v: PresenceStatus) {
		value = v;
		onchange?.(v);
	}
</script>

<div class="space-y-2">
	<div
		class="flex flex-col gap-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-3 sm:flex-row sm:items-center sm:justify-between"
	>
		<div class="flex min-w-0 items-center gap-3">
			<Avatar src={photoUrl} {prenoms} {nom} />
			<p class="truncate font-medium">{prenoms} {nom}</p>
		</div>
		<div class="grid grid-cols-3 gap-2 sm:min-w-[18rem]" role="group" aria-label="Présence">
			{#each opts as o (o.v)}
				<button
					type="button"
					{disabled}
					class="min-h-11 rounded-xl px-2 text-xs font-semibold transition sm:text-sm disabled:opacity-50
						{value === o.v
						? o.c
						: 'bg-[var(--color-primary-50)] text-[var(--color-primary)]'}"
					aria-pressed={value === o.v}
					onclick={() => set(o.v)}
				>
					{o.l}
				</button>
			{/each}
		</div>
	</div>
	{#if value === 'absent_justifie'}
		<Input label={fr.presence.motif} bind:value={motif} required {disabled} />
	{/if}
</div>
