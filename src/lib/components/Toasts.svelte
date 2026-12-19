<script lang="ts">
	import { dismiss, toasts, undo } from '$lib/toast.svelte';
	import { motion } from '$lib/motion';
	import { flip } from 'svelte/animate';
	import { fly } from 'svelte/transition';
	import { CircleAlert, CircleCheck, Undo2, X } from 'lucide-svelte';
</script>

<div class="toasts" role="status" aria-live="polite">
	{#each toasts as toast (toast.id)}
		<div
			class="toast {toast.type}"
			transition:fly={{ y: 40, ...motion(250) }}
			animate:flip={motion()}
		>
			{#if toast.type === 'error'}<CircleAlert size={24} />{:else}<CircleCheck size={24} />{/if}
			<span>{toast.message}</span>
			{#if toast.historyId}
				<button class="btn" onclick={() => undo(toast)}><Undo2 size={18} /> Desfazer</button>
			{/if}
			<button class="close" onclick={() => dismiss(toast.id)} aria-label="Fechar aviso">
				<X size={20} />
			</button>
		</div>
	{/each}
</div>

<style>
	.toasts {
		position: fixed;
		bottom: 1.5rem;
		left: 50%;
		transform: translateX(-50%);
		z-index: 1000;
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
		width: max-content;
		max-width: calc(100vw - 2rem);
	}
	.toast {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		padding: 0.6rem 0.75rem 0.6rem 1rem;
		border: 1px solid var(--border-color-2);
		border-radius: var(--border-radius);
		background: var(--bg-color-success-panel);
		color: var(--text-color-2);
		box-shadow: 0 6px 24px rgba(0, 0, 0, 0.25);
	}
	.toast.error {
		background: var(--bg-color-error-panel);
	}
	.toast > :global(svg) {
		flex-shrink: 0;
	}
	.close {
		display: flex;
		align-items: center;
		justify-content: center;
		width: 44px;
		height: 44px;
		border: none;
	}
</style>
