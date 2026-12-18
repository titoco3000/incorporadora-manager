<script lang="ts">
	import { goto } from '$app/navigation';
	import { navigating } from '$app/state';
	import DateInput from '$lib/components/DateInput.svelte';
	import MonthlyChart from '$lib/components/graphs/MonthlyChart.svelte';
	import RankBars from '$lib/components/graphs/RankBars.svelte';
	import { formatDate, periods } from '$lib/dates';
	import { formatMoney } from '$lib/format';
	import { writeFilters, type Filters } from '$lib/tables';
	import { CalendarClock, Plus, TrendingUp } from 'lucide-svelte';

	let { data } = $props();
	const d = $derived(data.dashboard);

	const shortcuts = periods();
	let choosing = $state(false);
	const period = $derived(
		choosing
			? 'custom'
			: (shortcuts.find((p) => p.from === d?.start && p.to === d?.end)?.label ?? 'custom')
	);

	function setPeriod(start: string | null, end: string | null) {
		if (!start || !end || start > end) return;
		// eslint-disable-next-line svelte/no-navigation-without-resolve
		goto(`/?start=${start}&end=${end}`, { keepFocus: true, replaceState: true, noScroll: true });
	}

	function choosePeriod(label: string) {
		const found = shortcuts.find((p) => p.label === label);
		choosing = !found;
		if (found) setPeriod(found.from, found.to);
	}

	const transactions = (filters: Filters) => `/table/transaction?${writeFilters(filters)}`;
	const expenses = { kind: { values: ['Despesa'] } };

	const monthHref = (month: string) => {
		const [y, m] = month.split('-').map(Number);
		const lastDay = new Date(y, m, 0).getDate();
		return transactions({ date: { from: `${month}-01`, to: `${month}-${lastDay}` } });
	};

	const cards = $derived.by(() => {
		if (!d) return [];
		const { income, expense, previous } = d.month;
		const date = { from: d.month.start, to: d.today };
		return [
			{
				label: 'Entradas',
				value: income,
				before: previous.income,
				href: transactions({ date, kind: { values: ['Entrada'] } })
			},
			{
				label: 'Despesas',
				value: expense,
				before: previous.expense,
				href: transactions({ date, ...expenses })
			},
			{
				label: income >= expense ? 'Sobrou' : 'Faltou',
				value: Math.abs(income - expense),
				href: transactions({ date })
			}
		];
	});

	const daysUntil = (date: string) =>
		Math.round((Date.parse(date) - Date.parse(d!.today)) / 86_400_000);
	const inDays = (n: number) => (n === 0 ? 'hoje' : n === 1 ? 'amanhã' : `em ${n} dias`);
</script>

