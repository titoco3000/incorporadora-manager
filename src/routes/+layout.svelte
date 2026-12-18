<script lang="ts">
	import { onNavigate } from '$app/navigation';
	import { page } from '$app/stores';
	import { prefersReducedMotion } from 'svelte/motion';
	import '../app.css';
	import favicon from '$lib/assets/favicon.svg';
	import ContainerWithNavbar from '$lib/components/ContainerWithNavbar.svelte';
	import Toasts from '$lib/components/Toasts.svelte';
	import LoginScreen from '$lib/components/LoginScreen.svelte';

	let { children, data } = $props();

	// Soft change from one page to the next, where the browser supports it
	onNavigate((navigation) => {
		const { from, to } = navigation;
		if (!document.startViewTransition || prefersReducedMotion.current) return;
		if (from?.url.pathname === to?.url.pathname) return;
		return new Promise((resolve) => {
			document.startViewTransition(async () => {
				resolve();
				await navigation.complete;
			});
		});
	});

	const userAuthenticated = $derived(data.user != null);
	const isRegisterRoute = $derived(($page.route.id as string) === '/register');
	const isConfirmPasswordRoute = $derived(($page.route.id as string) === '/confirm-password');
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
</svelte:head>

<main>
	{#if userAuthenticated}
		<ContainerWithNavbar>
			{@render children()}
		</ContainerWithNavbar>
	{:else if isRegisterRoute || isConfirmPasswordRoute}
		{@render children()}
	{:else}
		<LoginScreen />
	{/if}
</main>
<Toasts />

<style>
	main {
		width: 100%;
		height: 100dvh;
		display: flex;
		flex-direction: column;
	}
</style>
