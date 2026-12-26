<script lang="ts" generics="T extends Record<string, any>">
	import { invalidateAll } from '$app/navigation';
	import { showToast } from '$lib/toast.svelte';
	import type { FormFieldDefinition } from '$lib/types/forms';
	import FormInput from './FormInput.svelte';

	let {
		fields,
		label,
		post,
		data = $bindable({} as T),
		describe,
		onClear
	}: {
		fields: FormFieldDefinition[];
		label: string;
		post: (data: any) => Promise<any>;
		data?: T;
		describe?: (saved: any, data: T) => string; // message shown after saving
		onClear?: () => void;
	} = $props();

	const asked = $derived(fields.filter((f) => !f.when || f.when(data)));

	let form: HTMLFormElement;
	let saving = $state(false);
	let error = $state('');

	async function handleSubmit(e: SubmitEvent) {
		e.preventDefault();
		if (saving) return;
		saving = true;
		error = '';

		try {
			const payload: Record<string, any> = {};
			for (const field of asked) {
				const raw = data[field.name];
				const value = raw && typeof raw === 'object' && 'id' in raw ? raw.id : raw;
				if (field.choices) {
					Object.assign(payload, field.choices.find((c) => c.label === value)?.set);
				} else if (value) payload[field.postKey || field.name] = value;
			}

			const saved = await post(payload);
			showToast(describe?.(saved, data) ?? `"${saved.name ?? label}" salvo.`, {
				historyId: saved.historyId
			});
			data = {} as T;
			onClear?.();
			// Ready for the next one. Not on phones: the keyboard would cover the confirmation.
			if (matchMedia('(pointer: fine)').matches) form.querySelector('input')?.focus();
			await invalidateAll();
		} catch (err) {
			error = (err as Error).message || 'Não foi possível salvar. Tente de novo.';
		} finally {
			saving = false;
		}
	}
</script>

<form bind:this={form} onsubmit={handleSubmit}>
	<h1 class="form-title">{label}</h1>
	<div class="form-fields">
		{#each asked as field (field.name)}
			<FormInput {field} bind:value={data[field.name as keyof T]} />
		{/each}
	</div>

	{#if error}
		<p class="error" role="alert">{error}</p>
	{/if}

	<div class="form-actions">
		<button type="submit" class="btn btn-primary" disabled={saving}>
			{saving ? 'Salvando...' : 'Salvar'}
		</button>
	</div>
</form>

<style>
	form {
		width: 100%;
		padding: 1.5rem;
		background-color: var(--bg-color-2);
		border: 1px solid var(--border-color-1);
		border-radius: 0.5rem;
		box-shadow: 0 1px 3px 0 rgba(0, 0, 0, 0.1);
	}

	.form-title {
		font-size: 1.5rem;
		font-weight: 600;
		margin: 0 0 1.5rem 0;
	}

	.form-fields {
		display: flex;
		flex-wrap: wrap;
		gap: 1rem;
		margin-bottom: 1.5rem;
		align-items: flex-start;
		container-type: inline-size;
	}

	.form-actions {
		display: flex;
		justify-content: flex-end;
		gap: 0.75rem;
		padding-top: 1rem;
		border-top: 1px solid var(--border-color-1);
	}

	.error {
		padding: 0.75rem;
		border-radius: 0.375rem;
		margin-bottom: 1rem;
		background-color: var(--bg-color-error-panel);
		color: var(--text-color-error-panel);
	}
</style>
