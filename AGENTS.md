# AGENTS.md — incorporadora-manager

This file documents the repository conventions for agentic coding tools.

## Tech Stack

- **Framework:** SvelteKit 2 (Svelte 5 runes API), single-page app (`adapter-static`, `ssr = false`)
- **API:** Hono in `api/` (Lambda behind CloudFront in AWS, `api/dev.ts` locally); see MIGRATION.md
- **Language:** TypeScript (strict mode)
- **Database:** PostgreSQL (local, docker) / Aurora DSQL (AWS) + Drizzle ORM
- **Auth:** JWT (jsonwebtoken) + bcryptjs
- **Styling:** Scoped `<style>` + CSS custom properties (dark theme)
- **Package manager:** Bun (bun.lock), also compatible with npm

## Build / Lint / Test Commands

| Command                   | Purpose                                                                               |
| ------------------------- | ------------------------------------------------------------------------------------- |
| `npm run dev`             | Start dev server (vite dev)                                                           |
| `npm run build`           | Production build (vite build)                                                         |
| `npm run preview`         | Preview production build                                                              |
| `npm run start`           | Start production server                                                               |
| `npm run check`           | Type-check (`svelte-check`)                                                           |
| `npm run check:watch`     | Type-check in watch mode                                                              |
| `npm run format`          | Format all files with Prettier                                                        |
| `npm run lint`            | Prettier check + ESLint                                                               |
| `make run`                | Postgres in docker + migrations + API + Vite                                          |
| `make migration name=x`   | New migration in `drizzle/` after editing the schema                                  |
| `make deploy dev\|prod`   | Migrate that stack's DB, apply infra, upload site                                     |
| `make copy-railway-local` | Wipe local DB, copy Railway into it, verify (also `copy-local-prod`, `copy-prod-dev`) |

Never use `drizzle-kit push`. Write code that also runs on Aurora DSQL: identity columns (no
`serial`), one DDL statement per transaction, ≤ 3,000 rows modified per transaction, every
write through `write()` from `api/src/db/index.ts` (transaction + retry on 40001/OC000).
| `npx svelte-kit sync` | Generate SvelteKit types |

**No test framework is installed** — there are zero tests in the repo. Do not write tests unless explicitly asked.

## Project Structure

```
api/src/
  app.ts             - Hono app: auth middleware and routes
  db/                - Drizzle schema, client, error mapping
  routes/            - One file per resource; crud.ts is the generic one, pages.ts the home page data
  history.ts         - History recording and undo (an import is one entry with all its rows)
  interpret.ts       - Reads spreadsheets and contracts with Amazon Ergo on Bedrock (prompts and answer format)
  ocr.ts             - Text of scanned pages, with Amazon Textract
  usage.ts           - Records what each paid call cost
  documents.ts       - Links to send and open the PDF of a contract (S3; local/documents when local)
src/
  app.css            - Theme colors, text size, shared .btn styles
  lib/
    api.ts           - Client-side fetch wrapper with caching
    tables.ts        - Columns, order, filters, totals and CSV of every table
    dates.ts         - Local dates ('YYYY-MM-DD') and period shortcuts
    toast.svelte.ts  - Notifications, with undo
    trail.svelte.ts  - The way back ("Voltar" button)
    history.ts       - History entries as readable text
    spreadsheet.ts   - Imported Excel files: cells, and what the model understood as rows to review
    contractPdf.ts   - Imported contracts in PDF: text, and what the model understood, to review
    contractPdfs.ts  - Several contracts at once, in one review with nothing repeated
    documents.ts     - Sends the PDF of a contract
    types/           - Shared TypeScript types
    components/      - Reusable Svelte components
  routes/
    +page.svelte     - Home (totals, warnings, charts)
    form/[form]/     - Registration forms
    table/[table]/   - Tables
    company/[id]/    - One company: totals, contacts, contracts, last transactions
    import/          - Import an Excel file or a contract in PDF: review, correct, remove, then save
    settings/        - Text size, theme, links to the rarely used pages
    ai-cost/         - What reading the imported files cost (table ai_usage)
    history/, users/ - History; who has access and invites
    report/          - Redirects from the old reports to filtered tables
    register/, confirm-password/
```

## UX rules

The main user is an older administrator used to Excel.

- All visible text, API errors included, is in plain Portuguese.
- Font sizes in `rem` (the text size setting changes the root); click targets at least 44px.
- Nothing is saved by accident: tables are read-only and a row opens a form with Salvar/Cancelar.
- Writes return `historyId`; show the result with `showToast(message, { historyId })`, which offers
  "Desfazer", instead of asking for confirmation first.
- Never get a date from `toISOString()` (UTC); use `today()` / `toDateString()` in the site and
  `localDate()` in the API.
- Every number on the home page links to the filtered table that explains it.
- Animations are short (≤ 250 ms, charts 600 ms) and respect reduced motion: Svelte transitions take
  their options from `motion()`, CSS ones are covered by `app.css`. No View Transitions and no
  fading of whole pages: users saw the screen flash white with them.
- Every page has a way back: the "Voltar" button comes from `trail.svelte.ts`. A new page needs its
  name and parent in `screenOf()`; do not add back buttons to the pages themselves.
- Check pages at 390px wide: no sideways scrolling.

## Code Style Guidelines

### Imports

- Use `$lib/` alias for imports from `src/lib/` (e.g., `import { db } from '$lib/db'`)
- Use `$app/` alias for SvelteKit app modules (e.g., `$app/navigation`, `$app/state`)
- Use `$env/dynamic/private` for private env vars
- Use relative imports (`'./foo'`, `'../bar'`) only for sibling/parent files
- Prefer named exports for functions and types; default exports only for Svelte components
- Barrel exports are not used (src/lib/index.ts exists but is empty)

