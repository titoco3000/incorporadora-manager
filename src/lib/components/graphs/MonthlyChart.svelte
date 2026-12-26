<script lang="ts">
	import { formatMoney } from '$lib/format';

	// Income, expenses and investments per month, side by side. Each month links to its transactions.
	let {
		months,
		href
	}: {
		months: { month: string; income: number; expense: number; investment: number }[];
		href: (month: string) => string;
	} = $props();

	let hovered = $state<number | null>(null);

	const max = $derived(Math.max(1, ...months.flatMap((m) => [m.income, m.expense, m.investment])));
	// A round step that gives 3 to 6 lines
	const step = $derived.by(() => {
		const power = 10 ** Math.floor(Math.log10(max / 3));
		return [1, 2, 5, 10].map((n) => n * power).find((s) => max / s <= 5)!;
	});
	const top = $derived(Math.ceil(max / step) * step);
	const ticks = $derived(
		Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step).reverse()
	);

	const compact = new Intl.NumberFormat('pt-BR', { notation: 'compact' }).format;
	const date = (month: string) => new Date(`${month}-15T12:00:00`);
	const short = (month: string) =>
		date(month).toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '');
	const long = (month: string) =>
		date(month).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
	const height = (value: number) => `${(Math.max(0, value) / top) * 100}%`;
</script>

<div class="legend">
	<span><i class="income"></i> Entradas</span>
	<span><i class="expense"></i> Despesas</span>
	<span><i class="investment"></i> Investimentos</span>
</div>
<div class="chart">
	<div class="axis" aria-hidden="true">
		{#each ticks as tick (tick)}
			<div style="bottom: {(tick / top) * 100}%"><span>{compact(tick)}</span></div>
		{/each}
	</div>
	<div class="months">
		{#each months as { month, income, expense, investment }, i (month)}
			<!-- eslint-disable svelte/no-navigation-without-resolve -->
			<a
				href={href(month)}
				aria-label="{long(month)}: entradas {formatMoney(income)}, despesas {formatMoney(
					expense
				)}, investimentos {formatMoney(investment)}"
				onpointerenter={() => (hovered = i)}
				onpointerleave={() => (hovered = null)}
				onfocus={() => (hovered = i)}
				onblur={() => (hovered = null)}
			>
				<div class="bars">
					<div class="bar income" style="height: {height(income)}"></div>
					<div class="bar expense" style="height: {height(expense)}"></div>
					<div class="bar investment" style="height: {height(investment)}"></div>
				</div>
				<span class="name">{short(month)}</span>
				{#if hovered === i}
					<div class="tooltip" class:left={i >= months.length / 2}>
						<strong>{long(month)}</strong>
						<span><i class="income"></i> Entradas: {formatMoney(income)}</span>
						<span><i class="expense"></i> Despesas: {formatMoney(expense)}</span>
						<span><i class="investment"></i> Investimentos: {formatMoney(investment)}</span>
						<span>Resultado: {formatMoney(income - expense - investment)}</span>
					</div>
				{/if}
			</a>
		{/each}
	</div>
</div>

<style>
	.legend {
		display: flex;
		flex-wrap: wrap;
		gap: 0.25rem 1.25rem;
		margin-bottom: 1rem;
	}
	.legend span,
	.tooltip span {
		display: flex;
		align-items: center;
		gap: 0.4rem;
	}
	i {
		width: 0.8rem;
		height: 0.8rem;
		border-radius: 3px;
	}
	.income {
		background: var(--income-color);
	}
	.expense {
		background: var(--expense-color);
	}
	.investment {
		background: var(--investment-color);
	}
	.chart {
		position: relative;
		height: 260px;
		padding-left: 3.75rem;
	}
	.axis {
		position: absolute;
		inset: 0 0 1.75rem 0;
	}
	.axis div {
		position: absolute;
		left: 3.75rem;
		right: 0;
		border-top: 1px solid var(--border-color-1);
	}
	.axis span {
		position: absolute;
		right: 100%;
		padding-right: 0.5rem;
		transform: translateY(-50%);
		font-size: 0.85rem;
		white-space: nowrap;
	}
	.months {
		display: flex;
		height: 100%;
	}
	a {
		position: relative;
		display: flex;
		flex: 1;
		flex-direction: column;
		min-width: 0;
		border-radius: 4px;
		text-decoration: none;
	}
	a:hover {
		background: color-mix(in srgb, var(--text-color-1) 10%, transparent);
	}
	.bars {
		display: flex;
		flex: 1;
		align-items: flex-end;
		justify-content: center;
		gap: 2px;
	}
	.bar {
		width: 27%;
		max-width: 22px;
		border-radius: 4px 4px 0 0;
		transform-origin: bottom;
		animation: grow 0.6s ease-out;
		transition: height 0.4s;
	}
	@keyframes grow {
		from {
			transform: scaleY(0);
		}
	}
	.name {
		height: 1.75rem;
		line-height: 1.75rem;
		font-size: 0.85rem;
		text-align: center;
	}
	.tooltip {
		position: absolute;
		top: 0;
		left: 100%;
		z-index: 5;
		display: flex;
		flex-direction: column;
		gap: 0.2rem;
		width: max-content;
		padding: 0.6rem 0.8rem;
		border: 1px solid var(--border-color-2);
		border-radius: 0.375rem;
		background: var(--bg-color-2);
		box-shadow: 0 6px 24px rgba(0, 0, 0, 0.25);
		pointer-events: none;
		animation: fade-in 0.15s;
	}
	.tooltip.left {
		right: 100%;
		left: auto;
	}
	@media (max-width: 700px) {
		.bars {
			gap: 1px;
		}
		.months a:nth-child(odd) .name {
			visibility: hidden;
		}
	}
</style>
