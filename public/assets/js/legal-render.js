/**
 * Silverbyte Studio legal renderer.
 *
 * Turns content/legal.json (plus the body files in content/legal/) into the
 * Legal Center hub, every per-product privacy policy, and every data-deletion
 * page. Pure string functions, so the same code runs in Node and in the browser.
 *
 * URL contract (these are the URLs submitted to Google Play; never change a slug
 * once it has been entered in a store console):
 *
 *   /legal                            hub
 *   /legal/privacy/<slug>             privacy policy          <- Play "Privacy policy"
 *   /legal/data-deletion/<slug>       data & account deletion <- Play "Data deletion"
 *   /legal/terms                      studio terms
 *   /legal/cookies                    cookie notice
 *   /legal/store/<slug>               app store policies
 */

const esc = (s) => String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'];

/** "2026-09-07" -> "September 7, 2026". Anything unparsable is returned as-is. */
export function longDate(iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
    if (!m) return String(iso || '');
    return `${MONTHS[Number(m[2]) - 1]} ${Number(m[3])}, ${m[1]}`;
}

const SITE = (legal) => (legal.contact?.site || '').replace(/\/$/, '');
const EMAIL = (legal) => legal.contact?.email || '';

/* ---------- URLs ---------- */

export function docPath(doc) {
    if (doc.kind === 'privacy') return `/legal/privacy/${doc.slug}`;
    if (doc.group === 'store') return `/legal/store/${doc.slug.replace(/^store-/, '')}`;
    return `/legal/${doc.slug}`;
}

export function deletionPath(doc) {
    return `/legal/data-deletion/${doc.slug}`;
}

/** Every path this document answers on, newest first. */
export function pathsFor(doc) {
    return [docPath(doc), ...(doc.legacy || [])];
}

/* ---------- Lookup ---------- */

export function findDoc(legal, kind, slug) {
    return (legal.docs || []).find((d) => {
        if (d.slug !== slug) return false;
        if (kind === 'privacy') return d.kind === 'privacy';
        if (kind === 'store') return d.group === 'store';
        return true;
    }) || null;
}

export function findStoreDoc(legal, name) {
    return (legal.docs || []).find(
        (d) => d.group === 'store' && d.slug === `store-${name}`
    ) || null;
}

/* ---------- Head ---------- */

export function renderHead(legal, { title, description, path: urlPath, noindex }) {
    const canonical = `${SITE(legal)}${urlPath}`;
    return `<title>${esc(title)} | Silverbyte Studio</title>
    <meta name="description" content="${esc(description)}">
    <meta name="robots" content="${noindex ? 'noindex, follow' : 'index, follow'}">
    <link rel="canonical" href="${esc(canonical)}">`;
}

/* ---------- Hub ---------- */

function hubCard(legal, entry) {
    if (entry.href) {
        return `<a class="legal-card" href="${esc(entry.href)}" data-legal-search="${esc((entry.short + ' ' + (entry.summary || '')).toLowerCase())}">
    <span class="legal-card-title">${esc(entry.short)}</span>
    <span class="legal-card-desc">${esc(entry.summary || '')}</span>
    <span class="legal-card-meta"><span class="legal-chip-dot"></span>App Store</span>
</a>`;
    }
    const doc = entry;
    const title = doc.kind === 'privacy'
        ? `${doc.short} &mdash; Privacy Policy`
        : doc.title || doc.short;
    const links = [`<a href="${esc(docPath(doc))}">Read policy</a>`];
    if (doc.deletion) links.push(`<a href="${esc(deletionPath(doc))}">Data deletion</a>`);
    if (doc.page) links.push(`<a href="${esc(doc.page)}">App page</a>`);
    const search = [doc.short, doc.product, doc.packageId, doc.summary]
        .filter(Boolean).join(' ').toLowerCase();
    return `<div class="legal-card" data-legal-search="${esc(search)}">
    <span class="legal-card-title">${title}</span>
    <span class="legal-card-desc">${esc(doc.summary || '')}</span>
    ${doc.packageId ? `<code class="legal-card-pkg">${esc(doc.packageId)}</code>` : ''}
    <span class="legal-card-links">${links.join('<span aria-hidden="true">&middot;</span>')}</span>
    <span class="legal-card-meta">Updated ${esc(longDate(doc.updated))}</span>
</div>`;
}

