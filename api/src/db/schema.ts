// Database schema. Shared by the API, the migrations (drizzle-kit generate) and the copy script.
// Aurora DSQL has no `serial`: ids are identity columns, which DSQL requires to be bigint
// (references are bigint too). mode 'number': JS numbers, not strings, like before.
// CACHE 1 keeps ids sequential (DSQL accepts only 1 or >= 65536). BY DEFAULT (not ALWAYS) so undo and the copy
// script can insert rows with their original id.
import { sql, type AnyColumn } from 'drizzle-orm';
import {
	pgTable,
	text,
	boolean,
	bigint,
	date,
	numeric,
	unique,
	uniqueIndex,
	timestamp,
	jsonb
} from 'drizzle-orm/pg-core';

const int = (name: string) => bigint(name, { mode: 'number' });
const id = () => int('id').primaryKey().generatedByDefaultAsIdentity({ cache: 1 });

// Names are unique ignoring case, accents and surrounding spaces: 'Água' = 'agua '.
// translate() also covers accented capitals, which lower() leaves alone in DSQL's C collation.
const uniqueName = (index: string, name: AnyColumn) =>
	uniqueIndex(index).on(
		sql`(lower(translate(btrim(${name}), 'ÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇÑáàâãäéèêëíìîïóòôõöúùûüçñ', 'aaaaaeeeeiiiiooooouuuucnaaaaaeeeeiiiiooooouuuucn')))`
	);

export const transactionType = pgTable(
	'transaction_type',
	{
		id: id(),
		name: text('name').notNull(),
		isExpense: boolean('is_expense').default(true).notNull(),
		// Only for expenses. Empty means no: DSQL adds columns without NOT NULL or DEFAULT.
		isInvestment: boolean('is_investment')
	},
	(t) => [uniqueName('transaction_type_name_ci_unique', t.name)]
);

export const building = pgTable(
	'building',
	{
		id: id(),
		name: text('name').notNull().unique(),
		address: text('address').notNull(),
		iptuId: text('iptu_id'),
		insuranceInfo: text('insurance_info'),
		characteristics: text('characteristics'),
		obs: text('obs')
	},
	(t) => [uniqueName('building_name_ci_unique', t.name)]
);

export const company = pgTable(
	'company',
	{
		id: id(),
		name: text('name').notNull().unique(),
		cnpj: text('cnpj'),
		hqAddress: text('hq_address'),
		stateId: text('state_id'),
		municipalityId: text('municipality_id'),
		transactionTypeId: int('transaction_type_id').references(() => transactionType.id),
		isSupplier: boolean('is_supplier').default(false).notNull(),
		isClient: boolean('is_client').default(false).notNull(),
		obs: text('obs')
	},
	(t) => [uniqueName('company_name_ci_unique', t.name)]
);

export const contract = pgTable('contract', {
	id: id(),
	startDate: date('start_date').notNull(),
	buildingId: int('building_id')
		.references(() => building.id)
		.notNull(),
	companyId: int('company_id')
		.references(() => company.id)
		.notNull(),
	startValue: numeric('start_value', { precision: 12, scale: 2 }),
	expirationDate: date('expiration_date'),
	obs: text('obs'),
	// The signed PDF: where it is in S3 (api/src/documents.ts) and the name the file had
	documentKey: text('document_key'),
	documentName: text('document_name')
});

export const contact = pgTable('contact', {
	id: id(),
	name: text('name').notNull(),
	email: text('email'),
	phone: text('phone'),
	role: text('role'),
	companyId: int('company_id')
		.references(() => company.id)
		.notNull(),
	obs: text('obs')
});

export const user = pgTable('user', {
	id: id(),
	email: text('email').notNull().unique(),
	passwordHash: text('password_hash').notNull(),
	googleId: text('google_id'),
	name: text('name'),
	createdAt: timestamp('created_at').defaultNow().notNull(),
	// Access removed. Users are never deleted: the history points to them.
	disabledAt: timestamp('disabled_at')
});

export const whitelistEntry = pgTable('whitelist_entry', {
	id: id(),
	email: text('email').notNull().unique(),
	addedById: int('added_by_id').references(() => user.id),
	createdAt: timestamp('created_at').defaultNow().notNull()
});

export const historyEntry = pgTable('history_entry', {
	id: id(),
	userId: int('user_id')
		.references(() => user.id)
		.notNull(),
	action: text('action').notNull(),
	tableName: text('table_name').notNull(),
	rowId: int('row_id').notNull(),
	changes: jsonb('changes'),
	description: text('description').notNull(),
	undoneByUserId: int('undone_by_user_id').references(() => user.id),
	undoneAt: timestamp('undone_at'),
	createdAt: timestamp('created_at').defaultNow().notNull()
});

export const transaction = pgTable(
	'transaction',
	{
		id: id(),
		transactionTypeId: int('transaction_type_id')
			.references(() => transactionType.id)
			.notNull(),
		value: numeric('value', { precision: 12, scale: 2 }).notNull(),
		companyId: int('company_id')
			.references(() => company.id)
			.notNull(),
		date: date('date').notNull(),
		buildingId: int('building_id').references(() => building.id),
		document: text('document'),
		obs: text('obs')
	},
	(t) => [unique('document_company_unique').on(t.document, t.companyId)]
);

// What each call to the language model used (Importar arquivo). Calls of one file share `reading`.
// `cost` is kept as calculated at the time, in US dollars, so a new price does not change the past.
// Not a reference to user: this table stays out of the copies between databases.
export const aiUsage = pgTable('ai_usage', {
	id: id(),
	reading: text('reading').notNull(),
	fileName: text('file_name').notNull(),
	userId: int('user_id').notNull(),
	model: text('model').notNull(),
	inputTokens: int('input_tokens').notNull(), // all of them, read from the cache or not
	outputTokens: int('output_tokens').notNull(),
	cost: numeric('cost', { precision: 12, scale: 6 }).notNull(),
	createdAt: timestamp('created_at').defaultNow().notNull()
});
