<script lang="ts">
	import { api } from '$lib/api';
	import { formatDate } from '$lib/dates';

	const loading = api.import.cost();

	const dollars = (value: number) =>
		value.toLocaleString('pt-BR', { style: 'currency', currency: 'USD' });
	const files = (n: number) => `${n} ${n === 1 ? 'planilha' : 'planilhas'}`;
	const monthName = (month: string) =>
		new Date(`${month}-15T12:00`).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
	const now = new Date();
	const thisMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
</script>

<main>
	<h1>Custo da IA</h1>
	{#await loading}
		<p>Carregando...</p>
	{:then { months, readings }}
		{@const current = months.find((m) => m.month === thisMonth)}
		<div class="total">
			<span>Este mês</span>
			<strong>{dollars(current?.cost ?? 0)}</strong>
			<span>{files(current?.files ?? 0)}</span>
		</div>

		{#if readings.length}
			<h2>Por mês</h2>
			<ul>
				{#each months as { month, cost, files: n } (month)}
					<li>
						<span><b>{monthName(month)}</b><br />{files(n)}</span>
						<strong>{dollars(cost)}</strong>
					</li>
				{/each}
			</ul>

			<h2>Últimas planilhas lidas</h2>
			<ul>
				{#each readings as { id, fileName, person, date, calls, cost } (id)}
					<li>
						<span>
							<b>{fileName}</b><br />
							{formatDate(date.slice(0, 10))} às {date.slice(11, 16)} · {person ??
								'Usuário removido'} ·
							{calls === 1 ? '1 chamada' : `${calls} chamadas`}
						</span>
						<strong>{dollars(cost)}</strong>
					</li>
				{/each}
			</ul>
		{:else}
			<p>Nenhuma planilha foi lida desde que o custo começou a ser anotado.</p>
		{/if}

		<p class="about">
			Cada leitura custa, mesmo que você cancele ou não importe. O valor é calculado com o consumo
			que a AWS informa e o preço de tabela, sem impostos. O valor final é o da conta da AWS.
		</p>
	{:catch error}
		<p class="error" role="alert">{error.message}</p>
	{/await}
</main>

<style>
	main {
		display: flex;
		flex-direction: column;
		gap: 1rem;
		width: 100%;
		max-width: 700px;
		padding: 1.5rem;
	}
	h2 {
		margin-top: 0.5rem;
		font-size: 1.2rem;
	}
	.total,
	ul {
		border: 1px solid var(--border-color-1);
		border-radius: var(--border-radius);
		background: var(--bg-color-2);
	}
	.total {
		display: flex;
		flex-direction: column;
		gap: 0.25rem;
		padding: 1.25rem;
	}
	.total strong {
		font-size: 2rem;
		color: var(--text-color-2);
	}
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		padding: 0.75rem 1rem;
	}
	li + li {
		border-top: 1px solid var(--border-color-1);
	}
	li span {
		min-width: 0;
		overflow-wrap: anywhere;
	}
	li strong {
		white-space: nowrap;
		font-variant-numeric: tabular-nums;
	}
	b {
		color: var(--text-color-2);
	}
	.error {
		color: var(--error-text-color-1);
	}
</style>
