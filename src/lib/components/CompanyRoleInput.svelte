<script lang="ts">
	import type { Choice } from '$lib/types/CustomInput';

	// Supplier, client or both: one checkbox for each, and at least one is needed. `value` is the
	// label of the choice they add up to, or nothing.
	let {
		value = $bindable(),
		choices,
		id,
		label,
		disabled = false
	}: {
		value: string | null | undefined;
		choices: Choice[];
		id?: string;
		label?: string;
		disabled?: boolean;
	} = $props();

	const roles = [
		{ key: 'isSupplier', label: 'Fornecedor' },
		{ key: 'isClient', label: 'Cliente' }
	];
	const checked = $derived(choices.find((c) => c.label === value)?.set ?? {});

	function toggle(key: string, on: boolean) {
		const next: Record<string, boolean> = { ...checked, [key]: on };
		value = choices.find((c) => roles.every((r) => c.set[r.key] === !!next[r.key]))?.label;
	}
</script>

<div class="roles" role="group" {id} aria-label={label}>
	{#each roles as role, i (role.key)}
		<label>
			<input
				type="checkbox"
				value={role.label}
				{disabled}
				bind:checked={() => !!checked[role.key], (on) => toggle(role.key, on)}
				{@attach (node) => {
					// Blocks saving, with this message, like any required field
					if (i === 0) {
						node.setCustomValidity(value ? '' : 'Marque Fornecedor, Cliente ou os dois.');
					}
				}}
			/>
			{role.label}
		</label>
	{/each}
</div>

<style>
	.roles {
		display: flex;
		flex-wrap: wrap;
		gap: 0.25rem;
		width: 100%;
		padding: 0.25rem;
	}
	label {
		display: flex;
		flex: 1 1 auto;
		align-items: center;
		gap: 0.6rem;
		min-height: 44px;
		padding: 0.25rem 0.6rem;
		border-radius: 0.25rem;
		color: var(--text-color-2);
		cursor: pointer;
	}
	label:hover {
		background: var(--bg-color-4);
	}
	input {
		flex-shrink: 0;
		width: 1.35rem;
		height: 1.35rem;
		margin: 0;
		accent-color: var(--primary-color);
		cursor: inherit;
	}
</style>
