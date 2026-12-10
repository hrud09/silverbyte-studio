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
  const legal = getLegalData();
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
  const legal = getLegalData();
  const body = doc.body ? readBody(doc.body) : null;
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
