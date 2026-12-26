<script lang="ts">
	import type { Row } from '$lib/tables';
	import { FileText } from 'lucide-svelte';

	// Opens the PDF of a contract in a new tab. Shows nothing if there is none.
	let { row }: { row: Row } = $props();
</script>

{#if row.documentKey}
	<!-- eslint-disable svelte/no-navigation-without-resolve -->
	<a
		href="/api/documents/contract/{row.id}"
		target="_blank"
		rel="noopener"
		title="Abrir {row.documentName}"
		aria-label="Abrir {row.documentName} em uma nova guia"
		onclick={(e) => e.stopPropagation()}
	>
		<FileText size={22} />
	</a>
{/if}

<style>
	a {
		display: inline-flex;
		flex-shrink: 0;
		align-items: center;
		justify-content: center;
		width: 44px;
		height: 44px;
		border-radius: 0.375rem;
		color: var(--info-color);
	}
	a:hover {
		background: var(--bg-color-4);
	}
</style>
