// Local API server for `make run`: serves the Hono app with Bun.serve against the local
// Postgres in docker. Vite proxies /api to this port. Bun loads .env itself.
const PORT = 8787;

// Env must be final before the app is imported: the DB client is created at import time
// (the ceumusic bug). Refuse anything but a local database, so a stale .env can never point
// the dev server at production.
process.env.DATABASE_URL ??= 'postgres://postgres:postgres@localhost:5433/incorporadora';
const host = new URL(process.env.DATABASE_URL).hostname;
if (!['localhost', '127.0.0.1', '::1'].includes(host)) {
	console.error(`[api] DATABASE_URL must point to localhost, not ${host}. Fix .env.`);
	process.exit(1);
}
process.env.JWT_SECRET ??= 'local-dev-secret';

// Documents stay on this machine, not in S3 (see src/documents.ts)
delete process.env.DOCUMENTS_BUCKET;

const { app } = await import('./src/app.ts');
const { LOCAL_PATH } = await import('./src/documents.ts');

async function localDocument(request: Request, key: string) {
	if (!/^contracts\/[\w-]+\.pdf$/.test(key)) return new Response(null, { status: 404 });
	const file = Bun.file(`${import.meta.dir}/../local/documents/${key}`);
	if (request.method === 'PUT') {
		await Bun.write(file, await request.arrayBuffer());
		return new Response();
	}
	if (!(await file.exists())) return new Response('Arquivo não encontrado', { status: 404 });
	return new Response(file);
}

Bun.serve({
	port: PORT,
	fetch(request) {
		const { pathname } = new URL(request.url);
		if (!pathname.startsWith(LOCAL_PATH)) return app.fetch(request);
		return localDocument(request, pathname.slice(LOCAL_PATH.length));
	}
});
console.log(`[api] http://localhost:${PORT}`);

export {};
