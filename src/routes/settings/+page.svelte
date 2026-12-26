<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import { page } from '$app/state';
	import { request } from '$lib/api';
	import { ChevronRight, CircleDollarSign, LogOut, Shield, Tags } from 'lucide-svelte';

	// Both are applied before the first paint by the script in app.html
	const root = document.documentElement;
	let theme = $state(root.dataset.theme ?? '');
	let textSize = $state(root.dataset.textSize ?? '');

	function save(key: 'theme' | 'textSize', value: string) {
		if (value) root.dataset[key] = value;
		else delete root.dataset[key];
		try {
			if (value) localStorage.setItem(key, value);
			else localStorage.removeItem(key);
		} catch {
			/* storage blocked: the choice lasts until reload */
		}
	}

	const links = [
		{
			href: '/table/transaction-type',
			icon: Tags,
			label: 'Tipos de transação',
			text: 'As categorias das despesas e entradas'
		},
		{
			href: '/users',
			icon: Shield,
			label: 'Usuários e acesso',
			text: 'Quem pode entrar no sistema'
		},
		{
			href: '/ai-cost',
			icon: CircleDollarSign,
			label: 'Custo da IA',
			text: 'Quanto custou ler as planilhas e os contratos importados'
		}
	];

	async function logout() {
		await request('/api/auth/logout', 'POST');
		await invalidateAll();
	}
</script>

<main>
	<h1>Configurações</h1>

	<ul>
		{#each links as { href, icon: Icon, label, text } (href)}
			<li>
				<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -->
				<a {href}>
					<Icon size={24} />
					<span><strong>{label}</strong><br />{text}</span>
					<ChevronRight size={20} />
				</a>
			</li>
		{/each}
	</ul>

	<fieldset>
		<legend>Tamanho do texto</legend>
		{#each [['', 'Normal'], ['large', 'Grande'], ['larger', 'Muito grande']] as [value, label] (value)}
			<label>
				<input
					type="radio"
					name="textSize"
					{value}
					bind:group={textSize}
					onchange={() => save('textSize', value)}
				/>
				{label}
			</label>
		{/each}
	</fieldset>

	<fieldset>
		<legend>Cores</legend>
		{#each [['', 'Igual ao computador'], ['light', 'Claro'], ['dark', 'Escuro']] as [value, label] (value)}
			<label>
				<input
					type="radio"
					name="theme"
					{value}
					bind:group={theme}
					onchange={() => save('theme', value)}
				/>
				{label}
			</label>
		{/each}
	</fieldset>

	<div class="account">
		<span>Você entrou como <strong>{page.data.user?.email}</strong></span>
		<button class="btn" onclick={logout}><LogOut size={20} /> Sair</button>
	</div>
</main>

<style>
	main {
		display: flex;
		flex-direction: column;
		gap: 1.5rem;
		max-width: 700px;
		padding: 1.5rem;
	}
	h1 {
		font-size: 1.6rem;
	}
	ul {
		padding: 0;
		list-style: none;
		overflow: hidden;
	}
	ul,
	fieldset,
	.account {
		border: 1px solid var(--border-color-1);
		border-radius: var(--border-radius);
		background: var(--bg-color-2);
	}
	li + li {
		border-top: 1px solid var(--border-color-1);
	}
	li a {
		display: flex;
		align-items: center;
		gap: 1rem;
		padding: 0.9rem 1.25rem;
		text-decoration: none;
	}
	li a:hover {
		background: var(--bg-color-4);
	}
	li span {
		flex: 1;
	}
	strong {
		color: var(--text-color-2);
		overflow-wrap: anywhere;
	}
	fieldset,
	.account {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5rem 1.5rem;
		padding: 0.75rem 1.25rem;
	}
	legend {
		padding: 0 0.4rem;
		color: var(--text-color-2);
		font-weight: 600;
	}
	label {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		min-height: 44px;
		cursor: pointer;
	}
	input {
		width: 1.2rem;
		height: 1.2rem;
	}
	.account {
		justify-content: space-between;
	}
</style>