export function renderIndex(legal) {
    const groups = legal.groups || [];
    const chips = [`<button type="button" class="legal-chip is-active" data-legal-filter="all">All</button>`]
        .concat(groups.map((g) =>
            `<button type="button" class="legal-chip" data-legal-filter="${esc(g.id)}">${esc(g.label)}</button>`
        )).join('\n            ');

    const sections = groups.map((g) => {
        const entries = [
            ...(legal.docs || []).filter((d) => d.group === g.id),
            ...(legal.external || []).filter((e) => e.group === g.id),
        ];
        if (!entries.length) return '';
        return `<section class="legal-group" data-legal-group="${esc(g.id)}">
        <h2 class="legal-group-title">${esc(g.label)}</h2>
        <div class="legal-grid">
${entries.map((e) => hubCard(legal, e)).join('\n')}
        </div>
    </section>`;
    }).filter(Boolean).join('\n\n    ');

    return `<main class="legal-container legal-hub">
    <div class="legal-header">
        <div class="tag-row">
            <a href="/" class="btn btn-secondary btn-sm">&larr; Back to Studio Home</a>
        </div>
        <h1>Legal Center</h1>
        <p class="legal-meta">
            Every privacy policy, deletion route and store policy for ${esc(legal.contact?.studio || 'Silverbyte Studio')}
            (${esc(legal.contact?.entities || '')}), in one place.
        </p>
    </div>

    <div class="legal-toolbar">
        <label class="legal-search">
            <span class="sr-only">Search policies</span>
            <input type="search" id="legal-search-input" placeholder="Search an app, game or policy&hellip;" autocomplete="off">
        </label>
        <div class="legal-chips" role="group" aria-label="Filter by category">
            ${chips}
        </div>
    </div>

    <p class="legal-empty" id="legal-empty" hidden>No policy matches that search. Email
        <a href="mailto:${esc(EMAIL(legal))}">${esc(EMAIL(legal))}</a> and we will point you at the right one.</p>

    ${sections}

    <section class="legal-callout">
        <h2>Need something removed?</h2>
        <p>To request deletion of data tied to any of our apps, open that app's
            <strong>Data deletion</strong> page above, or email
            <a href="mailto:${esc(EMAIL(legal))}?subject=%5BData%20Deletion%5D">${esc(EMAIL(legal))}</a>
            with the subject line <code>[Data Deletion]</code> and the app name.
            We answer within 30 days.</p>
    </section>
</main>`;
}

/* ---------- Document page ---------- */

function metaLine(legal, doc) {
    const bits = [];
    if (doc.kind === 'privacy') {
        bits.push(`<strong>${doc.group === 'game' ? 'Game' : 'Application'}:</strong> ${esc(doc.product)}`);
    } else {
        bits.push(`<strong>Studio:</strong> ${esc(doc.developer || legal.contact?.studio)}`);
    }
    if (doc.kind === 'privacy') bits.push(`<strong>Developer:</strong> ${esc(doc.developer)}`);
    if (doc.packageId) bits.push(`<strong>Package:</strong> <code>${esc(doc.packageId)}</code>`);
    if (doc.effective) bits.push(`<strong>Effective:</strong> ${esc(longDate(doc.effective))}`);
    bits.push(`<strong>Last Updated:</strong> ${esc(longDate(doc.updated))}`);
    return bits.join(' &bull;\n                ');
}