<!-- eslint-disable svelte/no-navigation-without-resolve -->
{#if d}
	<main>
		<header>
			<h1>Início</h1>
			<a class="btn btn-primary" href="/form/expense"><Plus size={20} /> Novo lançamento</a>
		</header>

		<section>
			<h2>Este mês, até hoje</h2>
			<div class="cards">
				{#each cards as card (card.label)}
					<a class="panel card" href={card.href}>
						<span>{card.label}</span>
						<strong>{formatMoney(card.value)}</strong>
						{#if card.before !== undefined}
							<small>
								Mês passado, até {formatDate(d.month.previous.end).slice(0, 5)}:
								{formatMoney(card.before)}
							</small>
						{:else}
							<small>Entradas menos despesas</small>
						{/if}
					</a>
				{/each}
			</div>
		</section>

		<section class="two">
			<div class="panel">
				<h2><CalendarClock size={22} /> Contratos que vencem em 90 dias</h2>
				<ul>
					{#each d.contracts as c (c.id)}
						{@const days = daysUntil(c.expirationDate)}
						<li>
							<a href="/table/contract?companyId={c.companyId}">
								<span><strong>{c.company}</strong><br />{c.building}</span>
								<span class="right" class:soon={days <= 30}>
									<strong>{inDays(days)}</strong><br />{formatDate(c.expirationDate)}
								</span>
							</a>
						</li>
					{:else}
						<li>Nenhum contrato vence nos próximos 90 dias.</li>
					{/each}
				</ul>
			</div>
			<div class="panel">
				<h2><TrendingUp size={22} /> Despesas acima do normal este mês</h2>
				<ul>
					{#each d.unusual as u (u.id)}
						<li>
							<a
								href={transactions({
									date: { from: d.month.start, to: d.today },
									transactionTypeId: { values: [String(u.id)] }
								})}
							>
								<span>
									<strong>{u.name}</strong><br />
									Média dos 6 meses anteriores: {formatMoney(u.average)}
								</span>
								<span class="right"><strong>{formatMoney(u.total)}</strong></span>
							</a>
						</li>
					{:else}
						<li>Nenhum tipo de despesa passou muito da média.</li>
					{/each}
				</ul>
			</div>
		</section>

		<section class="panel">
			<h2>Entradas e despesas por mês</h2>
			<MonthlyChart months={d.monthly} href={monthHref} />
		</section>

		<div class="period">
			<h2>Para onde vai o dinheiro</h2>
			<select
				aria-label="Período"
				value={period}
				onchange={(e) => choosePeriod(e.currentTarget.value)}
			>
				{#each shortcuts as { label } (label)}
					<option value={label}>{label}</option>
				{/each}
				<option value="custom">Outro período</option>
			</select>
			{#if period === 'custom'}
				<div class="date">
					<DateInput
						placeholder="De"
						bind:value={() => d.start as any, (v) => setPeriod(v, d.end)}
					/>
				</div>
				até
				<div class="date">
					<DateInput
						placeholder="Até"
						bind:value={() => d.end as any, (v) => setPeriod(d.start, v)}
					/>
				</div>
			{/if}
		</div>
		<section class="two" class:loading={navigating.to?.route.id === '/'}>
			<div class="panel">
				<h2>Despesas por tipo</h2>
				<RankBars
					rows={d.types.map((t) => ({
						name: t.name,
						expense: t.total,
						href: transactions({
							date: { from: d.start, to: d.end },
							transactionTypeId: { values: [String(t.id)] }
						})
					}))}
				/>
			</div>
			<div class="panel">
				<h2>Maiores fornecedores</h2>
				<RankBars
					rows={d.suppliers.map((s) => ({
						name: s.name,
						expense: s.total,
						href: transactions({
							date: { from: d.start, to: d.end },
							companyId: { values: [String(s.id)] },
							...expenses
						})
					}))}
				/>
			</div>
			<div class="panel wide">
				<h2>Entradas e despesas por imóvel</h2>
				<div class="legend">
					<span><i style="background: var(--income-color)"></i> Entradas</span>
					<span><i style="background: var(--expense-color)"></i> Despesas</span>
				</div>
				<RankBars
					rows={d.buildings.map((b) => ({
						name: b.name,
						income: b.income,
						expense: b.expense,
						href: transactions({
							date: { from: d.start, to: d.end },
							buildingId: { values: [String(b.id ?? '')] }
						})
					}))}
				/>
			</div>
		</section>
	</main>
{/if}

<style>
	main {
		display: flex;
		flex-direction: column;
		gap: 1.5rem;
		max-width: 1300px;
		padding: 1.5rem;
	}
	header,
	.period {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.75rem;
	}
	header {
		justify-content: space-between;
	}
	h1 {
		font-size: 1.6rem;
	}
	h2 {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		margin-bottom: 0.75rem;
		font-size: 1.15rem;
	}
	.period h2 {
		margin: 0 auto 0 0;
	}
	.panel {
		padding: 1.25rem;
		border: 1px solid var(--border-color-1);
		border-radius: var(--border-radius);
		background: var(--bg-color-2);
	}
	.cards {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(15rem, 1fr));
		gap: 1rem;
	}
	.card {
		display: flex;
		flex-direction: column;
		gap: 0.25rem;
		text-decoration: none;
	}
	.card:hover,
	li a:hover {
		background: var(--bg-color-4);
	}
	.card strong {
		font-size: 1.7rem;
	}
	strong {
		color: var(--text-color-2);
	}
	small {
		font-size: 0.9rem;
	}
	.two {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(26rem, 100%), 1fr));
		gap: 1rem;
	}
	.wide {
		grid-column: 1 / -1;
	}
	.loading {
		opacity: 0.5;
	}
	ul {
		padding: 0;
		list-style: none;
	}
	li + li {
		border-top: 1px solid var(--border-color-1);
	}
	li a {
		display: flex;
		justify-content: space-between;
		gap: 1rem;
		padding: 0.6rem 0.5rem;
		text-decoration: none;
	}
	.right {
		text-align: right;
		white-space: nowrap;
	}
	.soon strong {
		color: var(--danger-color);
	}
	select,
	.date {
		min-height: 44px;
		padding: 0.4rem 0.75rem;
		border: 1px solid var(--border-color-2);
		border-radius: 0.375rem;
		background: var(--bg-color-3);
	}
	.date {
		display: flex;
		width: 11rem;
	}
	.legend {
		display: flex;
		gap: 1.25rem;
		margin-bottom: 0.5rem;
	}
	.legend span {
		display: flex;
		align-items: center;
		gap: 0.4rem;
	}
	i {
		width: 0.8rem;
		height: 0.8rem;
		border-radius: 3px;
	}
</style>
