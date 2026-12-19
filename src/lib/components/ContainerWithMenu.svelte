<script lang="ts">
	import { afterNavigate, beforeNavigate } from '$app/navigation';
	import { page } from '$app/state';
	import { backFrom, clearTrail, recordStep } from '$lib/trail.svelte';
	import { ArrowLeft, Menu, PanelLeftClose } from 'lucide-svelte';
	import { onDestroy, type Snippet } from 'svelte';
	import { MediaQuery } from 'svelte/reactivity';
	import { fade, fly, slide } from 'svelte/transition';
	import { motion } from '$lib/motion';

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

	// Pushes the page aside on wide screens, comes over it on phones
	const slideMenu = (node: HTMLElement) =>
		narrow.current
			? fly(node, { x: '-100%', opacity: 1, ...motion(250) })
			: slide(node, { axis: 'x', ...motion(250) });

	// --- Way back ---
	const back = $derived(backFrom(page.url.pathname));
	let leaving: URL | null = null;

	beforeNavigate(({ from, type }) => {
		// The address bar has the filters chosen on the page, `from` may not. With the browser's
		// own back and forward buttons the address has already changed.
		leaving = type === 'popstate' ? (from?.url ?? null) : new URL(location.href);
	});

	let content: HTMLElement;

	afterNavigate(({ from, to }) => {
		// Only movement, no fading and no View Transitions: the screen must never go blank
		if (from?.url && from.url.pathname !== to?.url?.pathname) {
			const { duration } = motion(180);
			content.animate([{ transform: 'translateY(10px)' }, {}], { duration, easing: 'ease-out' });
		}
		drawer = false;
		if (leaving && to?.url) recordStep(leaving, to.url);
		leaving = null;
	});

	onDestroy(clearTrail); // logged out
</script>

<svelte:window onkeydown={(e) => e.key === 'Escape' && (drawer = false)} />

<div class="container">
	{#if visible}
		{#if narrow.current}
			<button
				class="backdrop"
				onclick={() => toggle(false)}
				aria-label="Fechar menu"
				transition:fade={motion(250)}
			></button>
		{/if}
		<aside class:drawer={narrow.current} transition:slideMenu>
			<div class="menu">
				{@render title()}
				{@render menu()}
				<button class="hide" onclick={() => toggle(false)}>
					<PanelLeftClose size={20} />
					{narrow.current ? 'Fechar menu' : 'Esconder menu'}
				</button>
			</div>
		</aside>
	{/if}
	<div class="content">
		{#if !visible || narrow.current || back}
			<div class="topbar" transition:slide={motion()}>
				{#if !visible || narrow.current}
					<button class="btn" onclick={() => toggle(true)}><Menu size={22} /> Menu</button>
				{/if}
				{#if back}
					<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -->
					<a class="btn back" href={back.href}>
						<ArrowLeft size={22} /> <span>Voltar para {back.label}</span>
					</a>
				{:else}
					<span>Costa Leste</span>
				{/if}
			</div>
		{/if}
		<div class="scroll" bind:this={content}>{@render children?.()}</div>
	</div>
</div>

<style>
	.container {
		display: flex;
		width: 100%;
		height: 100dvh;
	}
	aside {
		flex-shrink: 0;
		width: 15.5rem;
		overflow: hidden;
		border-right: 1px solid var(--border-color-1);
		background: var(--bg-color);
	}
	/* Keeps its width while the outside shrinks, so the text does not wrap on the way */
	.menu {
		display: flex;
		flex-direction: column;
		width: 15.5rem;
		height: 100%;
		padding: 1.25rem 0.75rem 0.75rem;
		overflow: auto;
	}
	.drawer .menu {
		width: 100%;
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
		overflow: clip;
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
	.back {
		min-width: 0;
	}
	.back span {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.topbar > .btn :global(svg) {
		flex-shrink: 0;
	}
	.scroll {
		/* Absolutely positioned descendants scroll here, instead of stretching the document */
		position: relative;
		flex: 1;
		min-height: 0;
		overflow: auto;
	}
</style>
