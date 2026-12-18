// Data for the dashboard (were +page.server.ts loads querying the DB directly).
import { Hono } from 'hono';
import { and, eq, gte, lte, sql } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { building, transaction, transactionType } from '../db/schema.ts';
import { localDate } from '../dates.ts';
import type { Env } from '../env.ts';

const app = new Hono<Env>();

async function sumPerExpenseType(startDate: string, endDate: string) {
	try {
		return await db
			.select({
				label: transactionType.name,
				value: sql<number>`sum(${transaction.value})::float`
			})
			.from(transaction)
			.innerJoin(transactionType, eq(transaction.transactionTypeId, transactionType.id))
			.where(
				and(
					gte(transaction.date, startDate),
					lte(transaction.date, endDate),
					eq(transactionType.isExpense, true)
				)
			)
			.groupBy(transactionType.name);
	} catch (error) {
		console.error(error);
		return [];
	}
}

async function transactionVolumesPerBuilding(startDate: string, endDate: string) {
	try {
		const raw = await db
			.select({
				label: building.name,
				isExpense: transactionType.isExpense,
				total: sql<number>`sum(${transaction.value})::float`
			})
			.from(transaction)
			.leftJoin(building, eq(transaction.buildingId, building.id))
			.innerJoin(transactionType, eq(transaction.transactionTypeId, transactionType.id))
			.where(and(gte(transaction.date, startDate), lte(transaction.date, endDate)))
			.groupBy(building.name, transactionType.isExpense);

		const volumes = new Map<string, { label: string; value: number; negativeValue: number }>();
		for (const row of raw) {
			const label = row.label || '';
			if (!volumes.has(label)) volumes.set(label, { label, value: 0, negativeValue: 0 });
			const entry = volumes.get(label)!;
			if (row.isExpense) entry.negativeValue += row.total;
			else entry.value += row.total;
		}
		return Array.from(volumes.values());
	} catch (error) {
		console.error(error);
		return [];
	}
}

app.get('/dashboard', async (c) => {
	const lastYear = new Date();
	lastYear.setFullYear(lastYear.getFullYear() - 1);
	const startDate = c.req.query('start') || localDate(lastYear);
	const endDate = c.req.query('end') || localDate(new Date());

	const [pieData, volumes] = await Promise.all([
		sumPerExpenseType(startDate, endDate),
		transactionVolumesPerBuilding(startDate, endDate)
	]);
	return c.json({ pieData, transactionVolumesPerBuilding: volumes, startDate, endDate });
});

export default app;
