<script lang="ts">
	import { api } from '$lib/api';
	import { page } from '$app/state';
	import { formatDate } from '$lib/dates';
	import { Plus } from 'lucide-svelte';
	import type { WhitelistEntry } from '$lib/types/api';

	type Person = Awaited<ReturnType<typeof api.users.get>>[number];

	let users = $state<Person[]>([]);
	let invites = $state<WhitelistEntry[]>([]);
	let newEmail = $state('');
	let error = $state('');
	let loading = $state(true);
	let busy = $state(false);

	const active = $derived(users.filter((u) => !u.disabledAt));
	const removed = $derived(users.filter((u) => u.disabledAt));
	const me = $derived(page.data.user?.userId);

	async function load() {
		[users, invites] = await Promise.all([api.users.get(), api.whitelist.get()]);
	}

	async function run(action: () => Promise<unknown>) {
		if (busy) return;
		busy = true;
		error = '';
		try {
			await action();
			await load();
		} catch (e) {
			error = (e as Error).message || 'Não foi possível concluir. Tente de novo.';
		} finally {
			busy = false;
			loading = false;
		}
	}

	run(async () => {});

	function invite(e: SubmitEvent) {
		e.preventDefault();
		run(async () => {
			await api.whitelist.post({ email: newEmail.trim() });
			newEmail = '';
		});
	}

	function removeAccess(person: Person) {
		if (confirm(`Remover o acesso de ${person.email}? A pessoa sai do sistema na hora.`)) {
			run(() => api.users.setDisabled(person.id, true));
		}
	}
</script>

<main>
	<h1>Usuários e acesso</h1>
	<p>Todas as pessoas abaixo podem ver e alterar os dados do sistema.</p>

	{#if error}
		<p class="error" role="alert">{error}</p>
	{/if}

	{#if loading}
		<p>Carregando...</p>
	{:else}
		<section>
			<h2>Têm acesso ({active.length})</h2>
			<ul>
				{#each active as person (person.id)}
					<li>
						<div>
							<strong>{person.name || person.email}</strong>
							{#if person.id === me}(você){/if}
							<small>Desde {formatDate(String(person.createdAt))}</small>
						</div>
						{#if person.id !== me}
							<button class="btn btn-danger" disabled={busy} onclick={() => removeAccess(person)}>
								Remover acesso
							</button>
						{/if}
					</li>
				{/each}
			</ul>
		</section>

		<section>
			<h2>Convidar pessoa</h2>
			<p>Depois do convite, a pessoa entra no site e escolhe "Primeiro acesso".</p>
			<form onsubmit={invite}>
				<input
					type="email"
					bind:value={newEmail}
					placeholder="email@exemplo.com"
					aria-label="Email da pessoa"
					required
				/>
				<button class="btn btn-primary" disabled={busy}><Plus size={20} /> Convidar</button>
			</form>
			{#if invites.length}
				<h3>Convites ainda não usados</h3>
				<ul>
					{#each invites as entry (entry.id)}
						<li>
							<div>
								<strong>{entry.email}</strong>
								<small>Convite de {formatDate(String(entry.createdAt))}</small>
							</div>
							<button
								class="btn"
								disabled={busy}
								onclick={() => run(() => api.whitelist.delete(entry.id))}
							>
								Cancelar convite
							</button>
						</li>
					{/each}
				</ul>
			{/if}
		</section>

		{#if removed.length}
			<section>
				<h2>Acesso removido</h2>
				<ul>
					{#each removed as person (person.id)}
						<li>
							<div>
								<strong>{person.name || person.email}</strong>
								<small>Removido em {formatDate(String(person.disabledAt))}</small>
							</div>
							<button
								class="btn"
								disabled={busy}
								onclick={() => run(() => api.users.setDisabled(person.id, false))}
							>
								Devolver acesso
							</button>
						</li>
					{/each}
				</ul>
			</section>
		{/if}
	{/if}
</main>

<style>
	main {
		max-width: 800px;
		padding: 2rem;
	}
	section {
		margin-top: 2rem;
	}
	h2 {
		font-size: 1.2rem;
		margin-bottom: 0.75rem;
	}
	h3 {
		font-size: 1rem;
		margin: 1.25rem 0 0.75rem;
	}
	ul {
		list-style: none;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
	}
	li {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		align-items: center;
		gap: 0.75rem;
		padding: 0.75rem 1rem;
		border: 1px solid var(--border-color-1);
		border-radius: var(--border-radius);
		background: var(--bg-color-2);
	}
	li > div {
		overflow-wrap: anywhere;
	}
	strong {
		color: var(--text-color-2);
	}
	small {
		display: block;
		font-size: 0.9rem;
	}
	form {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
	}
	form input {
		flex: 1;
		min-width: 14rem;
		min-height: 44px;
		padding: 0.5rem 0.75rem;
		border: 1px solid var(--border-color-2);
		border-radius: 0.375rem;
		background: var(--bg-color-3);
	}
	.error {
		padding: 0.75rem;
		border-radius: 0.375rem;
		background: var(--bg-color-error-panel);
		color: var(--text-color-error-panel);
	}
</style>
