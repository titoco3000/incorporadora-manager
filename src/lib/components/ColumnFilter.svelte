<script lang="ts">
	import { normalize } from '$lib/format';
	import {
		filterLabel,
		filterValue,
		isActive,
		isRange,
		type Column,
		type Filter,
		type Lookups,
		type Row,
		type Sort
	} from '$lib/tables';
	import { tick } from 'svelte';
	import { ArrowDown, ArrowUp, Check, Filter as FilterIcon } from 'lucide-svelte';
	import CustomInput from './CustomInput.svelte';

	// The button in a column header, with the sort and filter options of that column (like the
	// arrow in Excel). `rows` are the ones the other filters let through.
	let {
		column,
		rows,
		lookups,
		filter,
		sort,
		onfilter,
		onsort,
		showLabel = false
	}: {
		column: Column;
		rows: Row[];
		lookups: Lookups;
		filter: Filter | undefined;
		sort: Sort;
		onfilter: (filter: Filter) => void;
		onsort: (direction: Sort['direction']) => void;
		showLabel?: boolean;
	} = $props();

	const MAX_OPTIONS = 200;
	const uid = $props.id();

	let button: HTMLButtonElement;
	let popover: HTMLDivElement;
	let open = $state(false);
	let query = $state('');

	const sortLabels = $derived(
		column.type === 'date'
			? { asc: 'Mais antigas primeiro', desc: 'Mais recentes primeiro' }
			: column.type === 'value'
				? { asc: 'Menor para maior', desc: 'Maior para menor' }
				: { asc: 'A até Z', desc: 'Z até A' }
	);

	const chosen = $derived(filter?.values ?? []);
	const options = $derived.by(() => {
		if (!open || isRange(column)) return [];
		const values = new Set([...chosen, ...rows.map((row) => filterValue(column, row, lookups))]);
		return [...values]
			.map((value) => ({ value, label: filterLabel(column, value, lookups) }))
			.filter((o) => normalize(o.label).includes(normalize(query)))
			.sort((a, b) => a.label.localeCompare(b.label, 'pt-BR', { numeric: true }));
	});

	function toggle(value: string) {
		const values = chosen.includes(value) ? chosen.filter((v) => v !== value) : [...chosen, value];
		onfilter({ values });
	}

	function place() {
		const rect = button.getBoundingClientRect();
		const left = Math.min(rect.left, window.innerWidth - popover.offsetWidth - 8);
		popover.style.left = `${Math.max(8, left)}px`;
		// Below the button, or as low as it fits (phones)
		popover.style.maxHeight = `${window.innerHeight - 16}px`;
		const lowest = window.innerHeight - popover.offsetHeight - 8;
		popover.style.top = `${Math.max(8, Math.min(rect.bottom + 4, lowest))}px`;
	}
</script>

<button
	type="button"
	class="trigger"
	class:filtered={isActive(filter)}
	class:labeled={showLabel}
	bind:this={button}
	popovertarget={uid}
	aria-label="Filtrar {column.label}"
	title="Filtrar {column.label}"
