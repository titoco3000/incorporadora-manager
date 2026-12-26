// /api/import — spreadsheets and contracts in PDF: what is in them (nothing is saved), and saving what was confirmed.
import { Hono, type Context } from 'hono';
import { desc, eq, sql } from 'drizzle-orm';
import { db, write, type Tx } from '../db/index.ts';
import * as schema from '../db/schema.ts';
import { getDbErrorMessage } from '../db/errors.ts';
import { recordHistory } from '../history.ts';
import type { Env } from '../env.ts';

const app = new Hono<Env>();

// Loaded only when used: the Bedrock library would double the time the Lambda takes to start
const interpret = () => import('../interpret.ts');

const MAX_TEXT = 600_000;
const MAX_IMAGE = 5_500_000; // base64; the Lambda takes at most 6 MB per request
const MAX_ROWS = 2_000; // DSQL: at most 3,000 rows modified per transaction

const TOO_BIG = 'O arquivo é muito grande. Divida em arquivos menores.';
const UNREADABLE = 'Não foi possível entender o arquivo. Tente de novo.';

function readingOf(c: Context<Env>, body: { reading?: unknown; fileName?: unknown }) {
	const text = (value: unknown) => String(value ?? '').slice(0, 200);
	return { id: text(body.reading), fileName: text(body.fileName), userId: c.get('user')!.userId };
}

app.post('/entities', async (c) => {
	const { sheet, ...body } = await c.req.json();
	if (typeof sheet !== 'string' || !sheet) return c.json({ error: 'O arquivo está vazio' }, 400);
	if (sheet.length > MAX_TEXT) return c.json({ error: TOO_BIG }, 400);
	try {
		return c.json(await (await interpret()).readEntities(readingOf(c, body), sheet));
	} catch (error) {
		console.error(error);
		return c.json({ error: UNREADABLE }, 502);
	}
});

app.post('/transactions', async (c) => {
	const { sheet, entities, rows, ...body } = await c.req.json();
	if (typeof sheet !== 'string' || typeof rows !== 'string') {
		return c.json({ error: UNREADABLE }, 400);
	}
	if (sheet.length > MAX_TEXT) return c.json({ error: TOO_BIG }, 400);
	try {
		const { readTransactions } = await interpret();
		return c.json(await readTransactions(readingOf(c, body), sheet, entities, rows));
	} catch (error) {
		console.error(error);
		return c.json({ error: UNREADABLE }, 502);
	}
});

// A scanned page (JPEG in base64) of a contract: its text
app.post('/page', async (c) => {
	const { image, ...body } = await c.req.json();
	if (typeof image !== 'string' || !image) return c.json({ error: UNREADABLE }, 400);
	if (image.length > MAX_IMAGE) return c.json({ error: TOO_BIG }, 400);
	try {
		const { readPage } = await import('../ocr.ts');
		return c.json({ text: await readPage(readingOf(c, body), Buffer.from(image, 'base64')) });
	} catch (error) {
		console.error(error);
		return c.json({ error: UNREADABLE }, 502);
	}
});

app.post('/contract', async (c) => {
	const { text, ...body } = await c.req.json();
	if (typeof text !== 'string' || !text) return c.json({ error: 'O arquivo está vazio' }, 400);
	if (text.length > MAX_TEXT) return c.json({ error: TOO_BIG }, 400);
	try {
		return c.json(await (await interpret()).readContract(readingOf(c, body), text));
	} catch (error) {
		console.error(error);
		return c.json({ error: UNREADABLE }, 502);
	}
});

// What reading the files cost, in US dollars: by month and by file, latest first.
app.get('/cost', async (c) => {
	const { aiUsage, user } = schema;
	const cost = sql<number>`sum(${aiUsage.cost})::float`;
	const month = sql<string>`substr((${aiUsage.createdAt} - interval '3 hours')::text, 1, 7)`; // Brazil
	const [months, readings] = await Promise.all([
		db
			.select({ month, cost, files: sql<number>`count(distinct ${aiUsage.reading})::int` })
			.from(aiUsage)
			.groupBy(month)
			.orderBy(desc(month))
			.limit(12),
		db
			.select({
				id: aiUsage.reading,
				fileName: sql<string>`max(${aiUsage.fileName})`,
				person: sql<string | null>`max(coalesce(${user.name}, ${user.email}))`,
				date: sql<string>`(min(${aiUsage.createdAt}) - interval '3 hours')::text`,
				calls: sql<number>`count(*)::int`,
				cost
			})
			.from(aiUsage)
			.leftJoin(user, eq(user.id, aiUsage.userId))
			.groupBy(aiUsage.reading)
			.orderBy(desc(sql`min(${aiUsage.createdAt})`))
			.limit(50)
	]);
	return c.json({ months, readings });
});

// --- Saving ---

type Input = Record<string, any>;

class InvalidImport extends Error {}

const clean = (value: any) => (typeof value === 'string' ? value.trim() || null : (value ?? null));

