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
