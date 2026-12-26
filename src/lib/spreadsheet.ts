// Imported spreadsheets: reads the file in the browser, asks the API what each row means, and
// copies amounts and dates straight from the cells.
import { api, load } from '$lib/api';
import { normalize } from '$lib/format';
import type { Building, Company, Contract, Transaction, TransactionType } from '$lib/types/api';

export type ImportTable =
	| 'companies'
	| 'buildings'
	| 'types'
	| 'contacts'
	| 'contracts'
	| 'transactions';

// Something to be created. References in `data` are the id of what is registered (number) or
// the key of another item (text).
export interface ImportItem {
	key: string;
	table: ImportTable;
	data: Record<string, any>;
	row: string; // where it is in the file: '12', or 'Aba 12' if there are several sheets
	position: number; // to keep the order of the file
	source: string; // what the file has in that row
	sameAs: number | string | null; // what is new in the file is this one: its id, or key if also new
	moved: { item: ImportItem; field: string }[]; // what used it before that
	removed: boolean;
	// Of a contract in PDF: the words a value came from, or null if it has to be checked by the person
	file?: File; // the PDF of a contract
	from?: string[]; // 'contrato.pdf, página 2', when there are several files
	quotes?: { label: string; text: string | null }[];
}

export interface Registered {
	companies: Company[];
	buildings: Building[];
	types: TransactionType[];
	contracts: Contract[];
	transactions: Transaction[];
}

export interface Progress {
	step: 'files' | 'open' | 'scan' | 'entities' | 'transactions'; // 'scan': only contracts with scanned pages; 'files': several of them
	found?: string; // '4 empresas, 7 imóveis'
	done?: number;
	total?: number;
}

export interface ImportResult {
	items: ImportItem[];
	registered: Registered;
	unused: string[]; // rows with a date and an amount that became nothing
	warnings?: string[];
}

interface Line {
	sheet: number;
	row: number;
	text: string;
	dated: boolean; // has a date and an amount
}

interface Workbook {
	names: string[];
	lines: Line[];
	cells: Map<string, string | number>; // '1!B12' → text, number or 'YYYY-MM-DD'
}

const MAX_LINES = 2_000;
const ROWS_PER_REQUEST = 25; // each request has to finish in under a minute
const REQUESTS_AT_ONCE = 4;

const pad = (n: number) => String(n).padStart(2, '0');

export function parseDate(value: string | number | undefined): string | null {
	const text = String(value ?? '').trim();
	if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text;
	const match = text.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})\b/);
	if (!match) return null;
	const [d, m] = [+match[1], +match[2]];
	const y = match[3].length === 2 ? 2000 + +match[3] : +match[3];
	const date = new Date(y, m - 1, d);
	if (date.getMonth() !== m - 1 || date.getDate() !== d) return null;
	return `${y}-${pad(m)}-${pad(d)}`;
}

// Always positive: the transaction type says whether it came in or went out.
export function parseAmount(value: string | number | undefined): number | null {
	if (typeof value === 'number') return Math.round(Math.abs(value) * 100) / 100;
	let text = (value ?? '').replace(/[^\d.,]/g, '');
	if (!/\d/.test(text)) return null;
	const brazilian = text.lastIndexOf(',') > text.lastIndexOf('.');
	if (brazilian || /^\d{1,3}(\.\d{3})+$/.test(text)) {
		text = text.replace(/\./g, '').replace(',', '.');
	} else text = text.replace(/,/g, '');
	const number = Number(text);
	return Number.isNaN(number) ? null : Math.round(number * 100) / 100;
}

