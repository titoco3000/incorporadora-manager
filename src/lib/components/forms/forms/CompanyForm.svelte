<script lang="ts">
	import { api } from '$lib/api';
	import { relation } from '$lib/tables';
	import { untrack } from 'svelte';
	import BaseForm from '../components/BaseForm.svelte';

	// Suppliers and clients are companies, and one company can be both. `kind` only says what comes
	// checked.
	let { kind }: { kind: 'company' | 'supplier' | 'client' } = $props();

	const start = { company: undefined, supplier: 'Fornecedor', client: 'Cliente' };
	const titles = { company: 'Nova empresa', supplier: 'Novo fornecedor', client: 'Novo cliente' };
	const empty = () => ({ [relation.key]: start[kind] });
	let formData = $state<Record<string, any>>(untrack(empty));
</script>

<BaseForm
	label={titles[kind]}
	bind:data={formData}
	fields={[
		{ name: 'name', type: 'text', label: 'Nome', required: true },
		{
			name: relation.key,
			type: relation.type,
			label: relation.label,
			choices: relation.choices,
			required: true
		},
		{ name: 'cnpj', type: 'cnpj', label: 'CNPJ' },
		{ name: 'hqAddress', type: 'text', label: 'Endereço da sede' },
		{ name: 'stateId', type: 'text', label: 'Inscrição estadual', size: 0.5 },
		{ name: 'municipalityId', type: 'text', label: 'Inscrição municipal', size: 0.5 },
		{ name: 'obs', type: 'obs', label: 'Observações' }
	]}
	post={api.companies.post}
	onClear={() => (formData = empty())}
/>
