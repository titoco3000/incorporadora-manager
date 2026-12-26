// Keeps what each paid call cost, for the "Custo da IA" page.
import { write } from './db/index.ts';
import * as schema from './db/schema.ts';

// Whose file is being read, to keep what it cost
export interface Reading {
	id: string;
	fileName: string;
	userId: number;
}

// `cost` in US dollars. Also for answers that end up not being used: they are charged too.
export async function recordCost(
	reading: Reading,
	model: string,
	cost: number,
	tokens = { inputTokens: 0, outputTokens: 0 }
) {
	try {
		await write((tx) =>
			tx.insert(schema.aiUsage).values({
				reading: reading.id,
				fileName: reading.fileName,
				userId: reading.userId,
				model,
				...tokens,
				cost: cost.toFixed(6)
			})
		);
	} catch (error) {
		console.error('AI usage not recorded', error); // the reading itself worked
	}
}
