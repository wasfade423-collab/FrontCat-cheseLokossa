<script lang="ts">
	let { class: className = 'h-4 w-full' }: { class?: string } = $props();
</script>
<div class="skeleton-shimmer rounded-lg {className}" aria-hidden="true"></div>
