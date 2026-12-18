<script lang="ts" generics="T extends Record<string, any>">
	import DynamicallyReloadedBlock from '$lib/components/DynamicallyReloadedBlock.svelte';
	import type { FormFieldDefinition } from '$lib/types/forms';
	import FormInput from './FormInput.svelte';

	let {
		fields,
		label = 'Form',
		post,
		data = $bindable(),
		onClear
	} = $props<{
		fields: FormFieldDefinition[];
		label?: string;
		post: (data: T) => Promise<any>;
		data?: object;
		onClear?: () => void;
	}>();

	// Initialize data if it wasn't provided by the parent
	if (!data) data = {} as T;

	let isLoading = $state(false);
	let feedback = $state<{ message: string; type: 'success' | 'error' } | null>(null);

	async function handleSubmit(e: SubmitEvent) {
		e.preventDefault();
		isLoading = true;
		feedback = null;

		try {
			const payload: Record<string, any> = {};

			fields.forEach((field: FormFieldDefinition) => {
				const rawValue = data[field.name];
				const value =
					rawValue && typeof rawValue === 'object' && 'id' in rawValue ? rawValue.id : rawValue;
				if (field.type === 'bool') {
					// Always sent: unchecked means false, not "use the default"
					payload[field.postKey || field.name] = !!value;
				} else if (value) {
					payload[field.postKey || field.name] = value;
				}
			});

			await post(payload as T);

			feedback = { message: 'Sucesso!', type: 'success' };
			data = {} as T;
			if (onClear) {
				onClear();
			}
		} catch (err) {
			feedback = {
				message: err instanceof Error ? err.message : 'An unexpected error occurred.',
				type: 'error'
			};
		} finally {
			isLoading = false;
		}
	}
</script>

<form onsubmit={handleSubmit}>
	<DynamicallyReloadedBlock loading={false}>
		<h2 class="form-title">{label}</h2>

		<div class="form-fields">
			{#each fields as field}
				<FormInput {field} bind:value={data[field.name]} />
			{/each}
		</div>

		{#if feedback}
			<p class="feedback {feedback.type}">
				{feedback.message}
			</p>
		{/if}

		<div class="form-actions">
			<button type="submit" class="submit-button"> Submit </button>
		</div>
	</DynamicallyReloadedBlock>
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
		border-top: 1px solid;
	}

	.submit-button {
		padding: 0.625rem 1.25rem;
		font-size: 0.875rem;
		font-weight: 500;
		color: #ffffff;
		background-color: #3b82f6;
		border: none;
		border-radius: 0.375rem;
		cursor: pointer;
		transition: background-color 0.15s ease-in-out;
	}

	.submit-button:hover {
		background-color: #2563eb;
	}

	.submit-button:active {
		background-color: #1d4ed8;
	}

	.feedback {
		padding: 0.75rem;
		border-radius: 0.375rem;
		margin-bottom: 1rem;
		font-size: 0.875rem;
	}

	.feedback.success {
		background-color: var(--bg-color-success-panel);
	}

	.feedback.error {
		background-color: var(--bg-color-error-panel);
		color: var(--text-color-error-panel);
	}

	.submit-button:disabled {
		opacity: 0.7;
		cursor: not-allowed;
	}
</style>
