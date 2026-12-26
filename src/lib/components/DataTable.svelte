<script lang="ts">
	import { afterNavigate, goto, replaceState } from '$app/navigation';
	import { page } from '$app/state';
	import { formatDate, periods, today } from '$lib/dates';
	import { formatMoney, normalize } from '$lib/format';
	import {
		cellText,
		emptyLookups,
		filterLabel,
		isActive,
		isExpense,
		isRange,
		loadLookups,
		matches,
		readFilters,
		sortRows,
		tables,
		toCsv,
		writeFilters,
		type Column,
		type Filter,
		type Filters,
		type Row,
		type Sort,
		type TableType
	} from '$lib/tables';
	import { ArrowDown, ArrowUp, Download, Plus, Search, X } from 'lucide-svelte';
	import { motion } from '$lib/motion';
	import { untrack } from 'svelte';
	import { scale as grow } from 'svelte/transition';
	import { MediaQuery } from 'svelte/reactivity';
	import ColumnFilter from './ColumnFilter.svelte';
	import DocumentLink from './DocumentLink.svelte';
	import RecordDialog from './RecordDialog.svelte';

	// Use inside {#key type}: order, widths and filters belong to one table.
	let { type, rows }: { type: TableType; rows: Row[] } = $props();

	const config = untrack(() => tables[type]);
	const { columns } = config;

	// --- Names of companies, buildings and types ---
	let lookups = $state.raw(emptyLookups());
	$effect(() => {
		void rows; // after any change in the data
		loadLookups()
			.then((l) => (lookups = l))
			.catch((e) => console.error('Error loading names:', e));
	});

	// --- Filters ---
	let filters = $state.raw<Filters>(
		untrack(() => readFilters(new URLSearchParams(page.url.search), columns))
	);
	let search = $state(untrack(() => page.url.searchParams.get('busca') ?? ''));
	let sort = $state.raw<Sort>(config.sort);

	// Links to this same table (menu, reports) come with other filters
	afterNavigate(({ to }) => {
		if (!to?.url) return;
		filters = readFilters(to.url.searchParams, columns);
		search = to.url.searchParams.get('busca') ?? '';
	});

	function saveInAddress() {
		limit = PAGE;
		const query = writeFilters(filters, search);
		// The table and nothing else reads these, so no navigation is needed
		// eslint-disable-next-line svelte/no-navigation-without-resolve
		replaceState(`${page.url.pathname}${query ? `?${query}` : ''}`, page.state);
	}

	function setFilter(key: string, filter: Filter) {
		filters = { ...filters, [key]: filter };
		saveInAddress();
	}

	function clearFilters() {
		filters = {};
		search = '';
		saveInAddress();
	}

	const activeColumns = $derived(columns.filter((c) => isActive(filters[c.key])));
	const hasFilters = $derived(activeColumns.length > 0 || !!search.trim());

	const searchText = $derived(
		new Map(
			rows.map((row) => [row, normalize(columns.map((c) => cellText(c, row, lookups)).join(' '))])
		)
	);
	const searched = $derived.by(() => {
		const words = normalize(search).split(/\s+/).filter(Boolean);
		if (!words.length) return rows;
		return rows.filter((row) => words.every((word) => searchText.get(row)!.includes(word)));
	});
	const passes = (row: Row, except?: string) =>
		activeColumns.every((c) => c.key === except || matches(c, filters[c.key], row, lookups));

	const visible = $derived(
		sortRows(
			searched.filter((row) => passes(row)),
			columns.find((c) => c.key === sort.key)!,
			sort.direction,
			lookups
		)
	);

	function describe(column: Column): string {
		const { values = [], from, to } = filters[column.key];
		if (!isRange(column)) {
			const names = values.slice(0, 2).map((v) => filterLabel(column, v, lookups));
			return names.join(', ') + (values.length > 2 ? ` e mais ${values.length - 2}` : '');
		}
		const show = (v: string) => (column.type === 'date' ? formatDate(v) : formatMoney(v));
		const bound = (v: unknown) => v !== null && v !== undefined && v !== '';
		return [bound(from) && `de ${show(from!)}`, bound(to) && `até ${show(to!)}`]
			.filter(Boolean)
			.join(' ');
	}

	// --- Period shortcuts ---
	const shortcuts = periods();
	const currentPeriod = $derived.by(() => {
		const filter = filters[config.periodKey ?? ''];
		if (!filter) return 'all';
		const found = shortcuts.find((p) => p.from === filter.from && p.to === filter.to);
		return found?.label ?? 'custom';
	});
	function setPeriod(label: string) {
		const period = shortcuts.find((p) => p.label === label);
		setFilter(config.periodKey!, period ? { from: period.from, to: period.to } : {});
	}

	// --- Totals, always of the filtered rows ---
	const totals = $derived.by(() => {
		const add = (list: Row[], key: string) => list.reduce((sum, r) => sum + Number(r[key] ?? 0), 0);
		if (type === 'transaction') {
			const expenses = visible.filter((r) => isExpense(r, lookups));
			const expense = add(expenses, 'value');
			const income = add(visible, 'value') - expense;
			return [
				{ label: 'Entradas', value: income },
				{ label: 'Despesas', value: expense },
				{ label: 'Resultado', value: income - expense }
			];
		}
		return (config.sum ?? []).map((key) => ({
			label: columns.find((c) => c.key === key)!.label,
			value: add(visible, key)
		}));
	});

	function exportFile() {
		const blob = new Blob([toCsv(columns, visible, lookups)], { type: 'text/csv;charset=utf-8' });
		const link = document.createElement('a');
		link.href = URL.createObjectURL(blob);
		link.download = `${config.title.toLowerCase().replaceAll(' ', '-')}-${today()}.csv`;
		link.click();
		setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
	}

	// --- Rendering: more rows are added as the end of the list comes into view ---
	const PAGE = 150;
	let limit = $state(PAGE);
	function loadMore(node: HTMLElement) {
		const observer = new IntersectionObserver(
			(entries) => entries.some((e) => e.isIntersecting) && (limit += PAGE),
			{ rootMargin: '600px' }
		);
		observer.observe(node);
		return () => observer.disconnect();
	}

	// --- Column widths ---
	const storageKey = untrack(() => `table_widths_${type}`);
	function savedWidths(): Record<string, number> {
		try {
			return JSON.parse(localStorage.getItem(storageKey) ?? '{}');
		} catch {
			return {};
		}
	}
	let widths = $state(savedWidths());
	// Widths are for the normal text size and grow with it, so values are never cut short
	const scale = parseFloat(getComputedStyle(document.documentElement).fontSize) / 17;
	const widthOf = (column: Column) => (widths[column.key] ?? column.width) * scale;
	const tableWidth = $derived(columns.reduce((sum, c) => sum + widthOf(c), 0));

	function startResize(e: PointerEvent, column: Column) {
		const handle = e.currentTarget as HTMLElement;
		const start = e.clientX - widthOf(column);
		handle.setPointerCapture(e.pointerId);
		handle.onpointermove = (move) =>
			(widths[column.key] = Math.max(80, (move.clientX - start) / scale));
		handle.onlostpointercapture = () => {
			handle.onpointermove = null;
			try {
				localStorage.setItem(storageKey, JSON.stringify(widths));
			} catch {
				/* storage blocked: the widths last until reload */
			}
		};
	}

	// --- Phones: one card per row ---
	const narrow = new MediaQuery('max-width: 700px');
	const cardTitle = columns.find((c) => c.key === 'name' || c.key === 'companyId')!;
	const cardValue = columns.find((c) => c.type === 'value');
	const cardText = (row: Row) =>
		columns
			.filter((c) => c !== cardTitle && c !== cardValue && c.type !== 'document')
			.map((c) => {
				const text = cellText(c, row, lookups);
				// 'Sim' alone would not say what it is about
				return c.when ? (text === 'Sim' ? c.label : '') : text;
			})
			.filter(Boolean)
			.join(' · ');

	const companyTabs = [
		{ type: 'company', label: 'Todas' },
		{ type: 'supplier', label: 'Fornecedores' },
		{ type: 'client', label: 'Clientes' },
		{ type: 'contact', label: 'Contatos' }
	];

	// --- Editing ---
	let editing = $state.raw<Row | null>(null);

	function openRow(row: Row) {
		// Selecting text to copy is not a click on the row
		if (window.getSelection()?.toString()) return;
		// eslint-disable-next-line svelte/no-navigation-without-resolve
		if (config.detail) goto(config.detail(row));
		else editing = row;
	}

	function toggleSort(key: string) {
		const reverse = sort.key === key && sort.direction === 'asc';
		sort = { key, direction: reverse ? 'desc' : 'asc' };
	}
