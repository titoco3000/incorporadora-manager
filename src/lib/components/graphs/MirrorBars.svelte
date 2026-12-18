<script lang="ts">
	import { formatMoney } from '$lib/format';

	// Expenses to the left and income to the right of one axis, on the same scale.
	let { rows }: { rows: { name: string; href: string; income: number; expense: number }[] } =
		$props();

	const largest = $derived(Math.max(1, ...rows.flatMap((r) => [r.income, r.expense])));
	const scale = (value: number) => Math.max(0, value) / largest;
</script>

<!-- eslint-disable svelte/no-navigation-without-resolve -->
{#if rows.length}
	<div class="sides" aria-hidden="true">
		<span><i class="expense"></i> Despesas</span>
		<span>Entradas <i class="income"></i></span>
	</div>
	<ul>
		{#each rows as row (row.name)}
			<li>
				<a href={row.href}>
					<span class="value" aria-label="Despesas: {formatMoney(row.expense)}">
						{formatMoney(row.expense)}
					</span>
					<strong>{row.name}</strong>
					<span class="value right" aria-label="Entradas: {formatMoney(row.income)}">
						{formatMoney(row.income)}
					</span>
					<span class="bars" aria-hidden="true">
						<span class="side left">
							<span class="bar expense" style="width: {scale(row.expense) * 100}%"></span>
						</span>
						<span class="side">
							<span class="bar income" style="width: {scale(row.income) * 100}%"></span>
						</span>
					</span>
				</a>
			</li>
		{/each}
	</ul>
{:else}
	<p>Nada neste período.</p>
{/if}

<style>
	.sides {
		display: flex;
		justify-content: space-between;
		padding: 0 0.5rem 0.3rem;
	}
	.sides span {
		display: flex;
		align-items: center;
		gap: 0.4rem;
	}
	i {
		width: 0.8rem;
		height: 0.8rem;
		border-radius: 3px;
	}
	ul {
		padding: 0;
		list-style: none;
	}
	a {
		display: grid;
		grid-template-columns: 1fr minmax(0, auto) 1fr;
		align-items: end;
		gap: 0.2rem 0.6rem;
		padding: 0.3rem 0.5rem;
		border-radius: 0.375rem;
		text-decoration: none;
	}
	a:hover {
		background: var(--bg-color-4);
	}
	strong {
		text-align: center;
		color: var(--text-color-2);
		overflow-wrap: anywhere;
	}
	.bars {
		grid-column: 1 / -1;
		display: flex;
		height: 18px;
		border-radius: 4px;
		background: color-mix(in srgb, var(--text-color-1) 7%, transparent);
	}
	.side {
		display: flex;
		flex: 1;
	}
	.left {
		justify-content: flex-end;
		border-right: 2px solid var(--text-color-1);
	}
	.bar {
		min-width: 2px;
		border-radius: 0 4px 4px 0;
		transform-origin: left;
		animation: grow 0.6s ease-out;
		transition:
			width 0.4s,
			filter 0.2s;
	}
	.left .bar {
		border-radius: 4px 0 0 4px;
		transform-origin: right;
	}
	a:hover .bar {
		filter: brightness(1.12);
	}
	@keyframes grow {
		from {
			transform: scaleX(0);
		}
	}
	.income {
		background: var(--income-color);
	}
	.expense {
		background: var(--expense-color);
	}
	.value {
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
	}
	.right {
		text-align: right;
	}
	/* No room for the name between the values */
	@media (max-width: 700px) {
		a {
			grid-template-columns: 1fr 1fr;
		}
		strong {
			grid-column: 1 / -1;
			order: -1;
		}
	}
</style>
