<script lang="ts">
	let {
		value = 0,
		caption = 'Présence',
		diameter = 120
	}: {
		value?: number;
		caption?: string;
		diameter?: number;
	} = $props();
	const r = 42;
	const c = 2 * Math.PI * r;
	const offset = $derived(c - (Math.min(100, Math.max(0, value)) / 100) * c);
</script>

<div
	class="relative inline-flex items-center justify-center"
	style="width:{diameter}px;height:{diameter}px"
>
	<svg viewBox="0 0 100 100" class="-rotate-90" width={diameter} height={diameter}>
		<circle cx="50" cy="50" {r} fill="none" stroke="var(--border)" stroke-width="10" />
		<circle
			cx="50"
			cy="50"
			{r}
			fill="none"
			stroke="var(--success)"
			stroke-width="10"
			stroke-linecap="round"
			stroke-dasharray={c}
			stroke-dashoffset={offset}
		/>
	</svg>
	<div class="absolute text-center">
		<div class="font-serif text-xl text-[var(--color-primary)]">{Math.round(value)}%</div>
		<div class="text-xs text-[var(--color-muted)]">{caption}</div>
	</div>
</div>
