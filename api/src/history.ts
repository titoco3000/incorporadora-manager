import { and, desc, eq, getTableColumns, inArray, isNull, notLike } from 'drizzle-orm';
import * as schema from './db/schema.ts';
import { historyEntry } from './db/schema.ts';
import { db, type Tx } from './db/index.ts';

const schemaMap: Record<string, any> = {
	transaction_type: schema.transactionType,
	building: schema.building,
	company: schema.company,
	contract: schema.contract,
	contact: schema.contact,
	transaction: schema.transaction,
	user: schema.user,
	whitelist_entry: schema.whitelistEntry
};

// Runs inside the caller's write transaction, so the change and its history entry are
// committed together (or not at all).
export async function recordHistory(
	tx: Tx,
	params: {
		userId: number;
		action: 'CREATE' | 'UPDATE' | 'DELETE';
		tableName: string;
		rowId: number;
		changes: Record<string, any>;
		description: string;
	}
) {
	const [entry] = await tx.insert(historyEntry).values(params).returning();
	return entry;
}

// Snapshots in `changes` went through JSON, so timestamps are strings; drizzle wants Dates.
function revive(table: any, row: Record<string, any>) {
	const out: Record<string, any> = { ...row };
	for (const [key, column] of Object.entries(getTableColumns(table))) {
		if ((column as any).columnType === 'PgTimestamp' && typeof out[key] === 'string') {
			out[key] = new Date(out[key]);
		}
	}
	return out;
}

// An import is one entry with every row it created, by table. This order respects the references.
const importOrder = [
	'transaction_type',
	'building',
	'company',
	'contact',
	'contract',
	'transaction'
];

async function undoImport(tx: Tx, saved: Record<string, any[]>) {
	const removed: Record<string, any[]> = {};
	for (const name of [...importOrder].reverse()) {
		const ids = (saved[name] ?? []).map((row) => row.id);
		if (!ids.length) continue;
		const table = schemaMap[name];
		removed[name] = await tx.delete(table).where(inArray(table.id, ids)).returning();
	}
	return removed;
}

async function redoImport(tx: Tx, saved: Record<string, any[]>) {
	for (const name of importOrder) {
		if (saved[name]?.length) await tx.insert(schemaMap[name]).values(saved[name]);
	}
}

// Rows of an import that are no longer registered, by table: undone one by one, or deleted.
export async function missingFromImport(saved: Record<string, any[]>) {
	const missing: Record<string, number[]> = {};
	await Promise.all(
		importOrder.map(async (name) => {
			const ids: number[] = (saved[name] ?? []).map((row) => row.id);
			if (!ids.length) return;
			const table = schemaMap[name];
			const rows = await db.select({ id: table.id }).from(table).where(inArray(table.id, ids));
			const existing = new Set(rows.map((r) => r.id));
			missing[name] = ids.filter((id) => !existing.has(id));
		})
	);
	return missing;
}

// Undoes one row of an import, or brings it back. It is the same as deleting the record in its own
// page, so it has its own history entry, and either place can bring it back.
export async function undoImportRow(
	tx: Tx,
	entryId: number,
	tableName: string,
	rowId: number,
	userId: number
) {
	const [entry] = await tx.select().from(historyEntry).where(eq(historyEntry.id, entryId));
	const saved = (entry?.changes as Record<string, any> | null)?.after?.[tableName];
	if (entry?.tableName !== 'import' || !importOrder.includes(tableName)) {
		throw new Error('Registro não encontrado');
	}
	if (!saved?.some((row: any) => row.id === rowId)) throw new Error('Registro não encontrado');
	if (entry.undoneAt) throw new Error('A importação inteira já foi desfeita');

	const table = schemaMap[tableName];
	const [old] = await tx.delete(table).where(eq(table.id, rowId)).returning();
	if (old) {
		await recordHistory(tx, {
			userId,
			action: 'DELETE',
			tableName,
			rowId,
			changes: { before: old },
			description: `Registro #${rowId} removido da importação`
		});
		return;
	}
	const [deletion] = await tx
		.select()
		.from(historyEntry)
		.where(
			and(
				eq(historyEntry.tableName, tableName),
				eq(historyEntry.rowId, rowId),
				eq(historyEntry.action, 'DELETE'),
				isNull(historyEntry.undoneAt),
				notLike(historyEntry.description, 'UNDO:%'),
				notLike(historyEntry.description, 'REDO:%')
			)
		)
		.orderBy(desc(historyEntry.id))
		.limit(1);
	if (!deletion) throw new Error('Não foi possível refazer este registro');
	await undoEntry(tx, deletion.id, userId);
}

