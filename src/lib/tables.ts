// What each table page shows: columns, default order, and the API its rows are saved with.
import { api } from '$lib/api';
import { formatDate } from '$lib/dates';
import { formatMoney } from '$lib/format';
import type { Choice, CustomInputType } from '$lib/types/CustomInput';

export type TableType =
	| 'transaction'
	| 'company'
	| 'supplier'
	| 'client'
	| 'contact'
	| 'contract'
	| 'building'
	| 'transaction-type';

export type Row = Record<string, any> & { id: number };

export interface Column {
	key: string;
	label: string;
	// 'kind': Entrada or Despesa, taken from the transaction type
	// 'document': the PDF of a contract; the cell is its name, shown as an icon that opens it
	type: CustomInputType | 'kind' | 'document';
	width: number;
	choices?: Choice[]; // for 'choice' and 'companyRole': the row has the columns they set, not `key`
	when?: (row: Record<string, any>) => boolean; // rows it applies to: '-' in the others
	required?: boolean;
	readonly?: boolean; // calculated: shown, but not in the edit form
}

export interface Sort {
	key: string;
	direction: 'asc' | 'desc';
}

export interface TableConfig {
	title: string;
	singular: string;
	columns: Column[];
	sort: Sort;
	create: { label: string; href: string }[];
	detail?: (row: Row) => string; // page a row opens, instead of the edit window
	api: {
		patch: (id: number, data: any) => Promise<any>;
		delete: (id: number) => Promise<any>;
	};
	periodKey?: string; // date column the period shortcuts filter
	sum?: string[]; // money columns added up in the footer
}

const name: Column = { key: 'name', label: 'Nome', type: 'text', width: 280, required: true };
const obs: Column = { key: 'obs', label: 'Observações', type: 'obs', width: 260 };
const cnpj: Column = { key: 'cnpj', label: 'CNPJ', type: 'cnpj', width: 190 };
const hqAddress: Column = { key: 'hqAddress', label: 'Endereço da sede', type: 'text', width: 260 };
const stateId: Column = { key: 'stateId', label: 'Inscrição estadual', type: 'text', width: 190 };
const municipalityId: Column = {
	key: 'municipalityId',
	label: 'Inscrição municipal',
	type: 'text',
	width: 200
};
const usualType: Column = {
	key: 'transactionTypeId',
	label: 'Tipo mais recente',
	type: 'transactionType',
	width: 220
};
export const relation: Column & { type: 'companyRole' } = {
	key: 'relation',
	label: 'Cadastro',
	type: 'companyRole',
	width: 220,
	required: true,
	choices: [
		{ label: 'Fornecedor', set: { isSupplier: true, isClient: false } },
		{ label: 'Cliente', set: { isSupplier: false, isClient: true } },
		{ label: 'Fornecedor e cliente', set: { isSupplier: true, isClient: true } }
	]
};
export const movement: Column & { type: 'choice' } = {
	key: 'movement',
	label: 'Movimento',
	type: 'choice',
	width: 170,
	required: true,
	choices: [
		{ label: 'Entrada', set: { isExpense: false, isInvestment: false } },
		{ label: 'Despesa', set: { isExpense: true } }
	]
};
// Investments are expenses too: only the monthly chart shows them apart
export const investment: Column & { type: 'choice' } = {
	key: 'investment',
	label: 'Investimento',
	type: 'choice',
	width: 170,
	when: (row) => !!row.isExpense,
	choices: [
		{ label: 'Não', set: { isInvestment: false } },
		{ label: 'Sim', set: { isInvestment: true } }
	]
};

const byName: Sort = { key: 'name', direction: 'asc' };
const detail = (row: Row) => `/company/${row.id}`;

