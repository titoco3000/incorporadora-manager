<script lang="ts">
	import { normalize } from '$lib/format';
	import { Plus } from 'lucide-svelte';

	interface Option {
		id: number | string; // text for what is not registered yet (import page)
		name: string;
	}

	// Type-to-search list. `value` is an option (or only its id); picking sets the whole option.
	let {
		value = $bindable(),
		options,
		required = false,
		disabled = false,
		onopen,
		oncreate,
		...rest
	}: {
		value: any;
		options: Option[];
		required?: boolean;
		disabled?: boolean;
		onopen?: () => void;
		oncreate?: (name: string) => Promise<Option | null>;
		[key: string]: any;
	} = $props();

	const listId = $props.id();
	let anchor: HTMLDivElement;
	let open = $state(false);
	let creating = $state(false);
	let active = $state(-1);

	const selectedId = $derived(value && typeof value === 'object' ? value.id : value);
	const selected = $derived(options.find((o) => o.id == selectedId));
	// Follows the chosen option, and is overwritten while the person types
	let text = $derived(selected?.name ?? '');

	const query = $derived(text === selected?.name ? '' : normalize(text));
	const shown = $derived.by(() => {
		const sorted = [...options].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
		if (!query) return sorted;
		const starts = (o: Option) => +normalize(o.name).startsWith(query);
		return sorted
			.filter((o) => normalize(o.name).includes(query))
			.sort((a, b) => starts(b) - starts(a));
	});
	const canCreate = $derived(
		!!oncreate && !!query && !options.some((o) => normalize(o.name) === query)
	);

	function show() {
		if (open || disabled) return;
		open = true;
		active = -1;
		onopen?.();
	}

	function choose(option: Option | null) {
		value = option;
		text = option?.name ?? '';
		open = false;
	}

	async function create() {
		if (!oncreate || creating) return;
		creating = true;
		try {
			const option = await oncreate(text.trim());
			if (option) choose(option);
		} finally {
			creating = false;
		}
	}

	// Leaving the field: an exact name counts as chosen, an erased one as empty, anything else
	// goes back to what was chosen before.
	function handleBlur() {
		if (creating) return;
		open = false;
		const exact = query && options.find((o) => normalize(o.name) === query);
		if (exact) choose(exact);
		else if (!text.trim()) value = null;
		else text = selected?.name ?? '';
	}

	function handleKeydown(e: KeyboardEvent) {
		const count = shown.length + (canCreate ? 1 : 0);
		if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
			e.preventDefault();
			show();
			if (!count) return;
			const step = e.key === 'ArrowDown' ? 1 : -1;
			active = active < 0 ? (step > 0 ? 0 : count - 1) : (active + step + count) % count;
			requestAnimationFrame(() =>
				document.getElementById(`${listId}-${active}`)?.scrollIntoView({ block: 'nearest' })
			);
		} else if (e.key === 'Enter' && open) {
			e.preventDefault();
			// Creating needs an explicit choice; Enter alone only picks something that exists
			if (active >= shown.length) create();
			else if (active >= 0) choose(shown[active]);
			else if (query && shown.length) choose(shown[0]);
			else if (!query) open = false;
		} else if (e.key === 'Escape' && open) {
			e.preventDefault();
			e.stopPropagation();
			text = selected?.name ?? '';
			open = false;
		}
	}

	// Moves the list out of any scrolling box, but inside the dialog if there is one (everything
	// outside an open dialog is inert).
	function float(node: HTMLElement) {
		(anchor.closest('dialog') ?? document.body).appendChild(node);
		const place = () => {
			const rect = anchor.getBoundingClientRect();
			const below = window.innerHeight - rect.bottom - 8;
			const above = rect.top - 8;
			const up = below < 200 && above > below;
			node.style.left = `${rect.left}px`;
			node.style.width = `${rect.width}px`;
			node.style.maxHeight = `${Math.min(320, up ? above : below)}px`;
			node.style.top = up ? 'auto' : `${rect.bottom + 4}px`;
			node.style.bottom = up ? `${window.innerHeight - rect.top + 4}px` : 'auto';
		};
		place();
		window.addEventListener('scroll', place, true);
		window.addEventListener('resize', place);
		return {
			destroy() {
				window.removeEventListener('scroll', place, true);
				window.removeEventListener('resize', place);
				node.remove();
			}
		};
	}
</script>

<div class="select" bind:this={anchor}>
	<input
		type="text"
		autocomplete="off"
		role="combobox"
		aria-expanded={open}
		aria-controls={listId}
		aria-autocomplete="list"
		aria-activedescendant={open && active >= 0 ? `${listId}-${active}` : undefined}
		{required}
		{disabled}
		{...rest}
		bind:value={text}
		onfocus={(e) => e.currentTarget.select()}
		onclick={show}
		oninput={() => {
			show();
			active = -1;
		}}
		onkeydown={handleKeydown}
		onblur={handleBlur}
	/>
	{#if open}
		<!-- mousedown would take the focus from the input and close the list before the click -->
		<div
			class="list"
			id={listId}
			role="listbox"
			tabindex="-1"
			use:float
			onmousedown={(e) => e.preventDefault()}
		>
			{#each shown as option, i (option.id)}
				<button
					type="button"
					role="option"
					tabindex="-1"
					id="{listId}-{i}"
					aria-selected={option.id === selected?.id}
					class:active={i === active}
					onclick={() => choose(option)}
				>
					{option.name}
				</button>
			{:else}
				<p>Nada encontrado{query ? ` com "${text}"` : ''}.</p>
			{/each}
			{#if canCreate}
				<button
					type="button"
					role="option"
					tabindex="-1"
					id="{listId}-{shown.length}"
					aria-selected="false"
					class="create"
					class:active={active === shown.length}
					disabled={creating}
					onclick={create}
				>
					<Plus size={18} /> Cadastrar "{text.trim()}"
				</button>
			{/if}
		</div>
	{/if}
</div>

<style>
	.select {
		width: 100%;
		height: 100%;
	}
	input {
		display: block;
		width: 100%;
		height: 100%;
		min-width: 0;
		border: none;
		outline: none;
		background: transparent;
	}
	.list {
		position: fixed;
		z-index: 9999;
		overflow: hidden auto;
		animation: appear 0.12s ease-out;
		border: 1px solid var(--border-color-2);
		border-radius: 0.375rem;
		background: var(--bg-color-2);
		box-shadow: 0 6px 24px rgba(0, 0, 0, 0.25);
	}
	.list button {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		width: 100%;
		min-height: 44px;
		padding: 0.4rem 0.75rem;
		border: none;
		text-align: left;
		color: var(--text-color-2);
	}
	.list button:hover,
	.list button.active {
		background: var(--bg-color-4);
	}
	.list button[aria-selected='true'] {
		font-weight: 700;
	}
	.list .create {
		position: sticky;
		bottom: 0;
		border-top: 1px solid var(--border-color-1);
		background: var(--bg-color-2);
		color: var(--info-color);
		font-weight: 600;
	}
	.list p {
		margin: 0;
		padding: 0.75rem;
	}
</style>
