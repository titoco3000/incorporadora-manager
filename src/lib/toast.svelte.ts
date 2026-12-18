import { invalidateAll } from '$app/navigation';
import { api } from '$lib/api';

export interface Toast {
	id: number;
	message: string;
	type: 'success' | 'error';
	historyId?: number; // shows "Desfazer" for this history entry
}

const DURATION = 12_000;
let nextId = 1;

export const toasts = $state<Toast[]>([]);

export function dismiss(id: number) {
	const index = toasts.findIndex((t) => t.id === id);
	if (index >= 0) toasts.splice(index, 1);
}

export function showToast(
	message: string,
	options: { type?: Toast['type']; historyId?: number } = {}
) {
	const id = nextId++;
	toasts.push({ id, message, type: options.type ?? 'success', historyId: options.historyId });
	if (toasts.length > 3) toasts.shift();
	setTimeout(() => dismiss(id), DURATION);
}

export async function undo(toast: Toast) {
	dismiss(toast.id);
	try {
		await api.history.undo(toast.historyId!);
		showToast('Desfeito.');
	} catch (e) {
		showToast((e as Error).message || 'Não foi possível desfazer.', { type: 'error' });
	}
	await invalidateAll();
}
