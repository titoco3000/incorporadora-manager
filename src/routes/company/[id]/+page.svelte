<script lang="ts">
	import { goto } from '$app/navigation';
	import DocumentLink from '$lib/components/DocumentLink.svelte';
	import RecentTransactions from '$lib/components/RecentTransactions.svelte';
	import RecordDialog from '$lib/components/RecordDialog.svelte';
	import { formatDate, today } from '$lib/dates';
	import { formatMoney } from '$lib/format';
	import { cellText, isExpense, tables, type Row, type TableType } from '$lib/tables';
	import { Pencil } from 'lucide-svelte';

	let { data } = $props();
	const { company, contacts, contracts, transactions, lookups } = $derived(data);

	const year = today().slice(0, 4);
	const sum = (expense: boolean, thisYear: boolean) =>
		transactions
			.filter((t) => isExpense(t, lookups) === expense && (!thisYear || t.date.startsWith(year)))
			.reduce((total, t) => total + Number(t.value), 0);
	const totals = $derived(
		[
			{ label: 'Pago a esta empresa', year: sum(true, true), all: sum(true, false) },
			{ label: 'Recebido desta empresa', year: sum(false, true), all: sum(false, false) }
		].filter((t) => t.all)
	);

	const details = $derived(
		company
			? tables.company.columns
					.filter((c) => c.key !== 'name' && !c.choices)
					.map((c) => ({ label: c.label, text: cellText(c, company, lookups) }))
					.filter((d) => d.text)
			: []
	);

	let editing = $state.raw<{ type: TableType; row: Row } | null>(null);
</script>

<!-- eslint-disable svelte/no-navigation-without-resolve -->
{#if company}
	<main>
		<header>
			<div>
				<h1>{company.name}</h1>
				{[company.isSupplier && 'Fornecedor', company.isClient && 'Cliente']
					.filter(Boolean)
					.join(' e ')}
			</div>
			<button class="btn" onclick={() => (editing = { type: 'company', row: company })}>
				<Pencil size={18} /> Editar dados
			</button>
		</header>

		{#if totals.length}
			<div class="grid">
				{#each totals as total (total.label)}
					<div class="panel">
						{total.label} em {year}
						<strong class="big">{formatMoney(total.year)}</strong>
						Desde o início: {formatMoney(total.all)}
					</div>
				{/each}
			</div>
		{/if}

		<div class="grid">
			<section class="panel">
				<h2>Contatos</h2>
				<ul>
					{#each contacts as contact (contact.id)}
						<li>
							<span>
								<strong>{contact.name}</strong>
								{#if contact.role}({contact.role}){/if}<br />
								{#if contact.phone}<a href="tel:{contact.phone}">{contact.phone}</a>{/if}
								{#if contact.email}<a href="mailto:{contact.email}">{contact.email}</a>{/if}
							</span>
							<button class="btn" onclick={() => (editing = { type: 'contact', row: contact })}>
								Editar
							</button>
						</li>
					{:else}
						<li>Nenhum contato cadastrado.</li>
					{/each}
				</ul>
				<a class="btn" href="/form/contact">Novo contato</a>
			</section>
			<section class="panel">
				<h2>Contratos</h2>
				<ul>
					{#each contracts as contract (contract.id)}
						<li>
							<span>
								<strong>{lookups.building.get(contract.buildingId)}</strong><br />
								{formatDate(contract.startDate)} até {formatDate(contract.expirationDate) ||
									'sem data'}
								{#if contract.startValue}<br />{formatMoney(contract.startValue)}{/if}
							</span>
							<DocumentLink row={contract} />
							<button class="btn" onclick={() => (editing = { type: 'contract', row: contract })}>
								Editar
							</button>
						</li>
					{:else}
						<li>Nenhum contrato cadastrado.</li>
					{/each}
				</ul>
				<a class="btn" href="/form/contract">Novo contrato</a>
			</section>
			{#if details.length}
				<section class="panel">
					<h2>Dados</h2>
					<dl>
						{#each details as { label, text } (label)}
							<dt>{label}</dt>
							<dd>{text}</dd>
						{/each}
					</dl>
				</section>
			{/if}
		</div>

		<RecentTransactions rows={transactions.slice(0, 10)} />
		{#if transactions.length}
			<a class="btn all" href="/table/transaction?companyId={company.id}">
				Ver todas as transações ({transactions.length})
			</a>
		{/if}
	</main>
{/if}

{#if editing}
	{@const { type, row } = editing}
	<RecordDialog
		{type}
		{row}
		onclose={() => (editing = null)}
		ondelete={type === 'company' ? () => goto('/table/company', { replaceState: true }) : undefined}
	/>
{/if}

<style>
	main {
		display: flex;
		flex-direction: column;
		gap: 1rem;
		max-width: 1100px;
		padding: 1.5rem;
	}
	header {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		align-items: center;
		gap: 0.75rem;
	}
	h1 {
		font-size: 1.6rem;
		overflow-wrap: anywhere;
	}
	h2 {
		font-size: 1.15rem;
	}
	.grid {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(20rem, 100%), 1fr));
		gap: 1rem;
	}
	.panel {
		padding: 1.25rem;
		border: 1px solid var(--border-color-1);
		border-radius: var(--border-radius);
		background: var(--bg-color-2);
	}
	strong {
		color: var(--text-color-2);
	}
	.big {
		display: block;
		font-size: 1.7rem;
	}
	ul {
		margin: 0.5rem 0 1rem;
		padding: 0;
		list-style: none;
	}
	li {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 0.75rem;
		padding: 0.6rem 0;
	}
	li > span {
		min-width: 0;
		overflow-wrap: anywhere;
	}
	li + li {
		border-top: 1px solid var(--border-color-1);
	}
	li a {
		margin-right: 0.75rem;
		color: var(--info-color);
	}
	dt {
		margin-top: 0.6rem;
		font-size: 0.9rem;
	}
	dd {
		color: var(--text-color-2);
		overflow-wrap: anywhere;
	}
	.all {
		align-self: flex-start;
	}
</style>
