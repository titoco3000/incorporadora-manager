<script lang="ts">
	import { api } from '$lib/api';
	import { describeEntry } from '$lib/history';
	import { emptyLookups, loadLookups } from '$lib/tables';
	import { showToast } from '$lib/toast.svelte';
	import { ChevronLeft, ChevronRight, Clock, RotateCcw, Check } from 'lucide-svelte';

	let data = $state<Awaited<ReturnType<typeof api.history.get>> | null>(null);
	let lookups = $state.raw(emptyLookups());
	let loading = $state(true);
	let error = $state('');
	let undoingId = $state<number | null>(null);
	let redoingId = $state<number | null>(null);
	let page = $state(1);
	const limit = 50;

	let entries = $derived(data?.entries ?? []);
	let totalPages = $derived(data?.totalPages ?? 0);

	async function loadHistory(p?: number) {
		if (p !== undefined) page = p;
		loading = true;
		error = '';
		try {
			[data, lookups] = await Promise.all([api.history.get(page, limit), loadLookups()]);
		} catch (e: unknown) {
			error = (e as Error).message;
		} finally {
			loading = false;
		}
	}

	async function handleUndo(id: number) {
		const isRedo = entries.find((e) => e.id === id)?.undoneAt;
		if (isRedo) {
			redoingId = id;
		} else {
			undoingId = id;
		}
		try {
			await api.history.undo(id);
			showToast(isRedo ? 'Refeito.' : 'Desfeito.');
			await loadHistory();
		} catch (e) {
			showToast((e as Error).message, { type: 'error' });
		} finally {
			undoingId = null;
			redoingId = null;
		}
	}

	function actionClass(action: string) {
		switch (action) {
			case 'CREATE':
				return 'action-create';
			case 'UPDATE':
				return 'action-update';
			case 'DELETE':
				return 'action-delete';
			default:
				return '';
		}
	}

	function formatDate(date: string | Date | null) {
		if (!date) return '';
		const d = new Date(date);
		return d.toLocaleString('pt-BR');
	}

	$effect(() => {
		loadHistory();
	});
</script>

