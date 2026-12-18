// Applies drizzle/*.sql (from `drizzle-kit generate`) to the local database or Aurora DSQL.
//   bun scripts/migrate.ts local|prod|dev
// DSQL allows one DDL statement per transaction, so each statement runs (and is recorded in
// _migrations) on its own; a failed run can simply be re-run. On DSQL, CREATE INDEX becomes
// CREATE INDEX ASYNC and foreign keys added by ALTER TABLE get NOT VALID (tables are empty
// then; new rows are still checked).
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { isDsql, open, parseDatabase } from './target.ts';

const DIR = join(import.meta.dir, '..', 'drizzle');
const target = parseDatabase(process.argv[2], 'bun scripts/migrate.ts local|prod|dev');
if (target === 'railway') {
	console.error('Railway is never migrated.');
	process.exit(2);
}
const dsql = isDsql(target);
const sql = await open(target);

function forDsql(statement: string): string {
	// IF NOT EXISTS: a run that stopped while the index was being built can be repeated.
	let s = statement.replace(
		/^CREATE (UNIQUE )?INDEX (?!ASYNC)/i,
		'CREATE $1INDEX ASYNC IF NOT EXISTS '
	);
	if (/^ALTER TABLE .* ADD CONSTRAINT .* FOREIGN KEY/is.test(s) && !/NOT VALID\s*$/i.test(s)) {
		s = `${s} NOT VALID`;
	}
	return s;
}

// postgres-js reconnects forever when the connection drops, without an error: give up instead.
// Running the migration again is safe, it continues after the last recorded statement.
async function within<T>(seconds: number, work: PromiseLike<T>): Promise<T> {
	let timer: ReturnType<typeof setTimeout> | undefined;
	const timeout = new Promise<never>((_, reject) => {
		timer = setTimeout(
			() => reject(new Error(`no answer from ${target} in ${seconds} s, run it again`)),
			seconds * 1000
		);
	});
	try {
		return await Promise.race([work, timeout]);
	} finally {
		clearTimeout(timer);
	}
}

// On DSQL indexes are built in the background. A unique index fails there (not in the statement)
// when the data has duplicates, and stays behind as invalid.
async function waitForIndex(name: string) {
	for (;;) {
		const [index] = await within(
			30,
			sql`SELECT i.indisvalid AS valid, (
					SELECT j.status || ': ' || coalesce(j.details, '') FROM sys.jobs j
					WHERE j.object_id::text = i.indexrelid::text AND j.status IN ('failed', 'cancelled')
					LIMIT 1
				) AS error
				FROM pg_index i JOIN pg_class c ON c.oid = i.indexrelid
				WHERE c.relname = ${name}`
		);
		if (index?.valid) return;
		if (!index || index.error) {
			throw new Error(
				`index ${name}: ${index?.error ?? 'not found'}\n` +
					`Fix the data, DROP INDEX ${name}, then run the migration again.`
			);
		}
		await new Promise((r) => setTimeout(r, 1000));
	}
}

try {
	await sql`CREATE TABLE IF NOT EXISTS _migrations (
		name text PRIMARY KEY,
		applied_at timestamp DEFAULT now() NOT NULL
	)`;
	const done = new Set((await sql`SELECT name FROM _migrations`).map((r) => r.name as string));

	const files = readdirSync(DIR)
		.filter((f) => f.endsWith('.sql'))
		.sort();
	let applied = 0;
	for (const file of files) {
		const statements = readFileSync(join(DIR, file), 'utf8')
			.split('--> statement-breakpoint')
			.map((s) => s.trim().replace(/;$/, ''))
			.filter(Boolean);
		for (const [i, raw] of statements.entries()) {
			const name = `${file}#${i + 1}`;
			if (done.has(name)) continue;
			const statement = dsql ? forDsql(raw) : raw;
			await within(
				120,
				sql.begin((tx) => tx.unsafe(statement))
			);
			const index = statement.match(/^CREATE (?:UNIQUE )?INDEX ASYNC IF NOT EXISTS "?(\w+)/i)?.[1];
			if (index) await waitForIndex(index);
			await within(30, sql`INSERT INTO _migrations (name) VALUES (${name})`);
			applied++;
			console.log(`applied ${name}`);
		}
	}
	console.log(`${target}: ${applied} statement(s) applied, ${done.size} already there`);
} catch (err) {
	console.error((err as Error).message);
	process.exitCode = 1;
} finally {
	await sql.end({ timeout: 5 });
}
process.exit();