export const tables: Record<TableType, TableConfig> = {
	transaction: {
		title: 'Transações',
		singular: 'lançamento',
		sort: { key: 'date', direction: 'desc' },
		create: [{ label: 'Novo lançamento', href: '/form/expense' }],
		api: api.transactions,
		periodKey: 'date',
		columns: [
			{ key: 'date', label: 'Data', type: 'date', width: 130, required: true },
			{ key: 'companyId', label: 'Empresa', type: 'company', width: 230, required: true },
			{ key: 'value', label: 'Valor', type: 'value', width: 150, required: true },
			{ key: 'kind', label: 'Movimento', type: 'kind', width: 170, readonly: true },
			{
				key: 'transactionTypeId',
				label: 'Tipo',
				type: 'transactionType',
				width: 170,
				required: true
			},
			{ key: 'buildingId', label: 'Imóvel', type: 'building', width: 180 },
			{ key: 'document', label: 'Documento', type: 'text', width: 160 },
			obs
		]
	},
	company: {
		title: 'Empresas',
		singular: 'empresa',
		sort: byName,
		create: [{ label: 'Nova empresa', href: '/form/company' }],
		api: api.companies,
		detail,
		columns: [name, relation, cnpj, usualType, hqAddress, stateId, municipalityId, obs]
	},
	supplier: {
		title: 'Fornecedores',
		singular: 'fornecedor',
		sort: byName,
		create: [{ label: 'Novo fornecedor', href: '/form/supplier' }],
		api: api.suppliers,
		detail,
		columns: [name, cnpj, usualType, relation, obs]
	},
	client: {
		title: 'Clientes',
		singular: 'cliente',
		sort: byName,
		create: [{ label: 'Novo cliente', href: '/form/client' }],
		api: api.clients,
		detail,
		columns: [name, cnpj, hqAddress, stateId, municipalityId, relation, obs]
	},
	contact: {
		title: 'Contatos',
		singular: 'contato',
		sort: byName,
		create: [{ label: 'Novo contato', href: '/form/contact' }],
		api: api.contacts,
		columns: [
			name,
			{ key: 'companyId', label: 'Empresa', type: 'company', width: 240, required: true },
			{ key: 'phone', label: 'Telefone', type: 'phone', width: 170 },
			{ key: 'email', label: 'E-mail', type: 'email', width: 240 },
			{ key: 'role', label: 'Cargo', type: 'text', width: 160 },
			obs
		]
	},
	contract: {
		title: 'Contratos',
		singular: 'contrato',
		sort: { key: 'startDate', direction: 'desc' },
		create: [
			{ label: 'Importar PDF', href: '/import' },
			{ label: 'Novo contrato', href: '/form/contract' }
		],
		api: api.contracts,
		columns: [
			{ key: 'startDate', label: 'Início', type: 'date', width: 130, required: true },
			{ key: 'expirationDate', label: 'Vencimento', type: 'date', width: 160 },
			{ key: 'companyId', label: 'Empresa', type: 'company', width: 240, required: true },
			{ key: 'buildingId', label: 'Imóvel', type: 'building', width: 200, required: true },
			{ key: 'startValue', label: 'Valor inicial', type: 'value', width: 170 },
			{ key: 'documentName', label: 'Documento', type: 'document', width: 160 },
			obs
		]
	},
	building: {
		title: 'Imóveis',
		singular: 'imóvel',
		sort: byName,
		create: [{ label: 'Novo imóvel', href: '/form/building' }],
		api: api.buildings,
		sum: ['income', 'expense', 'balance'],
		columns: [
			name,
			{ key: 'income', label: 'Entradas', type: 'value', width: 170, readonly: true },
			{ key: 'expense', label: 'Despesas', type: 'value', width: 170, readonly: true },
			{ key: 'balance', label: 'Resultado', type: 'value', width: 170, readonly: true },
			{ key: 'address', label: 'Endereço', type: 'text', width: 260, required: true },
			{ key: 'iptuId', label: 'Nº IPTU', type: 'text', width: 160 },
			{ key: 'insuranceInfo', label: 'Seguro', type: 'obs', width: 220 },
			{ key: 'characteristics', label: 'Características', type: 'obs', width: 220 },
			obs
		]
	},
	'transaction-type': {
		title: 'Tipos de transação',
		singular: 'tipo de transação',
		sort: byName,
		create: [{ label: 'Novo tipo', href: '/form/transaction-type' }],
		api: api.transactionTypes,
		columns: [name, movement, investment]
	}
};

// --- Cells ---

// Names for the columns that store an id
export interface Lookups {
	company: Map<number, string>;
	building: Map<number, string>;
	transactionType: Map<number, string>;
	expenseTypes: Set<number>;
}

export const emptyLookups = (): Lookups => ({
	company: new Map(),
	building: new Map(),
	transactionType: new Map(),
	expenseTypes: new Set()
});

export async function loadLookups(): Promise<Lookups> {
	const [companies, buildings, types] = await Promise.all([
		api.companies.get(),
		api.buildings.get(),
		api.transactionTypes.get()
	]);
	const names = (rows: { id: number; name: string }[]) => new Map(rows.map((r) => [r.id, r.name]));
	return {
		company: names(companies),
		building: names(buildings),
		transactionType: names(types),
		expenseTypes: new Set(types.filter((t) => t.isExpense).map((t) => t.id))
	};
}

export const isExpense = (row: Row, l: Lookups) => l.expenseTypes.has(row.transactionTypeId);

export const choiceOf = (column: Column, row: Record<string, any>) =>
	column.choices?.find((c) => Object.entries(c.set).every(([key, on]) => !!row[key] === on));

