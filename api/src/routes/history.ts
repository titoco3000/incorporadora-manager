import { Hono } from 'hono';
import { count, desc, eq } from 'drizzle-orm';
import { db, write } from '../db/index.ts';
import { historyEntry, user } from '../db/schema.ts';
import { getDbErrorMessage } from '../db/errors.ts';
import { missingFromImport, undoEntry, undoImportRow } from '../history.ts';
import type { Env } from '../env.ts';

const app = new Hono<Env>();

app.get('/', async (c) => {
	try {
		const page = Math.max(1, parseInt(c.req.query('page') ?? '1') || 1);
		const limit = Math.min(100, Math.max(1, parseInt(c.req.query('limit') ?? '50') || 50));
		const offset = (page - 1) * limit;

		const [{ total }] = await db.select({ total: count() }).from(historyEntry);
		const rows = await db
			.select({
				id: historyEntry.id,
				userId: historyEntry.userId,
				userName: user.name,
				userEmail: user.email,
				action: historyEntry.action,
				tableName: historyEntry.tableName,
				rowId: historyEntry.rowId,
				changes: historyEntry.changes,
				description: historyEntry.description,
				undoneByUserId: historyEntry.undoneByUserId,
				undoneAt: historyEntry.undoneAt,
				createdAt: historyEntry.createdAt
			})
			.from(historyEntry)
			.leftJoin(user, eq(historyEntry.userId, user.id))
			.orderBy(desc(historyEntry.id))
			.limit(limit)
			.offset(offset);

		// For the lines of an import: which ones can be undone, and which ones already were
		const entries = await Promise.all(
			rows.map(async (entry) => {
				if (
					entry.tableName !== 'import' ||
					entry.undoneAt ||
					/^(UNDO|REDO):/.test(entry.description)
				) {
					return entry;
				}
				const { after } = entry.changes as { after: Record<string, any[]> };
				return { ...entry, missing: await missingFromImport(after) };
			})
		);

		return c.json({ entries, total, page, limit, totalPages: Math.ceil(total / limit) });
	} catch {
		return c.json({ error: 'Não foi possível carregar o histórico' }, 500);
	}
});

app.post('/:id/undo', async (c) => {
	const userId = c.get('user')!.userId;
	const id = parseInt(c.req.param('id'));
	if (isNaN(id)) return c.json({ error: 'Registro inválido' }, 400);
	try {
		await write((tx) => undoEntry(tx, id, userId));
		return c.json({ success: true });
	} catch (err) {
		return c.json({ error: getDbErrorMessage(err) ?? (err as Error).message }, 400);
	}
});

// One line of an import: undoes it, or brings it back
app.post('/:id/undo-row', async (c) => {
	const userId = c.get('user')!.userId;
	const id = parseInt(c.req.param('id'));
	const { table, rowId } = await c.req.json().catch(() => ({}));
	if (isNaN(id) || typeof table !== 'string' || !Number.isInteger(rowId)) {
		return c.json({ error: 'Registro inválido' }, 400);
	}
	try {
		await write((tx) => undoImportRow(tx, id, table, rowId, userId));
		return c.json({ success: true });
	} catch (err) {
		if ((((err as any)?.cause ?? err) as any)?.code === '23503') {
			const error =
				'Este registro está ligado a outros, como uma empresa e as transações dela. Desfaça ou refaça os outros primeiro.';
			return c.json({ error }, 400);
		}
		return c.json({ error: getDbErrorMessage(err) ?? (err as Error).message }, 400);
	}
});

export default app;
