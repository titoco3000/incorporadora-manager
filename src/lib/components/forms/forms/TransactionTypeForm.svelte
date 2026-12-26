<script lang="ts">
	import { api } from '$lib/api';
	import { investment, movement } from '$lib/tables';
	import BaseForm from '../components/BaseForm.svelte';

	const empty = () => ({ [investment.key]: 'Não' });
	let formData = $state<Record<string, any>>(empty());
</script>

<BaseForm
	label="Novo Tipo de Transação"
	bind:data={formData}
	fields={[
		{
			label: 'Nome',
			type: 'text',
			name: 'name',
			required: true
		},
		{
			label: movement.label,
			type: 'choice',
			name: movement.key,
			choices: movement.choices,
			required: true
		},
		{
			label: investment.label,
			type: 'choice',
			name: investment.key,
			choices: investment.choices,
			when: (data) => data[movement.key] === 'Despesa'
		}
	]}
	post={api.transactionTypes.post}
	onClear={() => (formData = empty())}
/>
