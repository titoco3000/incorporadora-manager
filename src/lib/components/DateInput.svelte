<script lang="ts">
	import { formatDate } from '$lib/dates';
	import type { DateString } from '$lib/types/DateString';
	import { Calendar } from 'lucide-svelte';

	let {
		value = $bindable(),
		id,
		disabled = false,
		required = false,
		placeholder,
		style,
		...rest
	} = $props<{
		value?: DateString | null;
		id?: string;
		disabled?: boolean;
		required?: boolean;
		placeholder?: string;
		style?: string;
		[key: string]: any;
	}>();

	// Follows `value`, and is overwritten while the person types
	let displayValue = $derived(formatDate(value));
	let picker: HTMLInputElement;

	// Day, month and 4-digit year → 'YYYY-MM-DD', or null if there is no such day (31/02).
	function parse(d: number, m: number, y: number): DateString | null {
		const date = new Date(y, m - 1, d);
		if (date.getFullYear() !== y || date.getMonth() !== m - 1 || date.getDate() !== d) return null;
		const pad = (n: number) => String(n).padStart(2, '0');
		return `${y}-${pad(m)}-${pad(d)}` as DateString;
	}

	function handleInput(e: Event) {
		const input = e.currentTarget as HTMLInputElement;
		const raw = input.value.replace(/\D/g, '').slice(0, 8);
		displayValue = [raw.slice(0, 2), raw.slice(2, 4), raw.slice(4)].filter(Boolean).join('/');
		input.value = displayValue;
		if (raw.length === 0) value = null;
		if (raw.length === 8) {
			value = parse(+raw.slice(0, 2), +raw.slice(2, 4), +raw.slice(4)) ?? value;
		}
	}

	// Completes what was left out: '5' → day 5 of this month, '05/03' → this year, '98' → 1998.
	function handleBlur() {
		const raw = displayValue.replace(/\D/g, '');
		if (raw.length > 0 && raw.length < 8) {
			const now = new Date();
			const month = raw.length > 2 ? +raw.slice(2, 4) : now.getMonth() + 1;
			let year = raw.length > 4 ? +raw.slice(4) : now.getFullYear();
			if (year < 100) year += year >= 70 ? 1900 : 2000;
			value = parse(+raw.slice(0, 2), month, year) ?? value;
		}
		displayValue = formatDate(value);
	}

	function openPicker() {
		try {
			picker.showPicker();
		} catch {
			picker.focus();
		}
	}
</script>

<div class="date-input" {style} {...rest}>
	<input
		type="text"
		inputmode="numeric"
		autocomplete="off"
		{id}
		{disabled}
		{required}
		placeholder="dd/mm/aaaa"
		aria-label={id ? undefined : (placeholder ?? 'Data')}
		value={displayValue}
		oninput={handleInput}
		onblur={handleBlur}
	/>
	<button type="button" onclick={openPicker} aria-label="Abrir calendário" {disabled}>
		<Calendar size={20} />
	</button>
	<!-- Only opens the browser's calendar -->
	<input
		type="date"
		class="picker"
		bind:this={picker}
		{value}
		onchange={(e) => (value = (e.currentTarget.value || null) as DateString | null)}
		tabindex="-1"
		aria-hidden="true"
		{disabled}
	/>
</div>

<style>
	.date-input {
		position: relative;
		display: flex;
		align-items: center;
		width: 100%;
	}
	input[type='text'] {
		flex: 1;
		min-width: 0;
		width: 7rem;
		background: transparent;
		border: none;
		outline: none;
		font: inherit;
		font-variant-numeric: tabular-nums;
	}
	button {
		display: flex;
		padding: 4px;
		border: none;
		border-radius: 4px;
	}
	button:hover:not(:disabled) {
		color: var(--text-color-2);
		background: var(--bg-color-4);
	}
	.picker {
		position: absolute;
		right: 0;
		bottom: 0;
		width: 0;
		height: 0;
		padding: 0;
		border: none;
		opacity: 0;
		pointer-events: none;
	}
</style>
