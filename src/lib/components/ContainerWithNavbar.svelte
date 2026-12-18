<script lang="ts">
	import type { Snippet } from 'svelte';
	import { Building2, FileText, HandCoins, House, Plus, Settings, Users } from 'lucide-svelte';
	import ContainerWithMenu from './ContainerWithMenu.svelte';
	import CompanyHeader from './CompanyHeader.svelte';
	import PageButton from './PageButton.svelte';

	let { children }: { children?: Snippet } = $props();
</script>

<ContainerWithMenu>
	{#snippet title()}
		<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -->
		<a class="header" href="/"><CompanyHeader /></a>
	{/snippet}
	{#snippet menu()}
		<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -->
		<a class="btn btn-primary new" href="/form/expense"><Plus size={22} /> Novo lançamento</a>
		<nav aria-label="Principal">
			<PageButton href="/" icon={House}>Início</PageButton>
			<PageButton href="/table/transaction" icon={HandCoins}>Transações</PageButton>
			<PageButton
				href="/table/company"
				icon={Users}
				match={['/table/supplier', '/table/client', '/table/contact', '/company/']}
			>
				Empresas
			</PageButton>
			<PageButton href="/table/contract" icon={FileText}>Contratos</PageButton>
			<PageButton href="/table/building" icon={Building2}>Imóveis</PageButton>
			<PageButton
				href="/settings"
				icon={Settings}
				match={['/table/transaction-type', '/users', '/history']}
			>
				Configurações
			</PageButton>
		</nav>
	{/snippet}
	{@render children?.()}
</ContainerWithMenu>

<style>
	.header {
		padding: 0 0.75rem;
		text-decoration: none;
	}
	.new {
		min-height: 52px;
		margin: 1.25rem 0;
	}
	nav {
		display: flex;
		flex-direction: column;
		gap: 0.25rem;
		margin-bottom: 1rem;
	}
</style>
