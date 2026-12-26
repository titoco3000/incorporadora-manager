import { error } from '@sveltejs/kit';
import { load as get } from '$lib/api';
import type { Row } from '$lib/tables';
import type { PageLoad } from './$types';

const forms = [
	'income',
	'expense',
	'company',
	'supplier',
	'client',
	'contact',
	'contract',
	'building',
	'transaction-type'
] as const;

export const load: PageLoad = async ({ params, parent }) => {
	const form = forms.find((f) => f === params.form);
	if (!form) error(404, 'Formulário não encontrado');
	const { user } = await parent();
	const showRecent = user && (form === 'income' || form === 'expense');
	return { form, recent: showRecent ? await get<Row[]>('/api/transactions?recent=8') : null };
};
