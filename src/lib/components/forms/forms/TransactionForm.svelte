<script lang="ts">
	import { api } from '$lib/api';
	import { formatDate, today } from '$lib/dates';
	import { formatMoney } from '$lib/format';
	import type { FormFieldDefinition } from '$lib/types/forms';
	import BaseForm from '../components/BaseForm.svelte';

	let { kind }: { kind: 'income' | 'expense' } = $props();

	const isExpense = $derived(kind === 'expense');

	let formData = $state<Record<string, any>>({ date: today() });

	// The type last used with this company is the most likely one
	async function suggestType(company: any) {
		if (!company?.transactionTypeId) return;
		const type = (await api.transactionTypes.get()).find((t) => t.id === company.transactionTypeId);
		// The company may be both supplier and client: its last type can be of the other kind
		if (type && type.isExpense === isExpense) formData.transactionType = type;
	}

	const fields = $derived<FormFieldDefinition[]>([
		{
			label: isExpense ? 'Fornecedor' : 'Cliente',
			type: isExpense ? 'supplier' : 'client',
			name: 'company',
			postKey: 'companyId',
			size: 0.5,
			required: true,
			allowCreate: true,
			onChange: suggestType
		},
		{ label: 'Valor', type: 'value', name: 'value', size: 0.5, required: true },
		{
			label: 'Tipo',
			type: isExpense ? 'expenseTransactionType' : 'incomeTransactionType',
			name: 'transactionType',
			postKey: 'transactionTypeId',
			size: 0.5,
			required: true
		},
		{ label: 'Data', type: 'date', name: 'date', size: 0.5, required: true },
		{ label: 'Imóvel', type: 'building', name: 'building', postKey: 'buildingId', size: 0.5 },
		{ label: 'Nº do documento', type: 'text', name: 'document', size: 0.5 },
		{ label: 'Observações', type: 'obs', name: 'obs', size: 1 }
	]);
</script>

<BaseForm
	label={isExpense ? 'Nova despesa' : 'Nova entrada'}
	bind:data={formData}
	{fields}
	post={api.transactions.post}
	describe={(saved, data) =>
		`${isExpense ? 'Despesa' : 'Entrada'} de ${formatMoney(saved.value)} ` +
		`${isExpense ? 'para' : 'de'} ${data.company?.name} em ${formatDate(saved.date)} salva.`}
	onClear={() => (formData.date = today())}
/>
