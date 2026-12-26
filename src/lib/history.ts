// Turns history entries into text: 'Valor: R$ 100,00 para R$ 1.000,00'.
import { formatDate } from '$lib/dates';
import { formatMoney } from '$lib/format';
import type { HistoryEntry } from '$lib/types/api';
import { cellText, tables, type Lookups, type Row, type TableType } from '$lib/tables';

const tableTypes: Record<string, TableType> = {
	transaction: 'transaction',
	company: 'company',
	contact: 'contact',
	contract: 'contract',
	building: 'building',
	transaction_type: 'transaction-type'
};

export interface HistoryText {
	title: string;
	lines: string[];
}

const verbs: Record<string, string> = {
	CREATE: 'Cadastro',
	UPDATE: 'Alteração',
	DELETE: 'Exclusão'
};

export interface ImportedGroup {
	title: string;
	table: string;
	rows: { id: number; text: string; value: string }[];
}

// What an import created, by kind. Names come first from the import itself: after an undo, its
// companies are no longer registered.
export function importedRows(entry: HistoryEntry, lookups: Lookups): ImportedGroup[] {
	if (entry.tableName !== 'import') return [];
	const changes = (entry.changes ?? {}) as Record<string, Record<string, Row[]> | undefined>;
	const saved = changes.after ?? changes.before ?? {};
	const name = (table: string, names: Map<number, string>, id: number) =>
		saved[table]?.find((r) => r.id === id)?.name ?? names.get(id);
	const describe = (row: Row) => ({
		id: row.id,
		text: [
			row.date && formatDate(row.date),
			row.name,
			name('company', lookups.company, row.companyId),
			name('transaction_type', lookups.transactionType, row.transactionTypeId),
			name('building', lookups.building, row.buildingId),
			row.document && `documento ${row.document}`,
			row.obs
		]
			.filter(Boolean)
			.join(' · '),
		value: (row.value ?? row.startValue) ? formatMoney(row.value ?? row.startValue) : ''
	});
	const titles = {
		company: 'Empresas',
		contact: 'Contatos',
		building: 'Imóveis',
		contract: 'Contratos',
		transaction_type: 'Tipos de transação',
		transaction: 'Transações'
	};
	return Object.entries(titles)
		.filter(([table]) => saved[table]?.length)
		.map(([table, title]) => ({ title, table, rows: saved[table]!.map(describe) }));
}

export function describeEntry(entry: HistoryEntry, lookups: Lookups): HistoryText {
	const undone = entry.description.startsWith('UNDO: ');
	const redone = entry.description.startsWith('REDO: ');
	const prefix = undone ? 'Desfeito: ' : redone ? 'Refeito: ' : '';
	const type = tableTypes[entry.tableName];
	const changes = (entry.changes ?? {}) as { before?: Row; after?: Row };
	const record = changes.after ?? changes.before;

	// Users and invites already have a complete description
	if (!type || !record) {
		return { title: prefix + entry.description.replace(/^(UNDO|REDO): /, ''), lines: [] };
	}

	const { singular, columns } = tables[type];
	const fields = columns.filter((c) => !c.readonly);
	// An undone creation is stored as a DELETE, but it reads better as what was undone
	const opposite: Record<string, string> = { CREATE: 'DELETE', DELETE: 'CREATE' };
	const action = undone ? (opposite[entry.action] ?? entry.action) : entry.action;
	const who = record.name ?? lookups.company.get(record.companyId);
	const title = `${prefix}${verbs[action] ?? action} de ${singular}${who ? `: ${who}` : ''}`;

	if (entry.action === 'UPDATE' && changes.before && changes.after) {
		const [from, to] = undone ? [changes.after, changes.before] : [changes.before, changes.after];
		return {
			title,
			lines: fields
				.filter((c) => !c.when || (c.when(from) && c.when(to)))
				.map((c) => [c.label, cellText(c, from, lookups), cellText(c, to, lookups)])
				.filter(([, a, b]) => a !== b)
				.map(([label, a, b]) => `${label}: ${a || '(vazio)'} para ${b || '(vazio)'}`)
		};
	}
	return {
		title,
		lines: [
			fields
				.filter((c) => c.key !== 'name' && (!c.when || c.when(record)))
				.map((c) => [c.label, cellText(c, record, lookups)])
				.filter(([, text]) => text)
				.map(([label, text]) => `${label}: ${text}`)
				.join(' · ')
		].filter(Boolean)
	};
}
