<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import type { FormFieldDefinition } from '$lib/types/forms';
	import { choiceOf, tables, type Row, type TableType } from '$lib/tables';
	import { showToast } from '$lib/toast.svelte';
	import { Trash2, X } from 'lucide-svelte';
	import { motion } from '$lib/motion';
	import { untrack } from 'svelte';
	import { fly } from 'svelte/transition';
	import { uploadDocument } from '$lib/documents';
	import DocumentInput from './DocumentInput.svelte';
	import FormInput from './forms/components/FormInput.svelte';

	// Edits one record. Nothing is saved until "Salvar". Mounted only while open.
	let {
		type,
		row,
		onclose,
		ondelete = invalidateAll
	}: {
		type: TableType;
		row: Row;
		onclose: () => void;
		ondelete?: () => Promise<void>; // where to go when the page of this record is gone
	} = $props();

	const config = $derived(tables[type]);
	const columns = $derived(config.columns.filter((c) => !c.readonly));

	let draft = $state<Record<string, any>>(
		untrack(() => ({
			...row,
			...Object.fromEntries(
				columns.filter((c) => c.choices).map((c) => [c.key, choiceOf(c, row)?.label])
			)
		}))
	);
	// The row as it would be saved with the options chosen so far
	const chosen = $derived(
		Object.assign(
			{ ...row },
			...columns.map((c) => c.choices?.find((o) => o.label === draft[c.key])?.set)
		)
	);
	const asked = $derived(columns.filter((c) => !c.when || c.when(chosen)));
	let error = $state('');
	let busy = $state(false);

	const field = (column: (typeof columns)[number]): FormFieldDefinition => ({
		name: `edit-${column.key}`,
		label: column.label,
		type: column.type as FormFieldDefinition['type'],
		choices: column.choices,
		required: column.required,
		size: column.type === 'obs' || column.choices ? 1 : 0.5
	});

	// What the API stores: ids instead of the chosen option, null instead of an empty text
	function stored(value: any) {
		if (value && typeof value === 'object') return value.id;
		return value === '' || value === undefined ? null : value;
	}

	function changes() {
		const changed: Record<string, any> = {};
		for (const column of asked) {
			const { key, type } = column;
			if (column.choices) {
				const option = column.choices.find((c) => c.label === draft[key]);
				if (option && option !== choiceOf(column, row)) Object.assign(changed, option.set);
				continue;
			}
			if (type === 'document') {
				// A new file is only sent when saving
				if (!draft[key] && row[key])
					Object.assign(changed, { documentKey: null, documentName: null });
				continue;
			}
			const [before, after] = [stored(row[key]), stored(draft[key])];
			const same =
				type === 'value' && before !== null && after !== null
					? Number(before) === Number(after)
					: before === after;
			if (!same) changed[key] = after;
		}
		return changed;
	}

	async function run(
		action: () => Promise<{ historyId?: number }>,
		message: string,
		after = invalidateAll
	) {
		if (busy) return;
		busy = true;
		error = '';
		try {
			const { historyId } = await action();
			onclose();
			showToast(message, { historyId });
			await after();
		} catch (e) {
			error = (e as Error).message || 'Não foi possível salvar. Tente de novo.';
		} finally {
			busy = false;
		}
	}

	function save(e: SubmitEvent) {
		e.preventDefault();
		const changed = changes();
		const file = Object.values(draft).find((value) => value instanceof File);
		if (!file && !Object.keys(changed).length) return onclose();
		run(async () => {
			if (file) Object.assign(changed, await uploadDocument(file));
			return config.api.patch(row.id, changed);
		}, 'Alteração salva.');
	}

	const remove = () => run(() => config.api.delete(row.id), 'Registro excluído.', ondelete);
</script>

<dialog
	{@attach (node) => node.showModal()}
	oncancel={(e) => {
		// Esc: let the parent remove it, so it leaves with the same animation as the buttons
		e.preventDefault();
		onclose();
	}}
	aria-labelledby="record-title"
	transition:fly|global={{ y: 24, ...motion(180) }}
>
	<form onsubmit={save}>
		<header>
			<h2 id="record-title">Editar {config.singular}</h2>
			<button type="button" class="close" onclick={onclose} aria-label="Fechar">
				<X size={24} />
			</button>
		</header>
		<div class="fields">
			{#each asked as column (column.key)}
				{#if column.type === 'document'}
					<DocumentInput {row} label={column.label} bind:value={draft[column.key]} />
				{:else}
					<FormInput field={field(column)} bind:value={draft[column.key]} />
				{/if}
			{/each}
		</div>
		{#if row.companyId}
			<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -->
			<a class="company" href="/company/{row.companyId}" onclick={onclose}>Ver ficha da empresa</a>
		{/if}
		{#if error}<p class="error" role="alert">{error}</p>{/if}
		<footer>
			<button type="button" class="btn btn-danger" disabled={busy} onclick={remove}>
				<Trash2 size={18} /> Excluir
			</button>
			<span></span>
			<button type="button" class="btn" onclick={onclose}>Cancelar</button>
			<button class="btn btn-primary" disabled={busy}>{busy ? 'Salvando...' : 'Salvar'}</button>
		</footer>
	</form>
</dialog>

<style>
	dialog {
		width: min(760px, calc(100vw - 1rem));
		max-height: calc(100dvh - 1rem);
		margin: auto;
		padding: 0;
		overflow: auto;
		border: 1px solid var(--border-color-2);
		border-radius: var(--border-radius);
		background: var(--bg-color-2);
		color: var(--text-color-1);
	}
	dialog::backdrop {
		background: rgba(0, 0, 0, 0.5);
		animation: fade-in 0.18s;
	}
	form {
		padding: 1.25rem 1.5rem;
	}
	header {
		display: flex;
		justify-content: space-between;
		align-items: center;
		margin-bottom: 1rem;
	}
	.close {
		display: flex;
		align-items: center;
		justify-content: center;
		width: 44px;
		height: 44px;
		border: none;
	}
	.fields {
		display: flex;
		flex-wrap: wrap;
		gap: 1rem;
		container-type: inline-size;
	}
	.company {
		display: inline-block;
		margin-top: 1rem;
		color: var(--info-color);
	}
	.error {
		padding: 0.75rem;
		border-radius: 0.375rem;
		background: var(--bg-color-error-panel);
		color: var(--text-color-error-panel);
	}
	footer {
		display: flex;
		flex-wrap: wrap;
		gap: 0.75rem;
		margin-top: 1.5rem;
	}
	footer span {
		flex: 1;
	}
</style>
