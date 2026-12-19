<script lang="ts">
	import { untrack } from 'svelte';

	// Money field. Shows '1.234,56' while `value` is the plain number. Works from the `input`
	// event (not `keydown`), which also covers paste and phone keyboards.
	let { value = $bindable(), ...restProps } = $props<{
		value: number | string | null | undefined;
		[key: string]: any;
	}>();

	let inputEl: HTMLInputElement;
	let display = $state('');

	const digitsIn = (s: string) => s.replace(/[^\d,-]/g, '').length;

	function format(text: string): string {
		const sign = text.trimStart().startsWith('-') ? '-' : '';
		const [int, ...decimals] = text.replace(/[^\d,]/g, '').split(',');
		const whole = int.replace(/^0+(?=\d)/, '').replace(/\B(?=(\d{3})+(?!\d))/g, '.');
		if (!decimals.length) return sign + whole;
		return `${sign}${whole || '0'},${decimals.join('').slice(0, 2)}`;
	}

	function parse(text: string): number | null {
		const number = text.replace(/\./g, '').replace(',', '.');
		return /\d/.test(number) ? parseFloat(number) : null;
	}

	function handleInput(e: Event) {
		const { inputType, data } = e as InputEvent;
		let text = inputEl.value;
		let cursor = inputEl.selectionStart ?? text.length;

		if (inputType === 'insertText' && data === '.') {
			// The numeric keypad has a dot where Brazilians write a comma
			text = text.slice(0, cursor - 1) + ',' + text.slice(cursor);
		} else if (inputType !== 'deleteContentBackward' && inputType !== 'deleteContentForward') {
			// Pasted '1234.56' (a dot followed by cents, no comma)
			if (!text.includes(',') && (data?.length ?? 2) > 1) {
				text = text.replace(/\.(\d{1,2})$/, ',$1');
			}
		} else if (digitsIn(text) === digitsIn(display)) {
			// Only a thousands dot was deleted: delete the digit next to it
			const at = inputType === 'deleteContentBackward' ? cursor - 1 : cursor;
			text = text.slice(0, at) + text.slice(at + 1);
			cursor = at;
		}

		const before = digitsIn(text.slice(0, cursor));
		display = format(text);
		inputEl.value = display;
		value = parse(display);

		// Same number of digits before the cursor as before formatting
		let position = 0;
		while (position < display.length && digitsIn(display.slice(0, position)) < before) position++;
		inputEl.setSelectionRange(position, position);
	}

	function showValue() {
		const number = value === null || value === undefined || value === '' ? NaN : Number(value);
		display = Number.isNaN(number) ? '' : format(number.toFixed(2).replace('.', ','));
	}

	// Follow changes from outside, but do not reformat while the person is typing
	$effect(() => {
		const current = value;
		untrack(() => {
			if (parse(display) !== (current === null ? null : Number(current))) showValue();
		});
	});
</script>

<input
	bind:this={inputEl}
	type="text"
	{...restProps}
	inputmode="decimal"
	value={display}
	oninput={handleInput}
	onblur={showValue}
/>

<style>
	input {
		display: block;
		height: 100%;
		width: 100%;
		min-width: 0;
		background-color: transparent;
		border: none;
		outline: none;
		font: inherit;
	}
</style>
