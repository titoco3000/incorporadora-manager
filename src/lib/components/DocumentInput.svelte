<script lang="ts">
	import { checkDocument } from '$lib/documents';
	import type { Row } from '$lib/tables';
	import { FileUp, Trash2 } from 'lucide-svelte';
	import DocumentLink from './DocumentLink.svelte';

	// The PDF of a contract in the edit form: what is saved (its name), a new file, or null.
	let { row, label, value = $bindable() }: { row: Row; label: string; value: unknown } = $props();

	let error = $state('');

	function choose(input: HTMLInputElement) {
		const file = input.files?.[0];
		input.value = '';
		if (!file) return;
		error = '';
		try {
			checkDocument(file);
			value = file;
		} catch (e) {
			error = (e as Error).message;
		}
	}
</script>

<div class="document" role="group" aria-label={label}>
	<span class="label">{label}</span>
	<div class="line">
		{#if value instanceof File}
			<span class="name">{value.name} (será enviado ao salvar)</span>
		{:else if value}
			<DocumentLink {row} />
			<span class="name">{value}</span>
		{:else}
			<span class="name">Nenhum PDF anexado</span>
		{/if}
		<label class="btn">
			<FileUp size={18} />
			{value ? 'Trocar PDF' : 'Anexar PDF'}
			<input type="file" accept=".pdf,application/pdf" onchange={(e) => choose(e.currentTarget)} />
		</label>
		{#if value}
			<button type="button" class="btn" onclick={() => (value = null)}>
				<Trash2 size={18} /> Retirar
			</button>
		{/if}
	</div>
	{#if error}<p role="alert">{error}</p>{/if}
</div>

<style>
	.document {
		display: flex;
		flex-direction: column;
		flex: 1 1 100%;
		gap: 0.5rem;
		min-width: 0;
	}
	.label {
		font-weight: 500;
	}
	.line {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5rem 0.75rem;
	}
	.name {
		flex: 1 1 10rem;
		min-width: 0;
		overflow-wrap: anywhere;
	}
	label {
		position: relative;
		cursor: pointer;
	}
	label:focus-within {
		outline: 2px solid var(--focus-color);
		outline-offset: 2px;
	}
	input {
		position: absolute;
		width: 1px;
		height: 1px;
		opacity: 0;
	}
	p {
		margin: 0;
		color: var(--danger-color);
	}
</style>
