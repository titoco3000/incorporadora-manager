<script lang="ts">
	import BuildingForm from '$lib/components/forms/forms/BuildingForm.svelte';
	import CompanyForm from '$lib/components/forms/forms/CompanyForm.svelte';
	import ContactForm from '$lib/components/forms/forms/ContactForm.svelte';
	import ContractForm from '$lib/components/forms/forms/ContractForm.svelte';
	import TransactionForm from '$lib/components/forms/forms/TransactionForm.svelte';
	import TransactionTypeForm from '$lib/components/forms/forms/TransactionTypeForm.svelte';
	import RecentTransactions from '$lib/components/RecentTransactions.svelte';
	import { FileSpreadsheet, FileText, TrendingDown, TrendingUp } from 'lucide-svelte';

	let { data } = $props();

	const formMap = {
		'transaction-type': TransactionTypeForm,
		contact: ContactForm,
		building: BuildingForm,
		contract: ContractForm
	};
</script>

<main>
	{#if data.form === 'income' || data.form === 'expense'}
		<!-- eslint-disable svelte/no-navigation-without-resolve -->
		<div class="top">
			<nav aria-label="Tipo de lançamento">
				<a href="/form/expense" aria-current={data.form === 'expense' ? 'page' : undefined}>
					<TrendingDown size={22} /> Despesa
				</a>
				<a href="/form/income" aria-current={data.form === 'income' ? 'page' : undefined}>
					<TrendingUp size={22} /> Entrada
				</a>
			</nav>
			<a class="btn" href="/import"><FileSpreadsheet size={20} /> Importar Excel</a>
		</div>
		{#key data.form}
			<TransactionForm kind={data.form} />
		{/key}
		<RecentTransactions rows={data.recent ?? []} />
	{:else if data.form === 'company' || data.form === 'supplier' || data.form === 'client'}
		{#key data.form}
			<CompanyForm kind={data.form} />
		{/key}
	{:else}
		{@const Form = formMap[data.form]}
		{#if data.form === 'contract'}
			<div class="top">
				<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -->
				<a class="btn" href="/import"><FileText size={20} /> Preencher com o PDF do contrato</a>
			</div>
		{/if}
		<Form />
	{/if}
</main>

<style>
	main {
		width: 100%;
		max-width: 964px;
		padding: 1.5rem;
	}
	.top {
		display: flex;
		flex-wrap: wrap;
		gap: 0.75rem 1.5rem;
		margin-bottom: 1rem;
	}
	.top .btn {
		flex: 0 1 auto;
		min-height: 52px;
	}
	nav {
		display: flex;
		flex: 1 1 18rem;
		gap: 0.5rem;
	}
	nav a {
		display: flex;
		flex: 1;
		align-items: center;
		justify-content: center;
		gap: 0.5rem;
		min-height: 52px;
		border: 2px solid var(--border-color-2);
		border-radius: 0.5rem;
		background: var(--bg-color-2);
		font-weight: 600;
		text-decoration: none;
	}
	nav a:hover {
		background: var(--bg-color-4);
	}
	nav a[aria-current] {
		border-color: var(--primary-color);
		background: var(--primary-color);
		color: #ffffff;
	}
</style>
