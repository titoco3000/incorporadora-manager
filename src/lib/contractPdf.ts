// Imported contracts: takes the text out of the PDF in the browser (scanned pages go
// to the API as images), asks the API what it says, and
// gives back the same kind of items as a spreadsheet, to be reviewed.
import { api, load } from '$lib/api';
import { formatDate } from '$lib/dates';
import { checkDocument } from '$lib/documents';
import { formatMoney, normalize } from '$lib/format';
import {
	parseDate,
	twice,
	type ImportItem,
	type ImportResult,
	type ImportTable,
	type Progress
} from '$lib/spreadsheet';
import type { Contract } from '$lib/types/api';

type Page = import('pdfjs-dist').PDFPageProxy;
type Reading = { reading: string; fileName: string };

// A page with an image and less than this is a scan: signature stamps add a few words to it
const MIN_LETTERS = 300;
const LONG_SIDE = 2400; // pixels of a scanned page: 200 dpi in A4
const PAGES_AT_ONCE = 3;

const letters = (text: string) => normalize(text).replace(/[^a-z0-9]/g, '');

// Scanners often use JBIG2, fax or JPEG 2000 images, and these decoders are separate files
const decoders: Record<string, () => Promise<{ default: string }>> = {
	'jbig2.wasm': () => import('pdfjs-dist/wasm/jbig2.wasm?url'),
	'openjpeg.wasm': () => import('pdfjs-dist/wasm/openjpeg.wasm?url')
};
class Decoders {
	async fetch({ filename }: { filename: string }) {
		const url = await decoders[filename]?.();
		if (!url) throw new Error(`${filename} not available`);
		return new Uint8Array(await (await fetch(url.default)).arrayBuffer());
	}
}

async function toJpeg(page: Page): Promise<string> {
	const { width, height } = page.getViewport({ scale: 1 });
	const viewport = page.getViewport({ scale: LONG_SIDE / Math.max(width, height) });
	const canvas = document.createElement('canvas');
	canvas.width = Math.round(viewport.width);
	canvas.height = Math.round(viewport.height);
	// 'print' keeps working if the person changes to another tab meanwhile
	await page.render({ canvas, viewport, intent: 'print' }).promise;
	const image = canvas.toDataURL('image/jpeg', 0.8);
	canvas.width = canvas.height = 0; // frees the memory now
	return image.slice(image.indexOf(',') + 1);
}

// Fields copied letter by letter from the contract
const EXACT = { cnpj: 'CNPJ', iptuId: 'Nº IPTU', phone: 'Telefone', email: 'E-mail' };

interface PdfText {
	pages: string[];
	scanned: number[]; // page numbers read from the image
	failed: number[]; // scanned, but could not be read
}

async function readPages(
	file: File,
	reading: Reading,
	onprogress: (progress: Progress) => void
): Promise<PdfText> {
	// Large, so only loaded here. The legacy build also works in browsers that are not up to date.
	const [pdfjs, worker] = await Promise.all([
		import('pdfjs-dist/legacy/build/pdf.mjs'),
		import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url')
	]);
	pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
	const task = pdfjs.getDocument({
		data: await file.arrayBuffer(),
		BinaryDataFactory: Decoders,
		useWorkerFetch: false
	});
	const { OPS } = pdfjs;
	const IMAGES = new Set<number>([
		OPS.paintImageXObject,
		OPS.paintImageXObjectRepeat,
		OPS.paintInlineImageXObject,
		OPS.paintInlineImageXObjectGroup,
		OPS.paintImageMaskXObject,
		OPS.paintImageMaskXObjectGroup,
		OPS.paintImageMaskXObjectRepeat
	]);
	const pages: string[] = [];
	const pending: number[] = [];
	const [scanned, failed]: number[][] = [[], []];
	try {
		const pdf = await task.promise.catch((e: Error) => {
			throw new Error(
				e.name === 'PasswordException'
					? 'O PDF tem senha. Salve uma cópia sem senha e tente de novo.'
					: 'Não foi possível abrir o PDF. O arquivo pode estar danificado.'
			);
		});
		for (let n = 1; n <= pdf.numPages; n++) {
			const page = await pdf.getPage(n);
			const { items } = await page.getTextContent();
			const text = items.map((i) => ('str' in i ? i.str + (i.hasEOL ? '\n' : '') : '')).join('');
			pages.push(text);
			const count = letters(text).length;
			if (count >= MIN_LETTERS) continue;
			// No text at all may also be letters turned into drawings
			const { fnArray } = await page.getOperatorList({ intent: 'print' });
			if (fnArray.some((fn) => IMAGES.has(fn)) || (!count && fnArray.length)) pending.push(n);
		}

		const total = pending.length;
		const progress = () =>
			onprogress({ step: 'scan', done: scanned.length + failed.length, total });
		async function worker() {
			for (let n = pending.shift(); n; n = pending.shift()) {
				let read: string | null = null;
				try {
					const image = await toJpeg(await pdf.getPage(n));
					read = (await twice(() => api.import.page(reading, image))).text;
				} catch (e) {
					console.error(`Page ${n} not read:`, e);
				}
				if (read === null) failed.push(n);
				else {
					scanned.push(n);
					if (letters(read).length > letters(pages[n - 1]).length) pages[n - 1] = read;
				}
				progress(); // throws if the person cancelled
			}
		}
		if (total) {
			progress();
			await Promise.all(Array.from({ length: PAGES_AT_ONCE }, worker));
		}
	} finally {
		await task.destroy();
	}
	const order = (a: number, b: number) => a - b;
	return { pages, scanned: scanned.sort(order), failed: failed.sort(order) };
}