function required(value: any, label: string) {
	const result = clean(value);
	if (result === null) throw new InvalidImport(`Falta preencher: ${label}`);
	return result;
}

// Rows point to each other by the id of what exists or by the key of what is being created.
async function save(tx: Tx, body: Record<string, Input[]>) {
	const rows = (name: string) => body[name] ?? [];
	const ids = new Map<string, number>();
	const ref = (value: any): number | null => {
		if (typeof value === 'number') return value;
		return clean(value) === null ? null : (ids.get(value) ?? null);
	};
	const saved: Record<string, any[]> = {};

	async function insert(table: any, name: string, values: Input[]) {
		saved[name] = values.length ? await tx.insert(table).values(values).returning() : [];
	}
	// Names are unique, so they tell which new row got which id
	async function insertNamed(table: any, name: string, input: Input[], values: Input[]) {
		await insert(table, name, values);
		const byName = new Map(saved[name].map((r) => [r.name, r.id]));
		input.forEach((r, i) => ids.set(r.key, byName.get(values[i].name)!));
	}

	const types = rows('types');
	await insertNamed(
		schema.transactionType,
		'transaction_type',
		types,
		types.map((r) => ({
			name: required(r.name, 'nome do tipo'),
			isExpense: !!r.isExpense,
			isInvestment: !!r.isExpense && !!r.isInvestment
		}))
	);

	const buildings = rows('buildings');
	await insertNamed(
		schema.building,
		'building',
		buildings,
		buildings.map((r) => ({
			name: required(r.name, 'nome do imóvel'),
			address: required(r.address, 'endereço do imóvel'),
			iptuId: clean(r.iptuId),
			characteristics: clean(r.characteristics)
		}))
	);

	// The last type used with a company is the one suggested in the forms
	const transactions = rows('transactions');
	const usualType = new Map(transactions.map((r) => [r.companyId, r.transactionTypeId]));
	const companies = rows('companies');
	await insertNamed(
		schema.company,
		'company',
		companies,
		companies.map((r) => ({
			name: required(r.name, 'nome da empresa'),
			isSupplier: !!r.isSupplier,
			isClient: !!r.isClient,
			cnpj: clean(r.cnpj),
			hqAddress: clean(r.hqAddress),
			obs: clean(r.obs),
			transactionTypeId: ref(usualType.get(r.key))
		}))
	);

	await insert(
		schema.contact,
		'contact',
		rows('contacts').map((r) => ({
			name: required(r.name, 'nome do contato'),
			companyId: required(ref(r.companyId), 'empresa do contato'),
			email: clean(r.email),
			phone: clean(r.phone),
			role: clean(r.role)
		}))
	);
	await insert(
		schema.contract,
		'contract',
		rows('contracts').map((r) => ({
			startDate: required(r.startDate, 'início do contrato'),
			expirationDate: clean(r.expirationDate),
			companyId: required(ref(r.companyId), 'empresa do contrato'),
			buildingId: required(ref(r.buildingId), 'imóvel do contrato'),
			startValue: clean(r.startValue),
			obs: clean(r.obs),
			documentKey: clean(r.documentKey),
			documentName: clean(r.documentName)
		}))
	);
	await insert(
		schema.transaction,
		'transaction',
		transactions.map((r) => ({
			date: required(r.date, 'data do lançamento'),
			value: required(r.value, 'valor do lançamento'),
			companyId: required(ref(r.companyId), 'empresa do lançamento'),
			transactionTypeId: required(ref(r.transactionTypeId), 'tipo do lançamento'),
			buildingId: ref(r.buildingId),
			document: clean(r.document),
			obs: clean(r.obs)
		}))
	);
	return saved;
}

app.post('/', async (c) => {
	const userId = c.get('user')!.userId;
	const { fileName, ...body } = await c.req.json();
	const count = Object.values(body).reduce<number>((n, r) => n + (r as Input[]).length, 0);
	if (!count) return c.json({ error: 'Não há nada para importar' }, 400);
	if (count > MAX_ROWS) return c.json({ error: TOO_BIG }, 400);
	try {
		const entry = await write(async (tx) => {
			const saved = await save(tx, body);
			// One entry for everything, so one "Desfazer" removes the whole import
			return recordHistory(tx, {
				userId,
				action: 'CREATE',
				tableName: 'import',
				rowId: 0,
				changes: { after: saved },
				description: `Importação de ${fileName}: ${count} ${count === 1 ? 'registro' : 'registros'}`
			});
		});
		return c.json({ historyId: entry.id, count }, 201);
	} catch (error) {
		if (error instanceof InvalidImport) return c.json({ error: error.message }, 400);
		const message = getDbErrorMessage(error);
		if (message) return c.json({ error: message }, 409);
		console.error(error);
		return c.json({ error: 'Não foi possível importar. Nada foi gravado.' }, 500);
	}
});

export default app;
