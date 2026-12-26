// /api/table/:table — rows for the table pages. Edits go through the route of each resource.
import { Hono } from 'hono';
import { eq } from 'drizzle-orm';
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
	} else {
		rows = await db.select().from(table);
	}
	return c.json({ rows, tableSlug: slug });
});

export default app;
