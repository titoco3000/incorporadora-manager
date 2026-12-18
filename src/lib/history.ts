// Turns history entries into text: 'Valor: R$ 100,00 para R$ 1.000,00'.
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
				.map((c) => [c.label, cellText(c, from, lookups), cellText(c, to, lookups)])
				.filter(([, a, b]) => a !== b)
				.map(([label, a, b]) => `${label}: ${a || '(vazio)'} para ${b || '(vazio)'}`)
		};
	}
	return {
		title,
		lines: [
			fields
				.filter((c) => c.key !== 'name' && c.type !== 'bool')
				.map((c) => [c.label, cellText(c, record, lookups)])
				.filter(([, text]) => text)
				.map(([label, text]) => `${label}: ${text}`)
				.join(' · ')
		].filter(Boolean)
	};
}
