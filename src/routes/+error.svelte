<script lang="ts">
	import { page } from '$app/state';
</script>

<main>
	<h1>{page.status === 404 ? 'Página não encontrada' : 'Algo deu errado'}</h1>
	<p>
		{page.status === 404
			? 'O endereço não existe ou o registro foi excluído.'
			: 'Não foi possível abrir esta página. Tente de novo em alguns instantes.'}
	</p>
	<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -->
	<a class="btn btn-primary" href="/">Ir para o Início</a>
</main>

<style>
	main {
		padding: 1.5rem;
	}
	h1 {
		font-size: 1.6rem;
	}
</style>
