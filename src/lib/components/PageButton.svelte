<script lang="ts">
	import type { Component, ComponentType, Snippet } from 'svelte';
	import { page } from '$app/state';

	let {
		href,
		icon: Icon,
		match = [],
		onclick,
		children
	}: {
		href: string;
		icon: Component<any> | ComponentType;
		match?: string[]; // other addresses that belong to this item
		onclick?: (e: MouseEvent) => void;
		children: Snippet;
	} = $props();

	const path = $derived(page.url.pathname);
	const current = $derived(path === href || match.some((m) => path.startsWith(m)));
</script>

<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -->
<a {href} {onclick} aria-current={current ? 'page' : undefined}>
	<Icon size={22} />
	{@render children()}
</a>

<style>
	a {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		min-height: 46px;
		padding: 0.5rem 0.75rem;
		border-radius: 0.375rem;
		text-decoration: none;
	}
	a:hover {
		background: var(--bg-color-4);
	}
	a[aria-current] {
		background: var(--bg-color-4);
		color: var(--text-color-2);
		font-weight: 700;
	}
</style>