export function renderDoc(legal, doc, bodyHtml, { heading, path: urlPath } = {}) {
    const title = heading || (doc.kind === 'privacy' ? 'Privacy Policy' : doc.title || doc.short);
    const back = [`<a href="/legal" class="btn btn-secondary btn-sm">&larr; Legal Center</a>`];
    if (doc.page) back.push(`<a href="${esc(doc.page)}" class="btn btn-secondary btn-sm">&larr; ${esc(doc.short)} Details</a>`);

    const related = [];
    if (doc.deletion && urlPath !== deletionPath(doc)) {
        related.push(`<a href="${esc(deletionPath(doc))}">Delete my ${esc(doc.short)} data &rarr;</a>`);
    }
    if (doc.kind === 'privacy') {
        related.push(`<a href="/legal/terms">Terms of Service &rarr;</a>`);
    }
    related.push(`<a href="mailto:${esc(EMAIL(legal))}?subject=%5BPrivacy%5D%20${encodeURIComponent(doc.short)}">Email us about this policy &rarr;</a>`);

    return `<main class="legal-container">
    <div class="legal-header">
        <div class="tag-row">
            ${back.join('\n            ')}
        </div>
        <h1>${esc(title)}</h1>
        <p class="legal-meta">
            ${metaLine(legal, doc)}
        </p>
    </div>

    <article class="legal-content">
${bodyHtml.replace(/^/gm, '        ').replace(/\s+$/, '')}
    </article>

    <nav class="legal-related" aria-label="Related">
        ${related.join('\n        ')}
    </nav>
</main>`;
}

/* ---------- Generated privacy policy (products with no hand-written body) ---------- */

export function generatePrivacyBody(legal, doc) {
    const d = doc.deletion || {};
    const collected = (d.collected || []).map((c) => `<li>${esc(c)}</li>`).join('\n    ');
    const isGame = doc.group === 'game';
    const what = isGame ? 'game' : 'application';
    return `<h2>Summary</h2>
<p><strong>${esc(doc.product)}</strong> is developed and published by <strong>${esc(doc.developer)}</strong>.
   ${esc(doc.summary || '')} We do not ask you to create an account, and we do not sell personal data.</p>

<h2>1. Who We Are</h2>
<p>${esc(doc.developer)} ("we", "us", "our") develops this ${what}. Contact for privacy questions and requests:
   <a href="mailto:${esc(EMAIL(legal))}">${esc(EMAIL(legal))}</a>.</p>

<h2>2. Scope</h2>
<p>This policy applies to <strong>${esc(doc.product)}</strong>${doc.packageId ? ` (<code>${esc(doc.packageId)}</code>)` : ''}
   and to no other product. Each of our other apps and games has its own policy, listed in our
   <a href="/legal">Legal Center</a>.</p>

<h2>3. Data We Collect</h2>
${collected ? `<ul>\n    ${collected}\n</ul>` : '<p>We do not collect any data from this product.</p>'}
<p>We do not collect your name, email address, phone number, contacts, precise location, or the
   contents of your files, except where you send them to us yourself in a support email.</p>

<h2>4. Data Stored On Your Device</h2>
<p>${esc(d.onDevice || 'Your content and settings are stored on your device only.')}</p>

<h2>5. Third-Party Services</h2>
<p>Where this product shows advertising or reports crashes, those services receive the data listed in
   section 3 under their own privacy policies:</p>
<ul>
    <li>Google AdMob &mdash; <a href="https://policies.google.com/privacy" target="_blank" rel="noopener noreferrer">policies.google.com/privacy</a></li>
    <li>Google Play services &amp; Firebase Crashlytics &mdash; <a href="https://firebase.google.com/support/privacy" target="_blank" rel="noopener noreferrer">firebase.google.com/support/privacy</a></li>
</ul>

<h2>6. Retention</h2>
<p>${esc(d.retention || 'Diagnostic records are kept for up to 14 months, then deleted automatically.')}</p>

<h2>7. Your Rights</h2>
<p>You can reset or delete your advertising identifier at any time in your device settings, and you can
   remove all local data by uninstalling the ${what}. To ask what we hold or to request deletion, see
   <a href="${esc(deletionPath(doc))}">Data deletion for ${esc(doc.short)}</a>.</p>

<h2>8. Children</h2>
<p>This ${what} is not directed at children under 13, and we do not knowingly collect personal data from
   them. If you believe a child has provided us with personal data, email us and we will delete it.</p>

<h2>9. Changes</h2>
<p>If this policy changes materially we update the date at the top of this page and, where the change
   affects what we collect, note it in the app's release notes.</p>

<h2>10. Contact</h2>
<p>${esc(doc.developer)} &mdash; <a href="mailto:${esc(EMAIL(legal))}">${esc(EMAIL(legal))}</a></p>`;
}