function warningsOf({ scanned, failed }: PdfText, readable: boolean): string[] {
	if (!readable) {
		return [
			'Não consegui ler o texto deste PDF. Preencha o contrato à mão: o PDF será guardado junto com ele.'
		];
	}
	const list = (pages: number[]) =>
		`${pages.length === 1 ? 'a página' : 'as páginas'} ${pages.join(', ')}`;
	const parts: string[] = [];
	if (failed.length) parts.push(`Não consegui ler ${list(failed)}: pode faltar informação.`);
	if (scanned.length) {
		parts.push(`Li ${list(scanned)} a partir de imagem: confira números e datas com o PDF.`);
	}
	return parts;
}

export async function interpretContract(
	file: File,
	onprogress: (progress: Progress) => void
): Promise<ImportResult> {
	onprogress({ step: 'open' });
	checkDocument(file);
	const reading = { reading: crypto.randomUUID(), fileName: file.name };
	const pdf = await readPages(file, reading, onprogress);
	const { pages } = pdf;
	const written = letters(pages.join(''));
	const readable = written.length >= 100; // less than this is not a contract

	onprogress({ step: 'entities' });
	const text = pages.map((page, i) => `## Página ${i + 1}\n${page}`).join('\n\n');
	const [found, companies, buildings, types, contracts] = await Promise.all([
		readable
			? twice(() => api.import.contract(reading, text))
			: { companies: [], buildings: [], contacts: [], contracts: [] },
		api.companies.get(),
		api.buildings.get(),
		api.transactionTypes.get(),
		load<Contract[]>('/api/contracts') // not from the cache: it decides what is repeated
	]);

	const keys = new Set<string>([...found.companies, ...found.buildings].map((r: any) => r.key));
	const ref = (value: string | null, rows: { id: number }[]) => {
		if (value === null) return null;
		if (keys.has(value)) return value;
		return rows.some((r) => r.id === Number(value)) ? Number(value) : null;
	};

	const items: ImportItem[] = [];
	const add = (table: ImportTable, key: string | null, page: number, data: ImportItem['data']) => {
		const item: ImportItem = {
			key: key ?? `${table}-${items.length}`,
			table,
			data,
			row: page >= 1 && page <= pages.length ? String(page) : '',
			position: items.length,
			source: '',
			sameAs: null,
			moved: [],
			removed: false,
			// The model may copy a digit wrong: warn about what is not in the PDF like this
			quotes: Object.entries(EXACT)
				.filter(([field]) => data[field] && !written.includes(letters(data[field])))
				.map(([field, label]) => ({ label: `${label} ${data[field]}`, text: null }))
		};
		items.push(item);
		return item;
	};

	for (const { key, page, ...data } of found.buildings) add('buildings', key, page, data);
	for (const { key, page, ...data } of found.companies) {
		// Always in one of the two tables
		add('companies', key, page, { ...data, isClient: data.isClient || !data.isSupplier });
	}
	for (const { page, company, ...data } of found.contacts) {
		add('contacts', null, page, { ...data, companyId: ref(company, companies) });
	}
	for (const r of found.contracts) {
		const startDate = parseDate(r.startDate);
		const expirationDate = parseDate(r.expirationDate);
		const startValue = r.startValue ? Math.round(Math.abs(r.startValue) * 100) / 100 : null;
		const item = add('contracts', null, r.page, {
			companyId: ref(r.company, companies),
			buildingId: ref(r.building, buildings),
			startValue,
			startDate,
			expirationDate,
			obs: r.obs
		});
		// The words each amount and date came from, only if they really are in the PDF
		item.quotes = [
			{ label: 'Início', value: startDate && formatDate(startDate), text: r.startQuote },
			{
				label: 'Vencimento',
				value: expirationDate && formatDate(expirationDate),
				text: r.expirationQuote
			},
			{ label: 'Valor', value: startValue && formatMoney(startValue), text: r.valueQuote }
		]
			.filter((q) => q.value)
			.map(({ label, value, text }) => {
				const quote = letters(text ?? '');
				return { label: `${label} ${value}`, text: quote && written.includes(quote) ? text : null };
			});
	}
	// Even with nothing understood, the document can be kept with a contract filled in by hand
	if (!items.some((i) => i.table === 'contracts')) {
		add('contracts', null, 0, {
			companyId: null,
			buildingId: null,
			startValue: null,
			startDate: null,
			expirationDate: null,
			obs: null
		});
	}

	for (const item of items) if (item.table === 'contracts') item.file = file;

	return {
		items,
		registered: { companies, buildings, types, contracts, transactions: [] },
		unused: [],
		warnings: warningsOf(pdf, readable)
	};
}