export async function undoEntry(tx: Tx, entryId: number, userId: number) {
	const [entry] = await tx.select().from(historyEntry).where(eq(historyEntry.id, entryId));
	if (!entry) throw new Error('Registro não encontrado');

	const isImport = entry.tableName === 'import';
	const table = schemaMap[entry.tableName];
	if (!table && !isImport) throw new Error('Este registro não pode ser desfeito');

	const changes = entry.changes as Record<string, any>;

	if (entry.undoneAt) {
		switch (entry.action) {
			case 'CREATE': {
				if (isImport) {
					// Only what the undo took away: rows removed one by one before it stay removed
					await redoImport(tx, changes.removed ?? changes.after);
					break;
				}
				const [inserted] = await tx.insert(table).values(revive(table, changes.after)).returning();
				if (!inserted) throw new Error('Falha ao refazer');
				break;
			}
			case 'UPDATE': {
				const after = revive(table, { ...changes.after, id: entry.rowId });
				const [updated] = await tx
					.update(table)
					.set(after)
					.where(eq(table.id, entry.rowId))
					.returning();
				if (!updated) throw new Error('Registro não encontrado para refazer');
				break;
			}
			case 'DELETE': {
				const [deleted] = await tx.delete(table).where(eq(table.id, entry.rowId)).returning();
				if (!deleted) throw new Error('Registro não encontrado para refazer');
				break;
			}
		}

		await tx
			.update(historyEntry)
			.set({ undoneByUserId: null, undoneAt: null })
			.where(eq(historyEntry.id, entryId));

		await tx.insert(historyEntry).values({
			userId,
			action: entry.action,
			tableName: entry.tableName,
			rowId: entry.rowId,
			changes: entry.changes,
			description: `REDO: ${entry.description}`
		});
		return;
	}

	switch (entry.action) {
		case 'CREATE': {
			if (isImport) {
				const removed = await undoImport(tx, changes.after);
				await tx
					.update(historyEntry)
					.set({ changes: { ...changes, removed } })
					.where(eq(historyEntry.id, entryId));
				break;
			}
			const [deleted] = await tx.delete(table).where(eq(table.id, entry.rowId)).returning();
			if (!deleted) throw new Error('Este registro não existe mais, não dá para desfazer');
			break;
		}
		case 'UPDATE': {
			const before = revive(table, { ...changes.before, id: entry.rowId });
			const [updated] = await tx
				.update(table)
				.set(before)
				.where(eq(table.id, entry.rowId))
				.returning();
			if (!updated) throw new Error('Este registro não existe mais, não dá para desfazer');
			break;
		}
		case 'DELETE': {
			await tx.insert(table).values(revive(table, changes.before));
			break;
		}
	}

	await tx
		.update(historyEntry)
		.set({ undoneByUserId: userId, undoneAt: new Date() })
		.where(eq(historyEntry.id, entryId));

	const reverseAction =
		entry.action === 'CREATE' ? 'DELETE' : entry.action === 'DELETE' ? 'CREATE' : 'UPDATE';

	await tx.insert(historyEntry).values({
		userId,
		action: reverseAction,
		tableName: entry.tableName,
		rowId: entry.rowId,
		changes: entry.changes,
		description: `UNDO: ${entry.description}`
	});
}
