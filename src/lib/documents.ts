// The PDF of a contract: goes straight from the browser to where it is kept (S3).
import { api } from '$lib/api';

const MAX_MB = 50;

export const isPdf = (file: File) => file.type === 'application/pdf' || /\.pdf$/i.test(file.name);

export function checkDocument(file: File) {
	if (!isPdf(file)) throw new Error('O arquivo precisa ser um PDF.');
	if (file.size > MAX_MB * 1024 * 1024) throw new Error(`O PDF tem mais de ${MAX_MB} MB.`);
}

// Gives back the columns of the contract that point to the file
export async function uploadDocument(file: File) {
	checkDocument(file);
	const { key, url } = await api.documents.create();
	const sent = await fetch(url, {
		method: 'PUT',
		headers: { 'content-type': 'application/pdf' },
		body: file
	}).catch(() => null);
	if (!sent?.ok) throw new Error('Não foi possível enviar o PDF. Nada foi gravado, tente de novo.');
	return { documentKey: key, documentName: file.name };
}
