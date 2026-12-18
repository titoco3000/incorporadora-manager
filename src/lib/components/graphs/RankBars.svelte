<script lang="ts">
	import { formatMoney } from '$lib/format';

	interface Bar {
		name: string;
		href: string;
		total: number;
	}

	// Horizontal bars with the value written, largest first. Each row links to its transactions.
	let { rows, max = 8 }: { rows: Bar[]; max?: number } = $props();

	let all = $state(false);
	const shown = $derived(all ? rows : rows.slice(0, max));
	const largest = $derived(Math.max(1, ...rows.map((r) => r.total)));
	const width = (value: number) => `${(Math.max(0, value) / largest) * 100}%`;
</script>

{#if rows.length}
	<ul>
		{#each shown as row (row.href)}
			<li>
				<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -->
				<a href={row.href}>
					<span class="name">{row.name}</span>
					<span class="line">
						<span class="track">
							<span class="bar" style="width: {width(row.total)}"></span>
						</span>
						<span class="value">{formatMoney(row.total)}</span>
					</span>
				</a>
			</li>
		{/each}
	</ul>
	{#if rows.length > max}
		<button class="btn" onclick={() => (all = !all)}>
			{all ? 'Mostrar menos' : `Mostrar todos (${rows.length})`}
		</button>
	{/if}
{:else}
	<p>Nada neste período.</p>
{/if}

<style>
	ul {
		padding: 0;
		margin-bottom: 0.5rem;
		list-style: none;
	}
	a {
		display: block;
		padding: 0.45rem 0.5rem;
		border-radius: 0.375rem;
		text-decoration: none;
	}
	a:hover {
		background: var(--bg-color-4);
	}
	.name {
		color: var(--text-color-2);
		overflow-wrap: anywhere;
	}
	.line {
		display: flex;
		align-items: center;
		gap: 0.75rem;
	}
	.track {
		flex: 1;
	}
	.bar {
		display: block;
		height: 12px;
		min-width: 2px;
		border-radius: 0 4px 4px 0;
		background: var(--expense-color);
		transform-origin: left;
		animation: grow 0.6s ease-out;
		transition: width 0.4s;
	}
	@keyframes grow {
		from {
			transform: scaleX(0);
		}
	}
	.value {
		min-width: 8.5rem;
		text-align: right;
		font-variant-numeric: tabular-nums;
	}
</style>