### Formatting (Prettier)

- Tabs for indentation
- Single quotes
- No trailing commas
- Print width: 100
- Svelte files use the Svelte parser

### Naming Conventions

| Element                   | Convention                                     | Examples                                       |
| ------------------------- | ---------------------------------------------- | ---------------------------------------------- |
| TS/JS files               | `camelCase.ts`                                 | `auth.ts`, `api.ts`, `sortComparators.ts`      |
| Svelte files              | `PascalCase.svelte`                            | `CustomInput.svelte`, `LoginScreen.svelte`     |
| SvelteKit routes          | `+page.svelte`, `+server.ts`, `+layout.svelte` | Standard                                       |
| Variables / functions     | `camelCase`                                    | `hashPassword`, `filterText`                   |
| Types / interfaces        | `PascalCase`                                   | `MenuItem`, `FormFieldDefinition`, `ColumnDef` |
| DB tables (code)          | `camelCase`                                    | `transactionType`, `whitelistEntry`            |
| DB tables / columns (SQL) | `snake_case`                                   | `transaction_type`, `password_hash`            |
| CSS custom properties     | `--kebab-case`                                 | `--bg-color-2`, `--border-color-1`             |
| Constants                 | `SCREAMING_SNAKE_CASE`                         | `SALT_ROUNDS`                                  |

### TypeScript

- `strict: true` in tsconfig
- Use `type` keyword for type imports: `import type { Foo } from './bar'`
- Derive DB types from Drizzle schema using `InferSelectModel<typeof table>`
- Export DB types in `src/lib/types/api.ts`
- Prefer interfaces for object shapes, types for unions/utility types
- Use `any` sparingly; `@typescript-eslint/no-explicit-any` is **off** so it's allowed

### Svelte 5 (Runes API)

- **Reactive state:** `let x = $state(value)` — replaces Svelte 4 `let`
- **Computed values:** `let x = $derived(expr)` or `$derived.by(() => { ... })` — replaces `$:`
- **Side effects:** `$effect(() => { ... })` — replaces `$:` reactive blocks
- **Props:** `let { prop1, prop2 } = $props<{ prop1: string; prop2?: number }>()`
- **Two-way binding:** `let value = $bindable()` for parent `bind:value`
- **Slots:** `{@render children()}` with `{#snippet name()}...{/snippet}`
- **Event handlers:** `onclick={handler}` (not `on:click`)
- **Component script tag:** always `<script lang="ts">`
- **Generic components:** `<script lang="ts" generics="T extends ...">`

### REST API Endpoints (+server.ts)

Each file exports named functions: `GET`, `POST`, `PATCH`, `DELETE`.

Pattern for mutation handlers:

1. Read `locals.user?.userId`, return `401` if missing
2. Parse `request.json()`
3. Validate inputs (return `400` with `{ error: message }`)
4. Optionally fetch existing record (for history)
5. Perform DB operation via Drizzle
6. Call `recordHistory()` with `{ userId, action, tableName, rowId, changes, description }`
7. Return `json(result, { status: 201 })` for creates, `json(result)` for updates

### Error Handling

- **API endpoints:** Wrap logic in `try/catch`, return `json({ error: message }, { status })`
  - Status codes: `400` (bad request), `401` (unauthorized), `404` (not found), `409` (conflict/duplicate), `500` (server error)
- **DB errors:** Use `getDbErrorMessage(error)` from `$lib/db/errors` which maps PostgreSQL codes:
  - `23505` — unique constraint violation (Portuguese messages per constraint name)
  - `23503` — foreign key violation
  - Returns `null` for unmapped errors, fall back to a generic message
- **Auth:** `verifyToken()` returns `null` on failure instead of throwing
- **Client-side:** API calls use try/catch, errors surfaced as `feedback` state with `{ message, type: 'success' | 'error' }`
- **History recording:** Failures caught and logged via `console.error` (non-blocking `.catch()`)

### Database (Drizzle ORM)

- Schema defined in `src/lib/db/schema.ts` using `pgTable()`
- Column names in code use `camelCase`, SQL names use `snake_case` (first arg to each column)
- Always call `.notNull()` on required columns
- Primary keys: `serial('id').primaryKey()`
- Foreign keys: `.references(() => otherTable.id)`
- Unique constraints: `unique('constraint_name').on(t.col1, t.col2)` for multi-column
- Query builder patterns: `db.select().from(table).where(eq(table.col, value))`
- Client initialized in `src/lib/db/index.ts`: `drizzle(postgres(env.DATABASE_URL!), { schema })`

### Client-side API (`src/lib/api.ts`)

- In-memory cache (`Map<string, Promise<any>>`) for GET requests
- Auto-invalidates cache on non-GET mutations
- Handles 401 by clearing token and reloading
- Auth token from `localStorage` for client-side, cookies for SSR
- Usage: `api.buildings.get()`, `api.transactions.post(data)`, `api.clients.patch(id, data)`, etc.

### Styles

- Scoped `<style>` blocks in each Svelte component
- CSS custom properties for consistent theming (`--bg-color-*`, `--border-color-*`, `--text-color-*`)
- Dark theme via `src/app.css`
- Use existing variables rather than hardcoding colors

### Git / Commit

- No conventional commits standard — use descriptive Portuguese or English messages
- `.env` is gitignored — copy `.env.example` to `.env`
