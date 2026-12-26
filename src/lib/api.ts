// src/lib/api.ts
import type {
	TransactionType,
	Building,
	Company,
	Contract,
	Contact,
	Transaction,
	User,
	WhitelistEntry,
	HistoryEntry
} from '$lib/types/api';

const cache = new Map<string, Promise<any>>();

// Every request with a method that can carry a body sends the body's SHA-256: CloudFront
// signs requests to the Lambda (OAC), and that only works when the viewer sends this header.
// Auth is the HttpOnly `token` cookie, sent automatically (no Authorization header: OAC uses it).
export async function request(path: string, method = 'GET', body?: unknown): Promise<Response> {
	if (method === 'GET' || method === 'HEAD') return fetch(path, { method });
	const text = body === undefined ? '' : JSON.stringify(body);
	const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
	const hash = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
	const headers: Record<string, string> = { 'x-amz-content-sha256': hash };
	if (body !== undefined) headers['content-type'] = 'application/json';
	return fetch(path, { method, headers, body: body === undefined ? undefined : text });
}

async function apiFetch(path: string, method = 'GET', body?: any) {
	const isCacheableGet = method === 'GET' && !path.includes('?');

	if (isCacheableGet && cache.has(path)) {
		return cache.get(path);
	}

	const requestPromise = (async () => {
		const res = await request(path, method, body);

		if (!res.ok) {
			if (isCacheableGet) cache.delete(path);
			if (res.status === 401 && typeof window !== 'undefined') {
				// Session expired: reload, the layout then shows the login screen.
				window.location.reload();
			}
			const text = await res.text();
			let message = text;
			try {
				const body = JSON.parse(text);
				if (body.error) message = body.error;
			} catch {
				/* not JSON */
			}
			throw new Error(message);
		}

		if (res.status === 204) return null;
		return await res.json();
	})();

	if (isCacheableGet) {
		cache.set(path, requestPromise);
	} else if (method !== 'GET') {
		cache.clear();
	}

	return requestPromise;
}

// For page loads: GET without the cache (data must be fresh after invalidateAll()).
export async function load<T = any>(path: string): Promise<T> {
	const res = await request(path);
	if (res.status === 401 && typeof window !== 'undefined') window.location.reload();
	if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? res.statusText);
	return res.json();
}

