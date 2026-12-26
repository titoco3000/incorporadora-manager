// Contract documents (PDF). The browser sends and opens them straight from S3 with temporary links,
// because the Lambda takes at most 6 MB per request. Without DOCUMENTS_BUCKET (local) the links point
// to api/dev.ts, which keeps the files in local/documents.
import { GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

const TYPE = 'application/pdf';
const LINK = { expiresIn: 300 }; // seconds

const Bucket = process.env.DOCUMENTS_BUCKET;
const client = new S3Client({
	region: process.env.AWS_REGION ?? 'us-east-1',
	// Otherwise the link would carry the checksum of an empty file and S3 would refuse the real one
	requestChecksumCalculation: 'WHEN_REQUIRED'
});

export const LOCAL_PATH = '/api/local-documents/';

// Files are never overwritten or deleted: undoing a change brings the old key back.
export async function newDocument() {
	const key = `contracts/${crypto.randomUUID()}.pdf`;
	const url = Bucket
		? await getSignedUrl(
				client,
				new PutObjectCommand({ Bucket, Key: key, ContentType: TYPE }),
				LINK
			)
		: LOCAL_PATH + key;
	return { key, url };
}

export async function documentUrl(key: string, name: string) {
	if (!Bucket) return LOCAL_PATH + key;
	const command = new GetObjectCommand({
		Bucket,
		Key: key,
		ResponseContentType: TYPE,
		ResponseContentDisposition: `inline; filename*=UTF-8''${encodeURIComponent(name)}`
	});
	return getSignedUrl(client, command, LINK);
}