<div class="page">
	<h1>Histórico de Alterações</h1>

	{#if loading}
		<div class="loading">Carregando...</div>
	{:else if error}
		<div class="error">Erro: {error}</div>
	{:else if entries.length === 0}
		<div class="empty">Nenhuma alteração registrada ainda.</div>
	{:else}
		<div class="timeline">
			{#each entries as entry (entry.id)}
				{@const text = describeEntry(entry, lookups)}
				<div class="entry" class:undone={!!entry.undoneAt}>
					<div class="timeline-marker" class:marker-undone={!!entry.undoneAt}>
						{#if entry.undoneAt}
							<Check size={14} />
						{:else if entry.action === 'CREATE'}
							<div class="dot dot-create"></div>
						{:else if entry.action === 'UPDATE'}
							<div class="dot dot-update"></div>
						{:else if entry.action === 'DELETE'}
							<div class="dot dot-delete"></div>
						{/if}
					</div>
					<div class="card">
						<div class="card-header">
							<strong class={actionClass(entry.action)}>{text.title}</strong>
							<span class="timestamp">{formatDate(entry.createdAt)}</span>
						</div>
						<div class="card-body">
							{#each text.lines as line (line)}
								<p class="description">{line}</p>
							{/each}
							<p class="user">
								<Clock size={12} />
								{entry.userName ?? entry.userEmail}
							</p>
						</div>
						{#if !entry.description.startsWith('UNDO:') && !entry.description.startsWith('REDO:')}
							{#if entry.undoneAt}
								<div class="card-actions">
									<button
										class="undo-btn"
										onclick={() => handleUndo(entry.id)}
										disabled={redoingId === entry.id}
									>
										{#if redoingId === entry.id}
											Refazendo...
										{:else}
											<RotateCcw size={14} />
											Refazer
										{/if}
									</button>
									<span class="undone-label">
										<Check size={14} />
										Desfeito em {formatDate(entry.undoneAt)}
									</span>
								</div>
							{:else}
								<div class="card-actions">
									<button
										class="undo-btn"
										onclick={() => handleUndo(entry.id)}
										disabled={undoingId === entry.id}
									>
										{#if undoingId === entry.id}
											Desfazendo...
										{:else}
											<RotateCcw size={14} />
											Desfazer
										{/if}
									</button>
								</div>
							{/if}
						{:else if entry.undoneAt}
							<div class="card-actions">
								<span class="undone-label">
									<Check size={14} />
									Desfeito em {formatDate(entry.undoneAt)}
								</span>
							</div>
						{/if}
					</div>
				</div>
			{/each}
		</div>

		<div class="pagination">
			<button class="page-btn" onclick={() => loadHistory(page - 1)} disabled={page <= 1}>
				<ChevronLeft size={16} />
				Anterior
			</button>
			<span class="page-info">Página {page} de {totalPages}</span>
			<button class="page-btn" onclick={() => loadHistory(page + 1)} disabled={page >= totalPages}>
				Próximo
				<ChevronRight size={16} />
			</button>
		</div>
	{/if}
</div>

<style>
	.page {
		padding: 2rem;
		max-width: 800px;
		margin: 0 auto;
	}
	h1 {
		margin-bottom: 2rem;
		font-size: 1.5rem;
	}
	.loading,
	.error,
	.empty {
		text-align: center;
		padding: 2rem;
		color: var(--text-color-2);
	}
	.error {
		color: var(--error-text-color-1);
	}
	.timeline {
		position: relative;
	}
	.timeline::before {
		content: '';
		position: absolute;
		left: 15px;
		top: 0;
		bottom: 0;
		width: 2px;
		background: var(--border-color-1);
	}
	.entry {
		display: flex;
		gap: 1rem;
		margin-bottom: 1.5rem;
		position: relative;
	}
	.timeline-marker {
		width: 32px;
		height: 32px;
		border-radius: 50%;
		background: var(--bg-color-3);
		border: 2px solid var(--border-color-1);
		display: flex;
		align-items: center;
		justify-content: center;
		flex-shrink: 0;
		z-index: 1;
	}
	.marker-undone {
		background: var(--bg-color-success-panel);
		border-color: var(--success-color);
	}
	.dot {
		width: 10px;
		height: 10px;
		border-radius: 50%;
	}
	.dot-create {
		background: var(--success-color);
	}
	.dot-update {
		background: var(--info-color);
	}
	.dot-delete {
		background: var(--danger-color);
	}
	.card {
		flex: 1;
		background: var(--bg-color-2);
		border: 1px solid var(--border-color-1);
		border-radius: 0.5rem;
		padding: 1rem;
	}
	.undone .card {
		opacity: 0.6;
	}
	.card-header {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		margin-bottom: 0.5rem;
		flex-wrap: wrap;
	}
	.action-create {
		color: var(--success-color);
	}
	.action-update {
		color: var(--info-color);
	}
	.action-delete {
		color: var(--danger-color);
	}
	.timestamp {
		margin-left: auto;
		font-size: 0.9rem;
		color: var(--text-color-2);
	}
	.description {
		font-size: 1rem;
		margin: 0 0 0.25rem 0;
	}
	.user {
		font-size: 0.9rem;
		color: var(--text-color-2);
		margin: 0;
		display: flex;
		align-items: center;
		gap: 0.35rem;
	}
	.card-actions {
		margin-top: 0.75rem;
		padding-top: 0.75rem;
		border-top: 1px solid var(--border-color-1);
	}
	.undo-btn {
		display: inline-flex;
		align-items: center;
		gap: 0.35rem;
		min-height: 44px;
		padding: 0.35rem 0.75rem;
		border: 1px solid var(--border-color-1);
		border-radius: 0.375rem;
		background: var(--bg-color-3);
		color: var(--text-color-1);
		cursor: pointer;
		font-size: 1rem;
		transition: background 0.15s;
	}
	.undo-btn:hover:not(:disabled) {
		background: var(--bg-color-4);
		border-color: var(--info-color);
	}
	.undo-btn:disabled {
		opacity: 0.5;
		cursor: not-allowed;
	}
	.undone-label {
		display: inline-flex;
		align-items: center;
		gap: 0.35rem;
		font-size: 0.9rem;
		color: var(--success-color);
	}
	.pagination {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 1rem;
		margin-top: 2rem;
		padding-top: 1rem;
		border-top: 1px solid var(--border-color-1);
	}
	.page-btn {
		display: inline-flex;
		align-items: center;
		gap: 0.35rem;
		padding: 0.5rem 1rem;
		border: 1px solid var(--border-color-1);
		border-radius: 0.375rem;
		background: var(--bg-color-3);
		color: var(--text-color-1);
		cursor: pointer;
		font-size: 1rem;
		transition: background 0.15s;
	}
	.page-btn:hover:not(:disabled) {
		background: var(--bg-color-4);
		border-color: var(--info-color);
	}
	.page-btn:disabled {
		opacity: 0.4;
		cursor: not-allowed;
	}
	.page-info {
		font-size: 1rem;
		color: var(--text-color-2);
	}
</style>
