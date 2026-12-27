#!/usr/bin/env node
/**
 * Apply the CORS policy the R2 bucket needs for direct single-part and multipart browser uploads.
 *
 * The admin console PUTs files (and multipart chunks) straight to presigned R2 URLs, which are
 * cross-origin requests with Content-Type, Content-Disposition, and Cache-Control headers and
 * require reading back the ETag response header. Without this policy the browser blocks the
 * upload before a byte is sent ("Network error during upload").
 *
 * Note: The app now also auto-heals R2 CORS at runtime during /api/upload/presign whenever the
 * API token has PutBucketCors permission. Use this CLI script if your production R2 token is
 * scoped strictly to Object Read & Write and you want to apply CORS with an Admin R2 token.
 *
 *   node scripts/r2-cors.mjs https://silverbytestudio.com https://www.silverbytestudio.com
 *
 * Reads R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY and R2_BUCKET from the
 * environment or .env.local. http://localhost:3000 is always included for development.
 */
import dotenv from 'dotenv';
import { S3Client, PutBucketCorsCommand, GetBucketCorsCommand } from '@aws-sdk/client-s3';

dotenv.config({ path: '.env.local' });
dotenv.config();

const { R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET } = process.env;
if (!R2_ACCOUNT_ID || !R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY || !R2_BUCKET) {
  console.error('Missing R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY or R2_BUCKET.');
  process.exit(1);
}

const defaultOrigins = [
  'http://localhost:3000',
  'http://127.0.0.1:3000',
  'https://silverbytestudio.com',
  'https://www.silverbytestudio.com',
];

const envOrigins = [
  process.env.PUBLIC_BASE_URL,
  process.env.NEXT_PUBLIC_BASE_URL,
  process.env.NEXTAUTH_URL,
  process.env.RENDER_EXTERNAL_URL,
]
  .filter(Boolean)
  .map((u) => {
    try {
      return new URL(u).origin;
    } catch {
      return null;
    }
  })
  .filter(Boolean);

const cliOrigins = process.argv
  .slice(2)
  .map((o) => o.trim().replace(/\/+$/, ''))
  .filter(Boolean);

const origins = [...new Set([...defaultOrigins, ...envOrigins, ...cliOrigins])];

const client = new S3Client({
  region: 'auto',
  endpoint: `https://${R2_ACCOUNT_ID.trim()}.r2.cloudflarestorage.com`,
  credentials: {
    accessKeyId: R2_ACCESS_KEY_ID.trim(),
    secretAccessKey: R2_SECRET_ACCESS_KEY.trim(),
  },
  forcePathStyle: true,
});

await client.send(
  new PutBucketCorsCommand({
    Bucket: R2_BUCKET.trim(),
    CORSConfiguration: {
      CORSRules: [
        {
          AllowedOrigins: origins,
          AllowedMethods: ['PUT', 'GET', 'HEAD'],
          // Allow all request headers so Cache-Control, Content-Disposition, Content-Type,
          // and any future S3/R2 signed headers never fail a CORS preflight again.
          AllowedHeaders: ['*'],
          ExposeHeaders: ['ETag', 'Content-Length', 'Content-Type'],
          MaxAgeSeconds: 86400,
        },
      ],
    },
  })
);

const applied = await client.send(new GetBucketCorsCommand({ Bucket: R2_BUCKET.trim() }));
console.log(`CORS policy applied to "${R2_BUCKET.trim()}":`);
console.log(JSON.stringify(applied.CORSRules, null, 2));
