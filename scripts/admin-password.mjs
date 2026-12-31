/**
 * Set the admin password from a trusted computer: npm run admin:password
 * Uses the database in .env.local or DATABASE_URL. The password is typed, never passed as an argument.
 */
import readline from 'node:readline';
import nextEnv from '@next/env';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { DEFAULT_ADMIN_ID, ensureDefaultAdminCredentials, hashPassword } from '../src/lib/password.mjs';

nextEnv.loadEnvConfig(process.cwd(), process.env.NODE_ENV !== 'production');
const connectionString = process.env.DATABASE_URL || process.env.POSTGRES_PRISMA_URL || process.env.POSTGRES_URL;
if (!connectionString) throw new Error('Configure the studio database connection first.');

const input = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: process.stdin.isTTY });
process.stdout.write('New admin password (12 or more characters, hidden while you type): ');
input._writeToOutput = () => {};
const password = await new Promise((done) => input.once('line', done));
input.close();
process.stdout.write('\n');
if (password.length < 12 || password.length > 128) {
  console.error('Not changed. Use 12 to 128 characters.');
  process.exit(1);
}

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
try {
  const admin = await ensureDefaultAdminCredentials(db);
  await db.user.update({ where: { id: admin.id }, data: { passwordHash: hashPassword(password) } });
  console.log(`Password set. Sign in as "${admin.username || DEFAULT_ADMIN_ID}".`);
} finally {
  await db.$disconnect();
}