</script>

<div class="page">
	<header>
		<h1>{config.title}</h1>
		<div class="buttons">
			<button class="btn" onclick={exportFile} disabled={!visible.length}>
				<Download size={18} /> Baixar para Excel
			</button>
			{#each config.create as { label, href } (href)}
				<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -->
				<a class="btn btn-primary" {href}><Plus size={18} /> {label}</a>
			{/each}
		</div>
	</header>

	{#if companyTabs.some((t) => t.type === type)}
		<nav aria-label="Empresas">
			{#each companyTabs as tab (tab.type)}
				<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -->
				<a href="/table/{tab.type}" aria-current={tab.type === type ? 'page' : undefined}>
					{tab.label}
				</a>
			{/each}
		</nav>
	{/if}

	<div class="tools">
		<label class="search">
			<Search size={18} />
			<input
				type="search"
				placeholder="Buscar em tudo"
				aria-label="Buscar em toda a tabela"
				bind:value={search}
				oninput={saveInAddress}
			/>
		</label>
		{#if config.periodKey}
			<select
				aria-label="Período"
				value={currentPeriod}
				onchange={(e) => setPeriod(e.currentTarget.value)}
			>
				<option value="all">Todo o período</option>
				{#each shortcuts as { label } (label)}
					<option value={label}>{label}</option>
				{/each}
				{#if currentPeriod === 'custom'}
					<option value="custom">Período escolhido</option>
				{/if}
			</select>
		{/if}
		{#each activeColumns as column (column.key)}
			<button
				class="chip"
				transition:grow={{ start: 0.8, ...motion(150) }}
				onclick={() => setFilter(column.key, {})}
				aria-label="Remover filtro de {column.label}"
			>
				{column.label}: <strong>{describe(column)}</strong>
				<X size={16} />
			</button>
		{/each}
		{#if hasFilters}
			<button class="btn" onclick={clearFilters}>Limpar filtros</button>
		{/if}
	</div>

	{#snippet columnFilter(column: Column, showLabel: boolean)}
		<ColumnFilter
			{column}
			{showLabel}
			rows={searched.filter((row) => passes(row, column.key))}
			{lookups}
			filter={filters[column.key]}
			{sort}
			onfilter={(filter) => setFilter(column.key, filter)}
			onsort={(direction) => (sort = { key: column.key, direction })}
		/>
	{/snippet}

	{#if narrow.current}
		<div class="filters" role="group" aria-label="Filtrar e ordenar">
			{#each columns as column (column.key)}
				{@render columnFilter(column, true)}
			{/each}
		</div>
	{/if}

	<div class="scroll">
		{#if narrow.current}
			<ul>
				{#each visible.slice(0, limit) as row (row.id)}
					<li class:with-document={row.documentKey}>
						<button class="card" onclick={() => openRow(row)}>
							<span class="line">
								<strong>{cellText(cardTitle, row, lookups)}</strong>
								{#if cardValue}<strong>{cellText(cardValue, row, lookups)}</strong>{/if}
							</span>
							{cardText(row)}
						</button>
						<DocumentLink {row} />
					</li>
				{/each}
			</ul>
		{:else}
			<table style="width: {tableWidth}px">
				<thead>
					<tr>
						{#each columns as column (column.key)}
							<th
								style="width: {widthOf(column)}px"
								aria-sort={sort.key !== column.key
									? undefined
									: sort.direction === 'asc'
										? 'ascending'
										: 'descending'}
							>
								<div class="head">
									<button
										class="sort"
										onclick={() => toggleSort(column.key)}
										title="Ordenar por {column.label}"
									>
										<span>{column.label}</span>
										{#if sort.key === column.key}
											{#if sort.direction === 'asc'}
												<ArrowUp size={16} />
											{:else}
												<ArrowDown size={16} />
											{/if}
										{/if}
									</button>
									{@render columnFilter(column, false)}
								</div>
								<!-- Mouse only: the width does not hide anything from the keyboard -->
								<div
									class="resizer"
									role="presentation"
									onpointerdown={(e) => startResize(e, column)}
								></div>
							</th>
						{/each}
					</tr>
				</thead>
				<tbody>
					{#each visible.slice(0, limit) as row (row.id)}
						<!-- The button in the first cell does the same for the keyboard -->
						<tr onclick={() => openRow(row)}>
							{#each columns as column, i (column.key)}
								{@const text = cellText(column, row, lookups)}
								<td class:number={column.type === 'value'} title={text}>
									{#if i === 0}
										<button class="open" aria-label="Abrir {config.singular} {text}">{text}</button>
									{:else if column.type === 'document'}
										<div class="document"><DocumentLink {row} /></div>
									{:else}
										{text}
									{/if}
								</td>
							{/each}
						</tr>
					{/each}
				</tbody>
			</table>
		{/if}
		{#if limit < visible.length}
			{#key limit}<div {@attach loadMore}></div>{/key}
		{/if}
		{#if !visible.length}
			<p class="empty">
				{hasFilters ? 'Nada encontrado com esses filtros.' : 'Nada cadastrado ainda.'}
			</p>
		{/if}
	</div>

	<footer>
		<span>
			{visible.length}
			{visible.length === 1 ? 'registro' : 'registros'}
			{#if hasFilters}de {rows.length}{/if}
		</span>
		{#each totals as { label, value } (label)}
			<span>{label}: <strong>{formatMoney(value)}</strong></span>
		{/each}
	</footer>
</div>

{#if editing}
	{#key editing.id}
		<RecordDialog {type} row={editing} onclose={() => (editing = null)} />
	{/key}
{/if}

<style>
	.page {
		display: flex;
		flex-direction: column;
		gap: 1rem;
		height: 100%;
		padding: 1.5rem;
	}
	header,
	.buttons,
	.tools,
	footer {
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
	.search {
		position: relative;
		display: flex;
		align-items: center;
		flex: 0 1 20rem;
	}
	.search > :global(svg) {
		position: absolute;
		left: 0.75rem;
		pointer-events: none;
	}
	.search input {
		width: 100%;
		padding-left: 2.4rem;
	}
	.search input,
	select {
		min-height: 44px;
		padding-right: 0.75rem;
		border: 1px solid var(--border-color-2);
		border-radius: 0.375rem;
		background: var(--bg-color-3);
	}
	select {
		padding-left: 0.75rem;
	}
	.chip {
		display: inline-flex;
		align-items: center;
		gap: 0.4rem;
		min-height: 44px;
		padding: 0.25rem 0.9rem;
		border: 1px solid var(--info-color);
		border-radius: 999px;
		background: var(--bg-color-2);
	}
	.chip:hover {
		background: var(--bg-color-4);
	}
	.scroll {
		/* Keeps absolutely positioned descendants from stretching the page */
		position: relative;
		flex: 1;
		min-height: 12rem;
		overflow: auto;
		border: 1px solid var(--border-color-2);
		border-radius: 0.375rem;
		background: var(--bg-color-2);
	}
	table {
		border-collapse: separate;
		border-spacing: 0;
		table-layout: fixed;
	}
	thead {
		position: sticky;
		top: 0;
		z-index: 2;
	}
	th {
		position: relative;
		background: var(--bg-color-4);
		border-bottom: 1px solid var(--border-color-2);
		color: var(--text-color-2);
	}
	th,
	td {
		border-right: 1px solid var(--border-color-1);
		text-align: left;
	}
	.head {
		display: flex;
		align-items: center;
		padding: 0.25rem 0.5rem 0.25rem 0;
	}
	.sort {
		display: flex;
		align-items: center;
		gap: 0.3rem;
		flex: 1;
		min-width: 0;
		min-height: 36px;
		padding: 0 0 0 0.75rem;
		border: none;
		font-weight: 700;
		text-align: left;
	}
	.sort span {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.resizer {
		position: absolute;
		top: 0;
		right: -5px;
		z-index: 1;
		width: 10px;
		height: 100%;
		cursor: col-resize;
		touch-action: none;
	}
	.resizer:hover {
		background: var(--border-color-2);
	}
	td {
		height: 44px;
		padding: 0.25rem 0.75rem;
		border-bottom: 1px solid var(--border-color-1);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.number {
		text-align: right;
		font-variant-numeric: tabular-nums;
	}
	tbody tr {
		cursor: pointer;
	}
	tbody tr:nth-child(even) {
		background: var(--bg-color);
	}
	tbody tr:hover {
		background: var(--bg-color-4);
	}
	.open {
		max-width: 100%;
		padding: 0;
		border: none;
		overflow: hidden;
		text-overflow: ellipsis;
		color: var(--text-color-2);
		font-weight: 600;
		user-select: text;
	}
	.document {
		margin: -0.25rem 0;
	}
	.with-document {
		display: flex;
		align-items: center;
	}
	.with-document .card {
		flex: 1;
		min-width: 0;
	}
	.empty {
		padding: 2rem;
		text-align: center;
	}
	footer {
		gap: 0.5rem 2rem;
		padding: 0.75rem 1rem;
		border: 1px solid var(--border-color-2);
		border-radius: 0.375rem;
		background: var(--bg-color-2);
		font-variant-numeric: tabular-nums;
	}
	footer span:first-child {
		margin-right: auto;
	}
	nav {
		display: flex;
		gap: 0.25rem;
		overflow-x: auto;
		border-bottom: 2px solid var(--border-color-1);
	}
	nav a {
		display: flex;
		align-items: center;
		min-height: 44px;
		padding: 0 1rem;
		border-radius: 0.375rem 0.375rem 0 0;
		text-decoration: none;
	}
	nav a:hover {
		background: var(--bg-color-4);
	}
	nav a[aria-current] {
		box-shadow: inset 0 -3px 0 var(--info-color);
		color: var(--text-color-2);
		font-weight: 700;
	}
	footer strong {
		color: var(--text-color-2);
		font-size: 1.1rem;
	}

	.filters {
		display: flex;
		flex-shrink: 0;
		gap: 0.5rem;
		overflow-x: auto;
	}
	ul {
		padding: 0;
		list-style: none;
	}
	li + li {
		border-top: 1px solid var(--border-color-1);
	}
	.card {
		display: block;
		width: 100%;
		padding: 0.75rem 1rem;
		border: none;
		text-align: left;
		overflow-wrap: anywhere;
	}
	.card .line {
		display: flex;
		justify-content: space-between;
		gap: 1rem;
		margin-bottom: 0.2rem;
	}
	.card strong {
		color: var(--text-color-2);
	}
	.card strong + strong {
		white-space: nowrap;
	}
	@media (max-width: 700px) {
		/* The whole page scrolls; only the totals stay in view */
		.page {
			height: auto;
			min-height: 100%;
			padding: 1rem 1rem 0;
		}
		.search {
			flex-basis: 100%;
		}
		.scroll {
			flex: none;
			min-height: 0;
			overflow: visible;
		}
		footer {
			position: sticky;
			bottom: 0;
			margin-top: auto;
			gap: 0 1.5rem;
			padding: 0.5rem 1rem;
			border-radius: 0.375rem 0.375rem 0 0;
		}
	}
</style>
