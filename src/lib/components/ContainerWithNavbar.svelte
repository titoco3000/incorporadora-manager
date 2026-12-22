<script lang="ts">
	import type { Snippet } from 'svelte';
	import {
		Building2,
		FileText,
		HandCoins,
		History,
		House,
		Plus,
		Settings,
		Users
	} from 'lucide-svelte';
	import ContainerWithMenu from './ContainerWithMenu.svelte';
	import CompanyHeader from './CompanyHeader.svelte';
	import PageButton from './PageButton.svelte';
	import { afterNavigate } from '$app/navigation';
	import { clearTrail } from '$lib/trail.svelte';

	let { children }: { children?: Snippet } = $props();

	// Choosing an item of the menu starts over: nothing to go back to
	let fromMenu = false;
	const startOver = (e: MouseEvent) => {
		fromMenu = !(e.ctrlKey || e.metaKey || e.shiftKey); // those open another tab
	};
	afterNavigate(() => {
		if (fromMenu) clearTrail();
		fromMenu = false;
	});
</script>

<ContainerWithMenu>
	{#snippet title()}
		<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -->
		<a class="header" href="/" onclick={startOver}><CompanyHeader /></a>
	{/snippet}
	{#snippet menu()}
		<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -->
		<a class="btn btn-primary new" href="/form/expense"><Plus size={22} /> Novo lançamento</a>
		<nav aria-label="Principal">
			<PageButton onclick={startOver} href="/" icon={House}>Início</PageButton>
			<PageButton onclick={startOver} href="/table/transaction" icon={HandCoins}
				>Transações</PageButton
			>
			<PageButton
				onclick={startOver}
				href="/table/company"
				icon={Users}
				match={['/table/supplier', '/table/client', '/table/contact', '/company/']}
			>
				Empresas
			</PageButton>
			<PageButton onclick={startOver} href="/table/contract" icon={FileText}>Contratos</PageButton>
			<PageButton onclick={startOver} href="/table/building" icon={Building2}>Imóveis</PageButton>
			<PageButton onclick={startOver} href="/history" icon={History}>Histórico</PageButton>
			<PageButton
				onclick={startOver}
				href="/settings"
				icon={Settings}
				match={['/table/transaction-type', '/users', '/ai-cost']}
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
