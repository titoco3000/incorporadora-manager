// Several contracts at once: each PDF is read on its own, and all of them become one review. What is
// new in more than one (the same client, the same building) is registered only once.
import { interpretContract } from '$lib/contractPdf';
import { normalize } from '$lib/format';
import { sameName, type ImportItem, type ImportResult, type Progress } from '$lib/spreadsheet';

const FILES_AT_ONCE = 3;
export const MAX_FILES = 30;

const digits = (text: unknown) => String(text ?? '').replace(/\D/g, '');

// 'Loja 02 - Edifício Ipê' is 'Edifício Ipê, Loja 02'
const words = (text: unknown) =>
	(normalize(String(text ?? '')).match(/[a-z0-9]+/g) ?? []).sort().join(' ');

// Empty or equal: nothing says they are different
const compatible = (a: unknown, b: unknown) => !digits(a) || !digits(b) || digits(a) === digits(b);

function isSame(a: ImportItem, b: ImportItem): boolean {
	if (a.table !== b.table) return false;
	const [x, y] = [a.data, b.data];
	if (a.table === 'companies') {
		return (!!digits(x.cnpj) && digits(x.cnpj) === digits(y.cnpj)) || sameName(x.name, y.name);
	}
	// There may be a 'Loja 02' in two places, or two units called only by the name of the building:
	// any different number tells them apart
	if (a.table === 'buildings') {
		return (
			words(x.name) === words(y.name) &&
			compatible(x.address, y.address) &&
			compatible(x.iptuId, y.iptuId) &&
			compatible(x.characteristics, y.characteristics)
		);
	}
	return a.table === 'contacts' && x.companyId === y.companyId && sameName(x.name, y.name);
}

function merge(kept: ImportItem, other: ImportItem) {
	const { data } = kept;
	// The same name with another CNPJ may be a branch, or a digit read wrong
	if (kept.table === 'companies' && !compatible(data.cnpj, other.data.cnpj)) {
		kept.quotes = [...(kept.quotes ?? []), { label: `Outro CNPJ, ${other.data.cnpj}`, text: null }];
	}
	for (const [field, value] of Object.entries(other.data)) {
		// Client in one contract and supplier in another: both
		if (typeof value === 'boolean') data[field] ||= value;
		else if (value && !data[field]) {
			data[field] = value;
			const quote = other.quotes?.filter((q) => q.label.endsWith(` ${value}`)) ?? [];
			kept.quotes = [...(kept.quotes ?? []), ...quote];
		}
	}
	kept.from = [...(kept.from ?? []), ...(other.from ?? [])];
}

export async function interpretContracts(
	files: File[],
	onprogress: (progress: Progress) => void
): Promise<ImportResult> {
	if (files.length === 1) return interpretContract(files[0], onprogress);
	if (files.length > MAX_FILES) throw new Error(`Escolha no máximo ${MAX_FILES} PDFs por vez.`);

	const results: (ImportResult | null)[] = files.map(() => null);
	const errors: string[] = [];
	let next = 0;
	let done = 0;
	const progress = () => onprogress({ step: 'files', done, total: files.length });
	async function worker() {
		while (next < files.length) {
			const index = next++;
			try {
				results[index] = await interpretContract(files[index], progress);
			} catch (e) {
				progress(); // throws if the person cancelled: that is not a problem of this file
				errors.push(`${files[index].name} ficou de fora. ${(e as Error).message}`);
			}
			done++;
			progress();
		}
	}
	progress();
	await Promise.all(Array.from({ length: FILES_AT_ONCE }, worker));

	const read = results.filter((r) => r !== null);
	if (!read.length) throw new Error(errors.join(' '));

	const items: ImportItem[] = [];
	const warnings = [...errors];
	results.forEach((result, index) => {
		if (!result) return;
		const { name } = files[index];
		for (const warning of result.warnings ?? []) warnings.push(`${name}: ${warning}`);
		// Every file has its own 'c1'
		const keys = new Map<unknown, string>(result.items.map((i) => [i.key, `${index}-${i.key}`]));
		for (const item of result.items) {
			// Companies and buildings come first, so what points to them already has the final key
			for (const field of ['companyId', 'buildingId']) {
				item.data[field] = keys.get(item.data[field]) ?? item.data[field];
				if (item.data[field] === undefined) delete item.data[field];
			}
			item.from = [item.row ? `${name}, página ${item.row}` : name];
			const same = items.find((i) => isSame(i, item));
			if (same) {
				merge(same, item);
				keys.set(item.key, same.key);
				continue;
			}
			item.key = keys.get(item.key)!;
			item.position = items.length;
			items.push(item);
		}
	});
	return { items, registered: read[0].registered, unused: [], warnings };
}
