// Text of a scanned page, with Amazon Textract. The language model only reads text.
import { DetectDocumentTextCommand, TextractClient } from '@aws-sdk/client-textract';
import { recordCost, type Reading } from './usage.ts';

const PRICE = 0.0015; // US dollars per page (AWS price list, December 2026)

const client = new TextractClient({
	region: process.env.AWS_REGION ?? 'us-east-1',
	maxAttempts: 5 // several pages at once may go over the limit per second
});

export async function readPage(reading: Reading, image: Uint8Array) {
	const { Blocks = [] } = await client.send(
		new DetectDocumentTextCommand({ Document: { Bytes: image } }),
		{ abortSignal: AbortSignal.timeout(50_000) }
	);
	await recordCost(reading, 'textract', PRICE);
	return Blocks.filter((b) => b.BlockType === 'LINE')
		.map((b) => b.Text)
		.join('\n');
}