async function readFile(file: File): Promise<Workbook> {
	const XLSX = await import('xlsx'); // large, so only loaded here
	let book;
	try {
		book = XLSX.read(await file.arrayBuffer(), { cellNF: true });
	} catch {
		throw new Error('Não foi possível abrir o arquivo. Ele precisa ser do Excel (.xls ou .xlsx).');
	}
	const date1904 = !!book.Workbook?.WBProps?.date1904;
	const result: Workbook = { names: book.SheetNames, lines: [], cells: new Map() };

	book.SheetNames.forEach((name, index) => {
		const sheet = book.Sheets[name];
		if (!sheet['!ref'] || book.Workbook?.Sheets?.[index]?.Hidden) return;
		const range = XLSX.utils.decode_range(sheet['!ref']);
		for (let r = range.s.r; r <= range.e.r; r++) {
			const parts: string[] = [];
			let [date, amount] = [false, false];
			for (let c = range.s.c; c <= range.e.c; c++) {
				const cell = sheet[XLSX.utils.encode_cell({ r, c })];
				if (!cell || cell.t === 'e' || cell.t === 'z') continue;
				let value: string | number;
				if (cell.t === 'n' && cell.z && XLSX.SSF.is_date(String(cell.z))) {
					const d = XLSX.SSF.parse_date_code(cell.v as number, { date1904 });
					value = `${d.y}-${pad(d.m)}-${pad(d.d)}`;
				} else if (cell.t === 'n') value = Math.round((cell.v as number) * 1e4) / 1e4;
				else
					value = String(cell.v ?? '')
						.replace(/\s+/g, ' ')
						.trim();
				if (value === '') continue;
				const column = XLSX.utils.encode_col(c);
				result.cells.set(`${index + 1}!${column}${r + 1}`, value);
				parts.push(`${column}: ${value}`);
				if (parseDate(value)) date = true;
				else if (typeof value === 'number' && value !== 0) amount = true;
			}
			if (parts.length) {
				const text = `${r + 1} | ${parts.join(' | ')}`;
				result.lines.push({ sheet: index + 1, row: r + 1, text, dated: date && amount });
			}
		}
	});
	if (!result.lines.length) throw new Error('O arquivo está vazio.');
	if (result.lines.length > MAX_LINES) {
		throw new Error(`O arquivo tem mais de ${MAX_LINES} linhas. Divida em arquivos menores.`);
	}
	return result;
}

function toText(book: Workbook, lines: Line[]): string {
	return book.names
		.map((name, i) => {
			const own = lines.filter((l) => l.sheet === i + 1);
			return own.length ? `## Aba ${i + 1}: ${name}\n${own.map((l) => l.text).join('\n')}` : '';
		})
		.filter(Boolean)
		.join('\n\n');
}

// Statements repeat the same rows every month. Two of each kind and the last one are enough to
// find who and what is in the file, and keep the answer within the time limit.
function samples(lines: Line[]): Line[] {
	const kind = (l: Line) => `${l.sheet} ${l.text.replace(/\d+/g, '')}`;
	const groups = Map.groupBy(lines, kind);
	return lines.filter((l) => {
		const same = groups.get(kind(l))!;
		return same.indexOf(l) < 2 || same.at(-1) === l;
	});
}

export async function twice<T>(action: () => Promise<T>): Promise<T> {
	try {
		return await action();
	} catch {
		return action();
	}
}

