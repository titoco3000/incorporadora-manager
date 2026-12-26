<script lang="ts">
	import type { Choice, CustomInputType } from '$lib/types/CustomInput';
	import { api } from '$lib/api';
	import { normalize } from '$lib/format';
	import { showToast } from '$lib/toast.svelte';
	import ValueInput from './ValueInput.svelte';
	import DateInput from './DateInput.svelte';
	import SelectInput from './SelectInput.svelte';
	import ChoiceInput from './ChoiceInput.svelte';
	import CompanyRoleInput from './CompanyRoleInput.svelte';

	type Option = { id: number; name: string };

	let {
		type,
		value = $bindable(),
		allowCreate = false,
		choices = [],
		...rest
	}: {
		type: CustomInputType;
		value: any;
		allowCreate?: boolean; // offer "Cadastrar ..." in the supplier and client lists
		choices?: Choice[]; // for 'choice' and 'companyRole'
		[key: string]: any;
	} = $props();

	const sources: Partial<Record<CustomInputType, () => Promise<Option[]>>> = {
		supplier: () => api.suppliers.get(),
		client: () => api.clients.get(),
		company: () => api.companies.get(),
		building: () => api.buildings.get(),
		transactionType: () => api.transactionTypes.get(),
		expenseTransactionType: async () =>
			(await api.transactionTypes.get()).filter((t) => t.isExpense),
		incomeTransactionType: async () =>
			(await api.transactionTypes.get()).filter((t) => !t.isExpense)
	};
	const source = $derived(sources[type]);

	let options = $state.raw<Option[]>([]);

	async function loadOptions() {
		try {
			options = (await source?.()) ?? [];
		} catch (e) {
			console.error('Error loading options:', e);
		}
	}

	$effect(() => {
		if (source) loadOptions();
	});

	// A supplier may already exist as a client (or the other way round): then it becomes both.
	async function createCompany(name: string): Promise<Option | null> {
		const role = type === 'supplier' ? { isSupplier: true } : { isClient: true };
		const noun = type === 'supplier' ? 'Fornecedor' : 'Cliente';
		try {
			const all = await api.companies.get();
			const existing = all.find((c) => normalize(c.name) === normalize(name));
			const saved = existing
				? await api.companies.patch(existing.id, role)
				: await api.companies.post({ name, ...role } as never);
			await loadOptions();
			showToast(`${noun} "${saved.name}" cadastrado.`);
			return saved;
		} catch (e) {
			showToast((e as Error).message, { type: 'error' });
			return null;
		}
	}

	function formatCnpj(val: string): string {
		return val
			.replace(/\D/g, '')
			.slice(0, 14)
			.replace(/^(\d{2})(\d)/, '$1.$2')
			.replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3')
			.replace(/\.(\d{3})(\d)/, '.$1/$2')
			.replace(/(\d{4})(\d)/, '$1-$2');
	}
</script>

{#if source}
	<SelectInput
		bind:value
		{options}
		onopen={loadOptions}
		oncreate={allowCreate && (type === 'supplier' || type === 'client') ? createCompany : undefined}
		{...rest}
	/>
{:else if type === 'obs'}
	<textarea autocomplete="off" {...rest} bind:value></textarea>
{:else if type === 'choice'}
	<ChoiceInput
		bind:value
		{choices}
		id={rest.id}
		label={rest['aria-label'] ?? rest.placeholder}
		required={rest.required}
		disabled={rest.disabled}
	/>
{:else if type === 'companyRole'}
	<CompanyRoleInput
		bind:value
		{choices}
		id={rest.id}
		label={rest['aria-label'] ?? rest.placeholder}
		disabled={rest.disabled}
	/>
{:else if type === 'value' || type === 'number'}
	<ValueInput autocomplete="off" {...rest} bind:value />
{:else if type === 'date'}
	<DateInput {...rest} bind:value />
{:else if type === 'cnpj'}
	<input
		type="text"
		inputmode="numeric"
		autocomplete="off"
		{...rest}
		{value}
		oninput={(e) => (value = e.currentTarget.value = formatCnpj(e.currentTarget.value))}
	/>
{:else}
	<input
		type="text"
		inputmode={type === 'email' ? 'email' : type === 'phone' ? 'tel' : undefined}
		autocomplete="off"
		{...rest}
		bind:value
	/>
{/if}

<style>
	textarea,
	input {
		display: block;
		height: 100%;
		width: 100%;
		min-width: 0;
		background-color: transparent;
		border: none;
		outline: none;
	}
	textarea {
		min-height: 5rem;
		resize: vertical;
	}
</style>
