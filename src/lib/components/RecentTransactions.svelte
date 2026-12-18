<script lang="ts">
	import { formatDate } from '$lib/dates';
	import { formatMoney } from '$lib/format';
	import { emptyLookups, isExpense, loadLookups, type Row } from '$lib/tables';
	import RecordDialog from './RecordDialog.svelte';

	let { rows }: { rows: Row[] } = $props();

	let lookups = $state.raw(emptyLookups());
	$effect(() => {
		void rows;
		loadLookups()
			.then((l) => (lookups = l))
			.catch((e) => console.error('Error loading names:', e));
	});

	let editing = $state.raw<Row | null>(null);
</script>

<section>
	<h2>Últimos lançamentos</h2>
	{#if rows.length}
		<p>Clique em um lançamento para corrigir.</p>
		<ul>
			{#each rows as row (row.id)}
				<li>
					<button onclick={() => (editing = row)}>
						<span>{formatDate(row.date)}</span>
						<strong>{lookups.company.get(row.companyId)}</strong>
						<span>{lookups.transactionType.get(row.transactionTypeId)}</span>
						<span class="value">
							{isExpense(row, lookups) ? 'Despesa' : 'Entrada'}
							<strong>{formatMoney(row.value)}</strong>
						</span>
					</button>
				</li>
			{/each}
		</ul>
	{:else}
		<p>Nenhum lançamento ainda.</p>
	{/if}
</section>

{#if editing}
	<RecordDialog type="transaction" row={editing} onclose={() => (editing = null)} />
{/if}

<style>
	section {
		margin-top: 2rem;
	}
	h2 {
		font-size: 1.2rem;
	}
	p {
		margin: 0.25rem 0 0.75rem;
	}
	ul {
		padding: 0;
		list-style: none;
		border: 1px solid var(--border-color-1);
		border-radius: var(--border-radius);
		background: var(--bg-color-2);
		overflow: hidden;
	}
	li + li {
		border-top: 1px solid var(--border-color-1);
	}
	button {
		display: grid;
		grid-template-columns: 7rem 1.5fr 1fr auto;
		align-items: center;
		gap: 0.25rem 1rem;
		width: 100%;
		min-height: 48px;
		padding: 0.5rem 1rem;
		border: none;
		text-align: left;
	}
	button:hover {
		background: var(--bg-color-4);
	}
	button:focus-visible {
		outline-offset: -2px;
	}
	strong {
		color: var(--text-color-2);
	}
	.value {
		text-align: right;
		font-variant-numeric: tabular-nums;
	}
	@media (max-width: 700px) {
		button {
			grid-template-columns: 1fr auto;
		}
	}
</style>