export function cellText(column: Column, row: Row, l: Lookups): string {
	if (column.when && !column.when(row)) return '-';
	const value = row[column.key];
	switch (column.type) {
		case 'kind':
			return isExpense(row, l) ? 'Despesa' : 'Entrada';
		case 'company':
		case 'building':
		case 'transactionType':
			return value == null ? '' : (l[column.type].get(value) ?? '');
		case 'choice':
		case 'companyRole':
			return choiceOf(column, row)?.label ?? '';
		case 'date':
			return formatDate(value);
		case 'value':
			return value == null || value === '' ? '' : formatMoney(value);
		default:
			return value ?? '';
	}
}

export const isRange = (column: Column) => column.type === 'date' || column.type === 'value';

const collator = new Intl.Collator('pt-BR', { numeric: true, sensitivity: 'base' });

export function sortRows(rows: Row[], column: Column, direction: Sort['direction'], l: Lookups) {
	const sign = direction === 'asc' ? 1 : -1;
	const compare = (a: string, b: string) => {
		if (column.type === 'value') return Number(a) - Number(b);
		if (column.type === 'date') return a < b ? -1 : a > b ? 1 : 0;
		return collator.compare(a, b);
	};
	return rows
		.map((row) => ({
			row,
			key: String(isRange(column) ? (row[column.key] ?? '') : cellText(column, row, l))
		}))
		.sort((a, b) => {
			// Empty cells go last in both directions
			if (!a.key !== !b.key) return a.key ? -1 : 1;
			// Ties (same day): the latest entry comes first
			return compare(a.key, b.key) * sign || b.row.id - a.row.id;
		})
		.map(({ row }) => row);
}

// --- Filters. Kept in the address, so "back" and links from other pages restore them:
//   ?companyId=3&companyId=8&date_de=2026-01-01&date_ate=2026-01-31&busca=texto

export interface Filter {
	values?: string[]; // ids for id columns, text for the others; '' = empty cell
	from?: string | null;
	to?: string | null;
}
export type Filters = Record<string, Filter>;

const ID_TYPES = ['company', 'building', 'transactionType'];

export const filterValue = (column: Column, row: Row, l: Lookups): string =>
	ID_TYPES.includes(column.type) ? String(row[column.key] ?? '') : cellText(column, row, l);

export function filterLabel(column: Column, value: string, l: Lookups): string {
	if (value === '') return '(vazio)';
	if (!ID_TYPES.includes(column.type)) return value;
	return cellText(column, { id: 0, [column.key]: Number(value) }, l);
}

const isSet = (bound: unknown) => bound !== null && bound !== undefined && bound !== '';

export const isActive = (f: Filter | undefined) =>
	!!f && (!!f.values?.length || isSet(f.from) || isSet(f.to));

export function matches(column: Column, filter: Filter, row: Row, l: Lookups): boolean {
	if (!isRange(column)) {
		return !filter.values?.length || filter.values.includes(filterValue(column, row, l));
	}
	const convert = (v: unknown) => (column.type === 'value' ? Number(v) : String(v));
	const raw = row[column.key];
	if (!isSet(raw)) return !isActive(filter);
	const value = convert(raw);
	return (
		(!isSet(filter.from) || value >= convert(filter.from)) &&
		(!isSet(filter.to) || value <= convert(filter.to))
	);
}

export function readFilters(params: URLSearchParams, columns: Column[]): Filters {
	const filters: Filters = {};
	for (const column of columns) {
		const filter: Filter = isRange(column)
			? { from: params.get(`${column.key}_de`), to: params.get(`${column.key}_ate`) }
			: { values: params.getAll(column.key) };
		if (isActive(filter)) filters[column.key] = filter;
	}
	return filters;
}

export function writeFilters(filters: Filters, search = ''): string {
	const params = new URLSearchParams();
	for (const [key, filter] of Object.entries(filters)) {
		for (const value of filter.values ?? []) params.append(key, value);
		if (isSet(filter.from)) params.set(`${key}_de`, String(filter.from));
		if (isSet(filter.to)) params.set(`${key}_ate`, String(filter.to));
	}
	if (search) params.set('busca', search);
	return params.toString();
}

// --- Export ---

// CSV the way the Brazilian Excel opens with a double click: ';' between cells, decimal comma,
// and a BOM so accents are right.
export function toCsv(columns: Column[], rows: Row[], l: Lookups): string {
	const cell = (column: Column, row: Row) => {
		if (column.type === 'value') {
			const value = row[column.key];
			return isSet(value) ? Number(value).toFixed(2).replace('.', ',') : '';
		}
		let text = cellText(column, row, l);
		// Excel would run text that starts like a formula
		if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
		return /[";\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
	};
	const lines = rows.map((row) => columns.map((column) => cell(column, row)).join(';'));
	return '\uFEFF' + [columns.map((c) => c.label).join(';'), ...lines].join('\r\n');
}