>
	{#if showLabel}{column.label}{/if}
	<FilterIcon size={16} fill={isActive(filter) ? 'currentColor' : 'none'} />
</button>

<div
	class="panel"
	id={uid}
	popover="auto"
	role="dialog"
	aria-label="Filtro de {column.label}"
	bind:this={popover}
	ontoggle={(e) => {
		open = e.newState === 'open';
		query = '';
		if (open) tick().then(place);
	}}
>
	{#if open}
		{#each ['asc', 'desc'] as const as direction (direction)}
			<button type="button" class="option" onclick={() => onsort(direction)}>
				{#if direction === 'asc'}<ArrowUp size={18} />{:else}<ArrowDown size={18} />{/if}
				{sortLabels[direction]}
				{#if sort.key === column.key && sort.direction === direction}<Check size={18} />{/if}
			</button>
		{/each}
		<hr />
		{#if isRange(column)}
			{#each [['from', 'De'], ['to', 'Até']] as const as [bound, label] (bound)}
				<div class="bound">
					<label for="{uid}-{bound}">{label}</label>
					<div class="box">
						<CustomInput
							type={column.type as 'date' | 'value'}
							id="{uid}-{bound}"
							bind:value={
								() => filter?.[bound] ?? null,
								(value) => onfilter({ from: filter?.from, to: filter?.to, [bound]: value })
							}
						/>
					</div>
				</div>
			{/each}
		{:else}
			<strong>Mostrar só:</strong>
			<input
				type="search"
				class="box"
				placeholder="Buscar {column.label.toLowerCase()}"
				aria-label="Buscar {column.label.toLowerCase()}"
				bind:value={query}
			/>
			<div class="options">
				{#each options.slice(0, MAX_OPTIONS) as option (option.value)}
					<label class="option">
						<input
							type="checkbox"
							checked={chosen.includes(option.value)}
							onchange={() => toggle(option.value)}
						/>
						<span>{option.label}</span>
					</label>
				{:else}
					<p>Nada encontrado.</p>
				{/each}
				{#if options.length > MAX_OPTIONS}
					<p>Há mais {options.length - MAX_OPTIONS}. Use a busca acima.</p>
				{/if}
			</div>
		{/if}
		<div class="actions">
			<button type="button" class="btn" disabled={!isActive(filter)} onclick={() => onfilter({})}>
				Limpar
			</button>
			<button type="button" class="btn btn-primary" onclick={() => popover.hidePopover()}>
				Pronto
			</button>
		</div>
	{/if}
</div>

<style>
	.trigger {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 0.4rem;
		min-width: 36px;
		min-height: 36px;
		padding: 0.25rem;
		border: none;
		border-radius: 0.375rem;
	}
	.trigger.labeled {
		flex-shrink: 0;
		min-height: 44px;
		padding: 0.25rem 0.75rem;
		border: 1px solid var(--border-color-2);
		background: var(--bg-color-2);
		white-space: nowrap;
	}
	.trigger:hover {
		background: var(--bg-color-4);
	}
	.trigger.filtered {
		color: var(--info-color);
	}
	.panel {
		position: fixed;
		inset: auto;
		width: 20rem;
		max-width: calc(100vw - 16px);
		padding: 0.75rem;
		overflow: auto;
		border: 1px solid var(--border-color-2);
		border-radius: var(--border-radius);
		background: var(--bg-color-2);
		color: var(--text-color-1);
		box-shadow: 0 6px 24px rgba(0, 0, 0, 0.3);
		font-weight: 400;
		white-space: normal;
	}
	.panel:popover-open {
		animation: appear 0.15s ease-out;
	}
	.option {
		display: flex;
		align-items: center;
		gap: 0.6rem;
		width: 100%;
		min-height: 40px;
		padding: 0.25rem 0.5rem;
		border: none;
		border-radius: 0.375rem;
		text-align: left;
		cursor: pointer;
	}
	.option:hover {
		background: var(--bg-color-4);
	}
	.option span {
		overflow-wrap: anywhere;
	}
	.option input {
		flex-shrink: 0;
		width: 1.2rem;
		height: 1.2rem;
	}
	.options {
		max-height: 16rem;
		overflow: auto;
	}
	hr {
		margin: 0.5rem 0;
		border: none;
		border-top: 1px solid var(--border-color-1);
	}
	.box {
		width: 100%;
		margin: 0.4rem 0;
		padding: 0.4rem 0.6rem;
		border: 1px solid var(--border-color-2);
		border-radius: 0.375rem;
		background: var(--bg-color-3);
	}
	.bound {
		display: flex;
		align-items: center;
		gap: 0.75rem;
	}
	.bound label {
		width: 2rem;
	}
	.actions {
		display: flex;
		justify-content: space-between;
		gap: 0.5rem;
		margin-top: 0.75rem;
	}
</style>
