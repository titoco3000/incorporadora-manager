// Data for the home page.
import { Hono } from 'hono';
import { and, asc, eq, gte, lte, sql } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { building, company, contract, transaction, transactionType } from '../db/schema.ts';
import { localDate } from '../dates.ts';
import type { Env } from '../env.ts';

const app = new Hono<Env>();

const total = sql<number>`sum(${transaction.value})::float`;
const month = sql<string>`substr(${transaction.date}::text, 1, 7)`;
const between = (start: string, end: string) =>
	and(gte(transaction.date, start), lte(transaction.date, end));

// Calendar arithmetic on 'YYYY-MM-DD', always in UTC so no time zone can shift the day
const iso = (y: number, m: number, d: number) =>
	new Date(Date.UTC(y, m, d)).toISOString().slice(0, 10);

type Totals = { income: number; expense: number };

async function totalsBetween(start: string, end: string): Promise<Totals> {
	const rows = await db
		.select({ isExpense: transactionType.isExpense, total })
		.from(transaction)
		.innerJoin(transactionType, eq(transaction.transactionTypeId, transactionType.id))
		.where(between(start, end))
		.groupBy(transactionType.isExpense);
	return {
		income: rows.find((r) => !r.isExpense)?.total ?? 0,
		expense: rows.find((r) => r.isExpense)?.total ?? 0
	};
}

// One entry per month, including the ones with no transactions. Only here investments are apart from
// the other expenses.
const kind = sql<'income' | 'expense' | 'investment'>`case
	when not ${transactionType.isExpense} then 'income'
	when ${transactionType.isInvestment} then 'investment'
	else 'expense' end`;

async function totalsPerMonth(months: string[], end: string) {
	const rows = await db
		.select({ month, kind, total })
		.from(transaction)
		.innerJoin(transactionType, eq(transaction.transactionTypeId, transactionType.id))
		.where(between(`${months[0]}-01`, end))
		.groupBy(month, kind);
	const find = (m: string, k: string) =>
		rows.find((r) => r.month === m && r.kind === k)?.total ?? 0;
	return months.map((m) => ({
		month: m,
		income: find(m, 'income'),
		expense: find(m, 'expense'),
		investment: find(m, 'investment')
	}));
}

// Expense types that already cost, this month, well above their average of the 6 months before.
// Types with expenses in fewer than 3 of those months have no meaningful average.
async function unusualExpenses(months: string[], end: string) {
	const current = months[months.length - 1];
	const rows = await db
		.select({ id: transactionType.id, name: transactionType.name, month, total })
		.from(transaction)
		.innerJoin(transactionType, eq(transaction.transactionTypeId, transactionType.id))
		.where(and(between(`${months[0]}-01`, end), eq(transactionType.isExpense, true)))
		.groupBy(transactionType.id, transactionType.name, month);
	return rows
		.filter((r) => r.month === current)
		.map((r) => {
			const before = rows.filter((o) => o.id === r.id && o.month !== current);
			const average = before.reduce((sum, o) => sum + o.total, 0) / (months.length - 1);
			return { id: r.id, name: r.name, total: r.total, average, months: before.length };
		})
		.filter((r) => r.months >= 3 && r.total > r.average * 1.3)
		.sort((a, b) => b.total - b.average - (a.total - a.average));
}

const contractsEnding = (start: string, end: string) =>
	db
		.select({
			id: contract.id,
			expirationDate: contract.expirationDate,
			companyId: contract.companyId,
			company: company.name,
			building: building.name
		})
		.from(contract)
		.innerJoin(company, eq(contract.companyId, company.id))
		.innerJoin(building, eq(contract.buildingId, building.id))
		.where(and(gte(contract.expirationDate, start), lte(contract.expirationDate, end)))
		.orderBy(asc(contract.expirationDate));

const expensesPerType = (start: string, end: string) =>
	db
		.select({ id: transactionType.id, name: transactionType.name, total })
		.from(transaction)
		.innerJoin(transactionType, eq(transaction.transactionTypeId, transactionType.id))
		.where(and(between(start, end), eq(transactionType.isExpense, true)))
		.groupBy(transactionType.id, transactionType.name);

const expensesPerSupplier = (start: string, end: string) =>
	db
		.select({ id: company.id, name: company.name, total })
		.from(transaction)
		.innerJoin(transactionType, eq(transaction.transactionTypeId, transactionType.id))
		.innerJoin(company, eq(transaction.companyId, company.id))
		.where(and(between(start, end), eq(transactionType.isExpense, true)))
		.groupBy(company.id, company.name);

async function totalsPerBuilding(start: string, end: string) {
	const rows = await db
		.select({ id: building.id, name: building.name, isExpense: transactionType.isExpense, total })
		.from(transaction)
		.leftJoin(building, eq(transaction.buildingId, building.id))
		.innerJoin(transactionType, eq(transaction.transactionTypeId, transactionType.id))
		.where(between(start, end))
		.groupBy(building.id, building.name, transactionType.isExpense);

	const byId = new Map<number | null, { id: number | null; name: string } & Totals>();
	for (const { id, name, isExpense, total } of rows) {
		const entry = byId.get(id) ?? { id, name: name ?? 'Sem imóvel', income: 0, expense: 0 };
		entry[isExpense ? 'expense' : 'income'] += total;
		byId.set(id, entry);
	}
	return [...byId.values()].sort((a, b) => b.income + b.expense - (a.income + a.expense));
}

app.get('/dashboard', async (c) => {
	const today = localDate();
	const [y, m, d] = [+today.slice(0, 4), +today.slice(5, 7) - 1, +today.slice(8)];
	const monthStart = iso(y, m, 1);
	const monthEnd = iso(y, m + 1, 0);
	// The same days of last month, so a month that just began is not compared to a whole one
	const previousEnd = [iso(y, m - 1, d), iso(y, m, 0)].sort()[0];
	const lastMonths = (n: number) =>
		Array.from({ length: n }, (_, i) => iso(y, m - n + 1 + i, 1).slice(0, 7));

	const start = c.req.query('start') || iso(y, m - 11, 1);
	const end = c.req.query('end') || monthEnd;
	const byTotal = (a: { total: number }, b: { total: number }) => b.total - a.total;

	const [current, previous, monthly, unusual, contracts, types, suppliers, buildings] =
		await Promise.all([
			totalsBetween(monthStart, today),
			totalsBetween(iso(y, m - 1, 1), previousEnd),
			totalsPerMonth(lastMonths(12), monthEnd),
			unusualExpenses(lastMonths(7), today),
			contractsEnding(today, iso(y, m, d + 90)),
			expensesPerType(start, end),
			expensesPerSupplier(start, end),
			totalsPerBuilding(start, end)
		]);

	return c.json({
		today,
		start,
		end,
		month: { start: monthStart, ...current, previous: { end: previousEnd, ...previous } },
		monthly,
		unusual,
		contracts,
		types: types.sort(byTotal),
		suppliers: suppliers.sort(byTotal),
		buildings
	});
});

export default app;
