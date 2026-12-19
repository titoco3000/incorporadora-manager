import { error } from '@sveltejs/kit';
import type { PageLoad } from './$types';
import { request } from '$lib/api';
import { tables, type Row, type TableType } from '$lib/tables';

export const load: PageLoad = async ({ params, parent }) => {
	if (!(params.table in tables)) error(404, 'Tabela não encontrada');
	const tableSlug = params.table as TableType;
	const { user } = await parent();
	if (!user) return { rows: [], tableSlug };
	const res = await request(`/api/table/${tableSlug}`);
	if (!res.ok) error(res.status, (await res.json().catch(() => null))?.error ?? res.statusText);
	const { rows } = (await res.json()) as { rows: Row[] };
	return { rows, tableSlug };
};
