// Dates are 'YYYY-MM-DD' strings in the user's own time zone. Never use toISOString() for them:
// it is UTC, so after 21h in Brazil it gives tomorrow.
import type { DateString } from '$lib/types/DateString';

export function toDateString(date: Date): DateString {
	const y = date.getFullYear();
	const m = String(date.getMonth() + 1).padStart(2, '0');
	const d = String(date.getDate()).padStart(2, '0');
	return `${y}-${m}-${d}` as DateString;
}

export const today = (): DateString => toDateString(new Date());

// '2026-03-09' → '09/03/2026'
export function formatDate(value: string | null | undefined): string {
	if (!value) return '';
	const [y, m, d] = value.slice(0, 10).split('-');
	return `${d}/${m}/${y}`;
}

export interface Period {
	label: string;
	from: DateString;
	to: DateString;
}

// The shortcuts shown next to anything that has dates.
export function periods(now = new Date()): Period[] {
	const y = now.getFullYear();
	const m = now.getMonth();
	const range = (label: string, from: Date, to: Date): Period => ({
		label,
		from: toDateString(from),
		to: toDateString(to)
	});
	return [
		range('Este mês', new Date(y, m, 1), new Date(y, m + 1, 0)),
		range('Mês passado', new Date(y, m - 1, 1), new Date(y, m, 0)),
		range('Este ano', new Date(y, 0, 1), new Date(y, 11, 31)),
		range('Ano passado', new Date(y - 1, 0, 1), new Date(y - 1, 11, 31)),
		range('Últimos 12 meses', new Date(y, m - 11, 1), new Date(y, m + 1, 0))
	];
}