export async function interpretFile(
	file: File,
	onprogress: (progress: Progress) => void
): Promise<ImportResult> {
	onprogress({ step: 'open' });
	const book = await readFile(file);
	const reading = { reading: crypto.randomUUID(), fileName: file.name };
	onprogress({ step: 'entities' });
	const [found, companies, buildings, types, contracts, transactions] = await Promise.all([
		twice(() => api.import.entities(reading, toText(book, samples(book.lines)))),
		api.companies.get(),
		api.buildings.get(),
		api.transactionTypes.get(),
		load<Contract[]>('/api/contracts'),
		load<Transaction[]>('/api/transactions') // not from the cache: it decides what is repeated
	]);
	const registered: Registered = { companies, buildings, types, contracts, transactions };

	// --- Transactions, a few rows at a time ---
	const isTransaction = (l: Line) =>
		found.transactionRows.some((r: any) => r.sheet === l.sheet && l.row >= r.from && l.row <= r.to);
	const around = book.lines.filter((l) => !isTransaction(l));
	const pending = book.lines.filter(isTransaction);
	const chunks: Line[][] = [];
	for (let i = 0; i < pending.length; i += ROWS_PER_REQUEST) {
		chunks.push(pending.slice(i, i + ROWS_PER_REQUEST));
	}
	const entities = {
		companies: found.companies,
		buildings: found.buildings,
		types: found.types,
		contracts: found.contracts
	};
	const answers: any[][] = [];
	let done = 0;
	let next = 0;
	const count = (n: number, one: string, many: string) =>
		n ? [`${n} ${n === 1 ? one : many}`] : [];
	const news = [
		...count(found.companies.length, 'empresa nova', 'empresas novas'),
		...count(found.buildings.length, 'imóvel novo', 'imóveis novos')
	].join(', ');
	const progress = () =>
		onprogress({
			step: 'transactions',
			found: news || 'nenhum cadastro novo',
			done,
			total: pending.length
		});
	async function worker() {
		while (next < chunks.length) {
			const index = next++;
			const chunk = chunks[index];
			const text = toText(
				book,
				[...around, ...chunk].sort((a, b) => a.row - b.row)
			);
			const rows = chunk.map((l) => `${l.sheet}!${l.row}`).join(', ');
			const answer = await twice(() => api.import.transactions(reading, text, entities, rows));
			answers[index] = answer.transactions;
			done += chunk.length;
			progress();
		}
	}
	progress();
	await Promise.all(Array.from({ length: REQUESTS_AT_ONCE }, worker));

	// --- What was understood, as items to review ---
	const keys = new Set<string>(
		[found.companies, found.buildings, found.types].flat().map((r: any) => r.key)
	);
	const ids = (rows: { id: number }[]) => new Set(rows.map((r) => r.id));
	const known = { company: ids(companies), building: ids(buildings), type: ids(types) };
	const ref = (value: string | null, kind: keyof typeof known) => {
		if (value === null) return null;
		if (keys.has(value)) return value;
		return known[kind].has(Number(value)) ? Number(value) : null;
	};
	const at = (cell: string | null) => (cell ? book.cells.get(cell.replace(/\$/g, '')) : undefined);
	const rowOf = (cell: string | null) => {
		const match = cell?.match(/^(\d+)!\$?[A-Z]+\$?(\d+)$/);
		if (!match) return '';
		return book.names.length > 1 ? `${book.names[+match[1] - 1]} ${match[2]}` : match[2];
	};
	const lineAt = new Map(book.lines.map((l, index) => [`${l.sheet}!${l.row}`, index]));
	const positionOf = (cell: string | null) =>
		lineAt.get(cell?.replace(/!\$?[A-Z]+\$?/, '!') ?? '') ?? Infinity;
	const sourceOf = (cell: string | null) =>
		(book.lines[positionOf(cell)]?.text ?? '')
			.split(' | ')
			.slice(1)
			.map((part) => part.replace(/^[A-Z]+: /, ''))
			.map((part) => (/^-?\d+(\.\d+)?$/.test(part) ? Number(part).toLocaleString('pt-BR') : part))
			.join(' · ');

	const items: ImportItem[] = [];
	const add = (table: ImportTable, source: any, cell: string | null, data: ImportItem['data']) =>
		items.push({
			key: source.key ?? `${table}-${items.length}`,
			table,
			data,
			row: rowOf(cell),
			position: positionOf(cell),
			source: sourceOf(cell),
			sameAs: null,
			moved: [],
			removed: false
		});

	for (const { key, cell, ...data } of found.types) add('types', { key }, cell, data);
	for (const { key, cell, ...data } of found.buildings) {
		add('buildings', { key }, cell, data);
	}
	for (const { key, cell, ...data } of found.companies) {
		// Always in one of the two tables
		add('companies', { key }, cell, {
			...data,
			isClient: data.isClient || !data.isSupplier
		});
	}
	for (const { cell, company, ...data } of found.contacts) {
		add('contacts', {}, cell, { ...data, companyId: ref(company, 'company') });
	}
	// A summary of rents is not a contract: without the start date there is nothing to register
	for (const r of found.contracts) {
		if (!parseDate(at(r.startCell))) continue;
		add('contracts', r, r.cell, {
			companyId: ref(r.company, 'company'),
			buildingId: ref(r.building, 'building'),
			startValue: parseAmount(at(r.valueCell)),
			startDate: parseDate(at(r.startCell)),
			expirationDate: parseDate(at(r.expirationCell)),
			obs: r.obs
		});
	}
	const lines = new Map(book.lines.map((l) => [`${l.sheet}!${l.row}`, l.text]));
	const names = new Map<string, string>([
		...companies.map((c): [string, string] => [String(c.id), c.name]),
		...found.companies.map((c: any): [string, string] => [c.key, c.name])
	]);
	const textOf = (r: any) => lines.get(r.valueCell.replace(/!\$?[A-Z]+\$?/, '!')) ?? '';
	sameAnswers(answers.flat(), textOf, names);
	const used = new Set<string>();
	for (const r of answers.flat()) {
		if (used.has(r.valueCell)) continue;
		used.add(r.valueCell);
		add('transactions', r, r.valueCell, {
			date: parseDate(at(r.dateCell)),
			value: parseAmount(at(r.valueCell)),
			companyId: ref(r.company, 'company'),
			transactionTypeId: ref(r.type, 'type'),
			buildingId: ref(r.building, 'building'),
			document: r.document,
			obs: r.obs
		});
	}

	const usedRows = new Set([...used].map((cell) => cell.replace(/!\$?[A-Z]+\$?/, '!')));
	const unused = book.lines
		.filter((l) => l.dated && !usedRows.has(`${l.sheet}!${l.row}`))
		.map((l) => l.text);

	items.sort((a, b) => (a.position === b.position ? 0 : a.position - b.position));
	// The same file, with new rows, may be imported every month: what is registered starts removed
	const repeated = findRegistered(items, transactions);
	for (const item of items) item.removed = !!repeated.get(item.key)?.exact;
	return { items, registered, unused };
}

