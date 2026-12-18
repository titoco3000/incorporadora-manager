import { error } from '@sveltejs/kit';
import { load as get } from '$lib/api';
import { loadLookups, emptyLookups, sortRows, tables, type Row } from '$lib/tables';
import type { PageLoad } from './$types';

export const load: PageLoad = async ({ params, parent }) => {
	const { user } = await parent();
	const id = Number(params.id);
	if (!user)
		return {
			company: null,
			contacts: [],
			contracts: [],
			transactions: [],
			lookups: emptyLookups()
		};
	if (!Number.isInteger(id)) error(404, 'Empresa não encontrada');

	const [companies, contacts, contracts, transactions, lookups] = await Promise.all([
		get<Row[]>('/api/companies'),
		get<Row[]>(`/api/contacts?companyId=${id}`),
		get<Row[]>(`/api/contracts?companyId=${id}`),
		get<Row[]>(`/api/transactions?companyId=${id}`),
		loadLookups()
	]);
	const company = companies.find((c) => c.id === id);
	if (!company) error(404, 'Empresa não encontrada');
	const date = tables.transaction.columns.find((c) => c.key === 'date')!;
	return {
		company,
		contacts,
		contracts,
		transactions: sortRows(transactions, date, 'desc', lookups),
		lookups
	};
};
