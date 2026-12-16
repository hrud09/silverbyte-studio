import fs from 'node:fs';
import path from 'node:path';
import { renderPage } from '../../public/assets/js/cms-render.js';
import {
  renderHead,
  renderIndex,
  renderDoc,
  generatePrivacyBody,
  generateDeletionBody,
  docPath,
  deletionPath,
  findDoc,
  findStoreDoc,
} from '../../public/assets/js/legal-render.js';
import { getPortfolioData } from '@/lib/portfolio';
import prisma from '@/lib/db';
import { privacyContentToHtml } from '@/lib/appPrivacy';

const PUBLIC_DIR = () => path.join(process.cwd(), 'public');

/**
 * The legal registry is read from disk, never from the portfolio CMS table:
 * policy URLs are submitted to store consoles and must not depend on an
 * editable record that could remove them.
 */
export function getLegalData() {
  const file = path.join(PUBLIC_DIR(), 'content', 'legal.json');
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

const isoDate = (d) => (d ? new Date(d).toISOString().slice(0, 10) : new Date().toISOString().slice(0, 10));

/**
 * The legal registry plus every privacy policy uploaded from the store admin.
 *
 * Uploaded policies sit alongside the on-disk ones; an upload for a slug that
 * also exists on disk replaces its body but keeps its legacy URLs and deletion
 * page. A database outage falls back to the on-disk registry, so the submitted
 * policy URLs never go down with it.
 */
export async function getLegalDataWithUploads() {
  const legal = getLegalData();
  let apps = [];
  try {
    apps = await prisma.app.findMany({
      where: { privacyPolicyContent: { not: null }, status: { not: 'ARCHIVED' } },
      select: {
        slug: true,
        name: true,
        packageId: true,
        shortDescription: true,
        developerName: true,
        privacyPolicyContent: true,
        privacyPolicyFormat: true,
        privacyPolicyUpdatedAt: true,
        updatedAt: true,
        status: true,
      },
      orderBy: { name: 'asc' },
    });
  } catch (err) {
    console.warn('[legal] Could not load uploaded privacy policies:', err.message);
    return legal;
  }

  const docs = [...(legal.docs || [])];
  for (const app of apps) {
    const uploaded = {
      slug: app.slug,
      kind: 'privacy',
      group: 'app',
      product: app.name,
      short: app.name,
      developer: app.developerName || legal.contact?.studio,
      packageId: app.packageId,
      updated: isoDate(app.privacyPolicyUpdatedAt || app.updatedAt),
      summary: app.shortDescription,
      page: app.status === 'PUBLISHED' ? `/apps/${app.slug}` : undefined,
      uploaded: { content: app.privacyPolicyContent, format: app.privacyPolicyFormat },
    };
    const i = docs.findIndex((d) => d.kind === 'privacy' && d.slug === app.slug);
    if (i >= 0) {
      const { body: _ignored, ...existing } = docs[i];
      docs[i] = { ...existing, ...uploaded, group: existing.group, page: existing.page || uploaded.page };
    } else {
      docs.push(uploaded);
    }
  }
  return { ...legal, docs };
}

function readBody(name) {
  const file = path.join(PUBLIC_DIR(), 'content', 'legal', path.basename(name));
  return fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null;
}

function readTemplate(name) {
  const file = path.join(PUBLIC_DIR(), path.basename(name));
  return fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null;
}

async function compose(templateName, regions) {
  const template = readTemplate(templateName);
  if (!template) return null;
  const site = await getPortfolioData();
  return renderPage(template, site, templateName, regions);
}

/** The Legal Center hub. */
export async function renderLegalIndex() {
  const legal = await getLegalDataWithUploads();
  return compose('legal.html', {
    'legal-head': () =>
      renderHead(legal, {
        title: 'Legal Center',
        description:
          'Privacy policies, data deletion routes and store policies for every Silverbyte Studio app, game and the Silver Red App Store.',
        path: '/legal',
      }),
    'legal-index': () => renderIndex(legal),
  });
}

/** A privacy policy, a studio document or a store policy. */
export async function renderLegalDoc(doc) {
  const legal = await getLegalDataWithUploads();
  const body = doc.uploaded
    ? privacyContentToHtml(doc.uploaded.content, doc.uploaded.format)
    : doc.body
    ? readBody(doc.body)
    : null;
  const html = body ?? (doc.kind === 'privacy' ? generatePrivacyBody(legal, doc) : null);
  if (!html) return null;

  const urlPath = docPath(doc);
  const title = doc.kind === 'privacy' ? `Privacy Policy - ${doc.short}` : doc.title || doc.short;

  return compose('legal-doc.html', {
    'legal-head': () =>
      renderHead(legal, {
        title,
        description:
          doc.kind === 'privacy'
            ? `Privacy Policy for ${doc.product}, developed by ${doc.developer}. What is collected, why, and how to have it deleted.`
            : `${title} for ${doc.product}. ${doc.summary || ''}`.trim(),
        path: urlPath,
      }),
    'legal-main': () => renderDoc(legal, doc, html, { path: urlPath }),
  });
}

/** The data & account deletion page for a product. */
export async function renderLegalDeletion(doc) {
  const legal = getLegalData();
  if (!doc.deletion) return null;
  const urlPath = deletionPath(doc);

  return compose('legal-doc.html', {
    'legal-head': () =>
      renderHead(legal, {
        title: `Data Deletion - ${doc.short}`,
        description: `How to delete your data from ${doc.product}, and how to ask ${doc.developer} to remove records held on your behalf.`,
        path: urlPath,
      }),
    'legal-main': () =>
      renderDoc(legal, doc, generateDeletionBody(legal, doc), {
        heading: 'Data & Account Deletion',
        path: urlPath,
      }),
  });
}

export { findDoc, findStoreDoc, docPath, deletionPath };
