/**
 * Private storage for unreleased pack artwork.
 *
 * Separate from r2Storage.js on purpose: everything in that bucket has a permanent public URL.
 * This bucket must have no public access. Files are only reachable through links that expire.
 */
import { S3Client, HeadObjectCommand, PutObjectCommand, GetObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

const env = (name) => (process.env[name] || '').trim();
const VIEW_SECONDS = 5 * 60;
const UPLOAD_SECONDS = 15 * 60;

export function isPackStorageConfigured() {
  return Boolean(
    env('R2_ACCOUNT_ID') &&
      env('R2_ACCESS_KEY_ID') &&
      env('R2_SECRET_ACCESS_KEY') &&
      env('R2_PRIVATE_BUCKET') &&
      // Pointing this at the public bucket would publish unreleased art.
      env('R2_PRIVATE_BUCKET') !== env('R2_BUCKET')
  );
}

let client = null;
function getClient() {
  client ??= new S3Client({
    region: 'auto',
    // R2_ENDPOINT is only needed for buckets with a jurisdiction, such as <account>.eu.r2.cloudflarestorage.com
    endpoint: env('R2_ENDPOINT') || `https://${env('R2_ACCOUNT_ID')}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId: env('R2_ACCESS_KEY_ID'), secretAccessKey: env('R2_SECRET_ACCESS_KEY') },
    forcePathStyle: true,
    requestChecksumCalculation: 'WHEN_REQUIRED',
    responseChecksumValidation: 'WHEN_REQUIRED',
  });
  return client;
}

const TYPES = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp' };
const typeOf = (key) => TYPES[key.split('.').pop()] || 'application/octet-stream';

export function previewUploadUrl(key) {
  return getSignedUrl(
    getClient(),
    new PutObjectCommand({ Bucket: env('R2_PRIVATE_BUCKET'), Key: key, ContentType: typeOf(key) }),
    { expiresIn: UPLOAD_SECONDS }
  );
}

export function previewViewUrl(key) {
  return getSignedUrl(
    getClient(),
    new GetObjectCommand({ Bucket: env('R2_PRIVATE_BUCKET'), Key: key, ResponseContentType: typeOf(key) }),
    { expiresIn: VIEW_SECONDS }
  );
}

/** Freelancer uploads arrive through this server, so the bucket needs no browser access rules. */
export async function putPrivate(key, body, contentType = 'application/octet-stream') {
  await getClient().send(
    new PutObjectCommand({ Bucket: env('R2_PRIVATE_BUCKET'), Key: key, Body: body, ContentLength: body.length, ContentType: contentType })
  );
}

export async function readPrivate(key) {
  const found = await getClient().send(new GetObjectCommand({ Bucket: env('R2_PRIVATE_BUCKET'), Key: key }));
  return Buffer.from(await found.Body.transformToByteArray());
}

export async function deletePrivate(key) {
  await getClient().send(new DeleteObjectCommand({ Bucket: env('R2_PRIVATE_BUCKET'), Key: key }));
}

export async function previewExists(key) {
  try {
    const found = await getClient().send(new HeadObjectCommand({ Bucket: env('R2_PRIVATE_BUCKET'), Key: key }));
    return found.ContentLength > 0;
  } catch (error) {
    if (error?.$metadata?.httpStatusCode === 404) return false;
    throw error;
  }
}

/** Send someone who is allowed to see a file to a link that expires in minutes. */
export async function privateRedirect(key) {
  return new Response(null, {
    status: 302,
    headers: { Location: await previewViewUrl(key), 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer' },
  });
}