/* ---------- Data deletion page ---------- */

export function generateDeletionBody(legal, doc) {
    const d = doc.deletion || {};
    const collected = (d.collected || []).map((c) => `<li>${esc(c)}</li>`).join('\n    ');
    const subject = encodeURIComponent(`[Data Deletion] ${doc.short}`);
    return `<h2>Summary</h2>
<p><strong>${esc(doc.product)}</strong> ${d.account
        ? 'uses an account. You can delete the account and everything attached to it.'
        : 'does not use an account, and we hold no profile about you.'}
   Everything you create in it is stored on your own device, so removing it is immediate and in your hands.</p>

<h2>1. Delete Everything Yourself (immediate)</h2>
<p>${esc(d.onDevice || 'Uninstalling removes all local data.')}</p>
<p>On Android you can also go to <strong>Settings &rarr; Apps &rarr; ${esc(doc.short)} &rarr; Storage &rarr; Clear data</strong>,
   which erases all local data without uninstalling.</p>

<h2>2. Reset the Advertising Identifier</h2>
<p>The advertising identifier is controlled by your device, not by us.
   On Android: <strong>Settings &rarr; Privacy &rarr; Ads</strong>, then
   <strong>Delete advertising ID</strong> or <strong>Reset advertising ID</strong>.</p>

<h2>3. Ask Us to Delete Server-Side Records</h2>
<p>The only records we hold that are not on your device are the diagnostic and advertising records listed below,
   held by our service providers on our behalf:</p>
${collected ? `<ul>\n    ${collected}\n</ul>` : '<p>None.</p>'}
<p>To request their deletion, email
   <a href="mailto:${esc(EMAIL(legal))}?subject=${subject}">${esc(EMAIL(legal))}</a>
   with the subject line <code>[Data Deletion] ${esc(doc.short)}</code> and tell us:</p>
<ul>
    <li>The app or game name: <strong>${esc(doc.product)}</strong></li>
    <li>Your device model and, if you have it, your advertising identifier</li>
    <li>The approximate dates you used the app</li>
</ul>

<h2>4. What Happens Next</h2>
<table class="legal-table">
    <thead><tr><th>Step</th><th>Timing</th></tr></thead>
    <tbody>
        <tr><td>We acknowledge your request</td><td>Within 5 business days</td></tr>
        <tr><td>We complete the deletion and confirm</td><td>Within 30 days</td></tr>
        <tr><td>Backups holding the record expire</td><td>Within 90 days</td></tr>
    </tbody>
</table>
<p>We do not charge for this and we do not require you to create an account to ask.</p>

<h2>5. What We Cannot Delete</h2>
<ul>
    <li>Data you gave to a third party directly, such as a review you left on Google Play. Ask that service.</li>
    <li>Records we must keep by law, such as tax records for a paid download. These are retained only as long as required.</li>
    <li>Data already on your own device, which only you can remove, as described in section 1.</li>
</ul>

<h2>6. Retention</h2>
<p>${esc(d.retention || 'Diagnostic records are kept for up to 14 months, then deleted automatically.')}</p>

<h2>7. Related</h2>
<p>See the full <a href="${esc(docPath(doc))}">${esc(doc.short)} Privacy Policy</a> for what is collected and why.</p>`;
}

/* ---------- Sitemap ---------- */

export function sitemapUrls(legal) {
    const base = SITE(legal);
    const urls = [`${base}/legal`];
    for (const doc of legal.docs || []) {
        urls.push(`${base}${docPath(doc)}`);
        if (doc.deletion) urls.push(`${base}${deletionPath(doc)}`);
    }
    return urls;
}
