import type { PageLoad } from './$types';
import { load as get } from '$lib/api';

type Total = { id: number; name: string; total: number };
type InOut = { income: number; expense: number };

export interface Dashboard {
	today: string;
	start: string;
	end: string;
	month: InOut & { start: string; previous: InOut & { end: string } };
	monthly: (InOut & { month: string; investment: number })[];
	unusual: (Total & { average: number })[];
	contracts: {
		id: number;
		expirationDate: string;
		companyId: number;
		company: string;
		building: string;
	}[];
	types: Total[];
	suppliers: Total[];
	buildings: (InOut & { id: number | null; name: string })[];
}

export const load: PageLoad = async ({ url, parent }) => {
	const { user } = await parent();
	if (!user) return { dashboard: null };
	const params = new URLSearchParams();
	for (const key of ['start', 'end']) {
		const value = url.searchParams.get(key);
		if (value) params.set(key, value);
	}
	return { dashboard: await get<Dashboard>(`/api/dashboard${params.size ? `?${params}` : ''}`) };
};
