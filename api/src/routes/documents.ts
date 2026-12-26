// /api/documents — links to send and to open the PDF of a contract.
import { Hono } from 'hono';
import { eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { contract } from '../db/schema.ts';
import type { Env } from '../env.ts';

const app = new Hono<Env>();

// Loaded only when used, like the Bedrock library: the Lambda starts faster without it
const documents = () => import('../documents.ts');

app.post('/', async (c) => c.json(await (await documents()).newDocument(), 201));

app.get('/contract/:id', async (c) => {
	const id = Number(c.req.param('id'));
	const [row] = Number.isSafeInteger(id)
		? await db.select().from(contract).where(eq(contract.id, id))
		: [];
	if (!row?.documentKey) return c.json({ error: 'Documento não encontrado' }, 404);
	const { documentUrl } = await documents();
	c.header('cache-control', 'no-store');
	return c.redirect(await documentUrl(row.documentKey, row.documentName ?? 'contrato.pdf'));
});

export default app;
