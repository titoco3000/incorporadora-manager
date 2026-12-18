<script lang="ts">
	import { formatMoney } from '$lib/format';

	interface Bar {
		name: string;
		href: string;
		income?: number;
		expense?: number;
	}

	// Horizontal bars with the value written, largest first. Each row links to its transactions.
	let { rows, max = 8 }: { rows: Bar[]; max?: number } = $props();

	let all = $state(false);
	const shown = $derived(all ? rows : rows.slice(0, max));
	const largest = $derived(Math.max(1, ...rows.flatMap((r) => [r.income ?? 0, r.expense ?? 0])));
	const width = (value: number) => `${(Math.max(0, value) / largest) * 100}%`;
</script>

{#if rows.length}
	<ul>
		{#each shown as row (row.href)}
			<li>
				<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -->
				<a href={row.href}>
					<span class="name">{row.name}</span>
					{#each [['income', 'Entradas'], ['expense', 'Despesas']] as const as [kind, label] (kind)}
						{#if row[kind] !== undefined}
							<span class="line">
								<span class="track">
									<span class="bar {kind}" style="width: {width(row[kind])}"></span>
								</span>
								<span class="value">
									{#if row.income !== undefined}<span class="sr">{label}:</span>{/if}
									{formatMoney(row[kind])}
								</span>
							</span>
						{/if}
					{/each}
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
	}
	.income {
		background: var(--income-color);
	}
	.expense {
		background: var(--expense-color);
	}
	.value {
		min-width: 8.5rem;
		text-align: right;
		font-variant-numeric: tabular-nums;
	}
	.sr {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
	}
</style>
