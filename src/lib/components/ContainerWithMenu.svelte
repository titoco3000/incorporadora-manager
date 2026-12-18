<script lang="ts">
	import { afterNavigate } from '$app/navigation';
	import { Menu, PanelLeftClose } from 'lucide-svelte';
	import type { Snippet } from 'svelte';
	import { MediaQuery } from 'svelte/reactivity';

	// Side menu. On wide screens it stays open until hidden; on phones it opens over the page
	// and closes after each choice.
	let { title, menu, children }: { title: Snippet; menu: Snippet; children?: Snippet } = $props();

	const narrow = new MediaQuery('max-width: 900px');
	let hidden = $state(false);
	let drawer = $state(false);
	const visible = $derived(narrow.current ? drawer : !hidden);

	function toggle(open: boolean) {
		if (narrow.current) drawer = open;
		else hidden = !open;
	}

	afterNavigate(() => {
		drawer = false;
	});
</script>

<svelte:window onkeydown={(e) => e.key === 'Escape' && (drawer = false)} />

<div class="container">
	{#if visible}
		{#if narrow.current}
			<button class="backdrop" onclick={() => toggle(false)} aria-label="Fechar menu"></button>
		{/if}
		<aside class:drawer={narrow.current}>
			{@render title()}
			{@render menu()}
			<button class="hide" onclick={() => toggle(false)}>
				<PanelLeftClose size={20} />
				{narrow.current ? 'Fechar menu' : 'Esconder menu'}
			</button>
		</aside>
	{/if}
	<div class="content">
		{#if !visible || narrow.current}
			<div class="topbar">
				<button class="btn" onclick={() => toggle(true)}><Menu size={22} /> Menu</button>
				<span>Costa Leste</span>
			</div>
		{/if}
		<div class="scroll">{@render children?.()}</div>
	</div>
</div>

<style>
	.container {
		display: flex;
		width: 100%;
		height: 100dvh;
	}
	aside {
		display: flex;
		flex-direction: column;
		flex-shrink: 0;
		width: 15.5rem;
		padding: 1.25rem 0.75rem 0.75rem;
		overflow: auto;
		border-right: 1px solid var(--border-color-1);
		background: var(--bg-color);
	}
	.drawer {
		position: fixed;
		inset: 0 auto 0 0;
		z-index: 100;
		width: min(19rem, 85vw);
		box-shadow: 0 0 32px rgba(0, 0, 0, 0.4);
	}
	.backdrop {
		position: fixed;
		inset: 0;
		z-index: 99;
		border: none;
		background: rgba(0, 0, 0, 0.5);
	}
	.hide {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		min-height: 44px;
		margin-top: auto;
		padding: 0.5rem 0.75rem;
		border: none;
		border-radius: 0.375rem;
		text-align: left;
	}
	.hide:hover {
		background: var(--bg-color-4);
	}
	.content {
		display: flex;
		flex: 1;
		flex-direction: column;
		min-width: 0;
	}
	.topbar {
		display: flex;
		align-items: center;
		gap: 1rem;
		padding: 0.5rem 1rem;
		border-bottom: 1px solid var(--border-color-1);
		color: var(--text-color-2);
		font-weight: 600;
	}
	.scroll {
		flex: 1;
		min-height: 0;
		overflow: auto;
	}
</style>
