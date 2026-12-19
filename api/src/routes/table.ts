// /api/table/:table — rows for the table pages. Edits go through the route of each resource.
import { Hono } from 'hono';
import { eq, sql } from 'drizzle-orm';
import { db } from '../db/index.ts';
import * as schema from '../db/schema.ts';
import type { Env } from '../env.ts';

const app = new Hono<Env>();

const pageTables: Record<string, any> = {
	'transaction-type': schema.transactionType,
	building: schema.building,
	company: schema.company,
	contract: schema.contract,
	contact: schema.contact,
	transaction: schema.transaction,
	supplier: schema.company,
	client: schema.company
};

app.get('/:table', async (c) => {
	const slug = c.req.param('table');
	const table = pageTables[slug];
	if (!table) return c.json({ error: 'Tabela não encontrada' }, 404);

	let rows;
	if (slug === 'supplier') {
		rows = await db.select().from(schema.company).where(eq(schema.company.isSupplier, true));
	} else if (slug === 'client') {
		rows = await db.select().from(schema.company).where(eq(schema.company.isClient, true));
	} else if (slug === 'building') {
		const sum = (isExpense: boolean) =>
			sql<string>`sum(case when ${schema.transactionType.isExpense} = ${isExpense} then ${schema.transaction.value} else 0 end)::text`;
		const totals = await db
			.select({
				buildingId: schema.transaction.buildingId,
				income: sum(false),
				expense: sum(true)
			})
			.from(schema.transaction)
			.innerJoin(
				schema.transactionType,
				eq(schema.transaction.transactionTypeId, schema.transactionType.id)
			)
			.groupBy(schema.transaction.buildingId);
		const byId = new Map(totals.map((t) => [t.buildingId, t]));
		rows = (await db.select().from(schema.building)).map((b) => {
			const { income = '0', expense = '0' } = byId.get(b.id) ?? {};
			return { ...b, income, expense, balance: (Number(income) - Number(expense)).toFixed(2) };
		});
	} else {
		rows = await db.select().from(table);
	}
	return c.json({ rows, tableSlug: slug });
});

export default app;