export const api = {
	transactionTypes: {
		get: (): Promise<TransactionType[]> => apiFetch('/api/transaction-types'),
		post: (data: Omit<TransactionType, 'id'>) => apiFetch('/api/transaction-types', 'POST', data),
		patch: (id: number, data: Partial<Omit<TransactionType, 'id'>>) =>
			apiFetch('/api/transaction-types', 'PATCH', { id, ...data }),
		delete: (id: number) => apiFetch('/api/transaction-types', 'DELETE', { id })
	},
	buildings: {
		get: (): Promise<Building[]> => apiFetch('/api/buildings'),
		post: (data: Omit<Building, 'id'>) => apiFetch('/api/buildings', 'POST', data),
		patch: (id: number, data: Partial<Omit<Building, 'id'>>) =>
			apiFetch('/api/buildings', 'PATCH', { id, ...data }),
		delete: (id: number) => apiFetch('/api/buildings', 'DELETE', { id })
	},
	companies: {
		get: (filters?: {
			isSupplier?: boolean;
			isClient?: boolean;
			transactionTypeId?: number;
			search?: string;
		}): Promise<Company[]> => {
			const params = new URLSearchParams(filters as any).toString();
			return apiFetch(`/api/companies${params ? `?${params}` : ''}`);
		},
		post: (data: Omit<Company, 'id'>) => apiFetch('/api/companies', 'POST', data),
		patch: (id: number, data: Partial<Omit<Company, 'id'>>) =>
			apiFetch('/api/companies', 'PATCH', { id, ...data }),
		delete: (id: number) => apiFetch('/api/companies', 'DELETE', { id })
	},
	clients: {
		get: (filters?: { transactionTypeId?: number; search?: string }): Promise<Company[]> => {
			const params = new URLSearchParams(filters as any).toString();
			return apiFetch(`/api/clients${params ? `?${params}` : ''}`);
		},
		post: (data: Omit<Company, 'id'>) => apiFetch('/api/clients', 'POST', data),
		patch: (id: number, data: Partial<Omit<Company, 'id'>>) =>
			apiFetch('/api/clients', 'PATCH', { id, ...data }),
		delete: (id: number) => apiFetch('/api/clients', 'DELETE', { id })
	},
	suppliers: {
		get: (filters?: { transactionTypeId?: number; search?: string }): Promise<Company[]> => {
			const params = new URLSearchParams(filters as any).toString();
			return apiFetch(`/api/suppliers${params ? `?${params}` : ''}`);
		},
		post: (data: Omit<Company, 'id'>) => apiFetch('/api/suppliers', 'POST', data),
		patch: (id: number, data: Partial<Omit<Company, 'id'>>) =>
			apiFetch('/api/suppliers', 'PATCH', { id, ...data }),
		delete: (id: number) => apiFetch('/api/suppliers', 'DELETE', { id })
	},
	contacts: {
		get: (filters?: { companyId?: number; search?: string }): Promise<Contact[]> => {
			const params = new URLSearchParams(filters as any).toString();
			return apiFetch(`/api/contacts${params ? `?${params}` : ''}`);
		},
		post: (data: Omit<Contact, 'id'>) => apiFetch('/api/contacts', 'POST', data),
		patch: (id: number, data: Partial<Omit<Contact, 'id'>>) =>
			apiFetch('/api/contacts', 'PATCH', { id, ...data }),
		delete: (id: number) => apiFetch('/api/contacts', 'DELETE', { id })
	},
	contracts: {
		get: (): Promise<Contract[]> => apiFetch('/api/contracts'),
		post: (data: Omit<Contract, 'id'>) => apiFetch('/api/contracts', 'POST', data),
		patch: (id: number, data: Partial<Omit<Contract, 'id'>>) =>
			apiFetch('/api/contracts', 'PATCH', { id, ...data }),
		delete: (id: number) => apiFetch('/api/contracts', 'DELETE', { id })
	},
	transactions: {
		get: (filters?: Partial<Transaction>): Promise<Transaction[]> => {
			const params = new URLSearchParams(filters as any).toString();
			return apiFetch(`/api/transactions${params ? `?${params}` : ''}`);
		},
		post: (data: Omit<Transaction, 'id'>) => apiFetch('/api/transactions', 'POST', data),
		patch: (id: number, data: Partial<Omit<Transaction, 'id'>>) =>
			apiFetch('/api/transactions', 'PATCH', { id, ...data }),
		delete: (id: number) => apiFetch('/api/transactions', 'DELETE', { id })
	},
	users: {
		get: (): Promise<Pick<User, 'id' | 'email' | 'name' | 'createdAt' | 'disabledAt'>[]> =>
			apiFetch('/api/auth/users'),
		setDisabled: (id: number, disabled: boolean) =>
			apiFetch('/api/auth/users', 'PATCH', { id, disabled })
	},
	whitelist: {
		get: (): Promise<WhitelistEntry[]> => apiFetch('/api/auth/whitelist'),
		post: (data: { email: string }) => apiFetch('/api/auth/whitelist', 'POST', data),
		delete: (id: number) => apiFetch('/api/auth/whitelist', 'DELETE', { id })
	},
	import: {
		// `reading`: one id for all the requests of a file, to know what it cost
		entities: (reading: { reading: string; fileName: string }, sheet: string) =>
			apiFetch('/api/import/entities', 'POST', { ...reading, sheet }),
		transactions: (
			reading: { reading: string; fileName: string },
			sheet: string,
			entities: unknown,
			rows: string
		) => apiFetch('/api/import/transactions', 'POST', { ...reading, sheet, entities, rows }),
		page: (
			reading: { reading: string; fileName: string },
			image: string
		): Promise<{ text: string }> => apiFetch('/api/import/page', 'POST', { ...reading, image }),
		contract: (reading: { reading: string; fileName: string }, text: string) =>
			apiFetch('/api/import/contract', 'POST', { ...reading, text }),
		cost: (): Promise<{
			months: { month: string; cost: number; files: number }[];
			readings: {
				id: string;
				fileName: string;
				person: string | null;
				date: string;
				calls: number;
				cost: number;
			}[];
		}> => apiFetch('/api/import/cost?'),
		save: (data: Record<string, unknown>): Promise<{ historyId: number; count: number }> =>
			apiFetch('/api/import', 'POST', data)
	},
	documents: {
		// Where to send a new PDF, and the key that goes in the contract
		create: (): Promise<{ key: string; url: string }> => apiFetch('/api/documents', 'POST')
	},
	history: {
		get: (
			page = 1,
			limit = 50
		): Promise<{
			entries: (HistoryEntry & {
				userName: string | null;
				userEmail: string;
				missing?: Record<string, number[]>; // of an import: rows no longer registered
			})[];
			total: number;
			page: number;
			limit: number;
			totalPages: number;
		}> => apiFetch(`/api/history?page=${page}&limit=${limit}`),
		undo: (id: number) => apiFetch(`/api/history/${id}/undo`, 'POST'),
		undoRow: (id: number, table: string, rowId: number) =>
			apiFetch(`/api/history/${id}/undo-row`, 'POST', { table, rowId })
	}
};
