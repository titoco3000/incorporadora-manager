// The old reports are now filters of the transactions table: keep saved links working.
import { redirect } from '@sveltejs/kit';
import type { PageLoad } from './$types';

const columns: Record<string, string> = {
	building: 'buildingId',
	supplier: 'companyId',
	transactionType: 'transactionTypeId'
};

export const load: PageLoad = ({ params, url }) => {
	if (params.type === 'totals-per-building') redirect(307, '/table/building');
	const query = new URLSearchParams();
	for (const [name, column] of Object.entries(columns)) {
		const id = url.searchParams.get(name);
		if (id) query.set(column, id);
	}
	if (params.type !== 'expenses-per-type') query.set('kind', 'Despesa');
	redirect(307, `/table/transaction?${query}`);
};