// Rows are read in separate requests, which may understand equal rows differently: rows with the
// same words get what most of them got. The company only when its name is in those words, because
// "TED RECEBIDA" alone may be of anyone.
function sameAnswers(rows: any[], textOf: (row: any) => string, names: Map<string, string>) {
	const letters = (text: string) => normalize(text).replace(/[^a-z]+/g, ' ');
	for (const [words, group] of Map.groupBy(rows, (r) => letters(textOf(r)))) {
		const most = (field: string) => {
			const answers = [...Map.groupBy(group, (r) => r[field])];
			return answers.reduce((a, b) => (b[1].length > a[1].length ? b : a))[0];
		};
		const company = most('company');
		const written = letters(names.get(company) ?? '')
			.split(' ')
			.some((word) => word.length > 3 && words.includes(word));
		if (written) for (const row of group) row.company = company;
		if (written || new Set(group.map((r) => r.company)).size === 1) {
			const type = most('type');
			for (const row of group) row.type = type;
		}
	}
}

// Which transactions of the file are already registered: same date, same amount and same company,
// compared here, with no help from the model. Two equal rows in the file need two equal
// transactions registered. `exact` is false when only the date and the amount are the same.
export function findRegistered(items: ImportItem[], saved: Transaction[]) {
	const cents = (value: unknown) => Math.round(Number(value) * 100);
	const free = Map.groupBy(saved, (t) => `${t.date} ${cents(t.value)}`);
	const result = new Map<string, { transaction: Transaction; exact: boolean }>();
	const rows = items.filter((i) => i.table === 'transactions' && i.data.date && i.data.value);
	const candidates = (i: ImportItem) => free.get(`${i.data.date} ${cents(i.data.value)}`) ?? [];
	for (const item of rows) {
		const list = candidates(item);
		const index = list.findIndex((t) => t.companyId === item.data.companyId);
		if (index < 0) continue;
		result.set(item.key, { transaction: list.splice(index, 1)[0], exact: true });
	}
	for (const item of rows) {
		const [transaction] = result.has(item.key) ? [] : candidates(item);
		if (transaction) result.set(item.key, { transaction, exact: false });
	}
	return result;
}

export const sameName = (a: unknown, b: unknown) =>
	normalize(String(a ?? '')) === normalize(String(b ?? ''));
