<script lang="ts">
	import type { Choice } from '$lib/types/CustomInput';

	// A few options side by side, one of them chosen. `value` is the label of the chosen one.
	let {
		value = $bindable(),
		choices,
		id,
		label,
		required = false,
		disabled = false
	}: {
		value: string | null | undefined;
		choices: Choice[];
		id?: string;
		label?: string;
		required?: boolean;
		disabled?: boolean;
	} = $props();

	const group = $props.id();
</script>

<div class="choices" role="radiogroup" {id} aria-label={label}>
	{#each choices as choice (choice.label)}
		<label>
			<input
				type="radio"
				name={group}
				value={choice.label}
				bind:group={value}
				{required}
				{disabled}
			/>
			<span>{choice.label}</span>
		</label>
	{/each}
</div>

<style>
	.choices {
		display: flex;
		flex-wrap: wrap;
		gap: 0.25rem;
		width: 100%;
		padding: 0.25rem;
	}
	label {
		position: relative;
		display: flex;
		flex: 1 1 auto;
	}
	/* Over the whole option, invisible: keyboard and browser messages work as in any radio */
	input {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		margin: 0;
		opacity: 0;
		cursor: pointer;
	}
	span {
		display: flex;
		flex: 1;
		align-items: center;
		justify-content: center;
		min-height: 44px;
		padding: 0.25rem 0.75rem;
		border-radius: 0.25rem;
		color: var(--text-color-1);
		font-weight: 600;
		text-align: center;
		transition: background-color 0.15s;
	}
	input:hover:not(:disabled, :checked) + span {
		background: var(--bg-color-4);
	}
	input:checked + span {
		background: var(--primary-color);
		color: #ffffff;
	}
	input:focus-visible + span {
		outline: 2px solid var(--focus-color);
		outline-offset: 1px;
	}
	input:disabled {
		cursor: not-allowed;
	}
	input:disabled + span {
		opacity: 0.6;
	}
</style>
