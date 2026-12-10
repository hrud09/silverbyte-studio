# Legal Center

All privacy policies, data-deletion pages and store policies are generated from
one registry: **`public/content/legal.json`**.

## URL contract

| URL | What |
|---|---|
| `/legal` | Hub: search + filter over every policy |
| `/legal/privacy/<slug>` | Privacy policy — **the URL you paste into Google Play Console** |
| `/legal/data-deletion/<slug>` | Data & account deletion — **the Play Console "Data deletion" URL** |
| `/legal/terms` | Studio Terms of Service |
| `/legal/cookies` | Cookie Notice |
| `/legal/store/<name>` | Silver Red App Store policies |
| `/legal/sitemap.xml` | Every legal URL, for Search Console |

**A slug is permanent.** Once it has been entered in a store console, never rename
it — change `short`/`product` instead. Old URLs are kept alive by
`LEGAL_REDIRECTS` in `next.config.mjs` (301/308); add an entry there if you ever
retire a path.

## Adding a new game or app

1. Add one object to `docs` in `public/content/legal.json`:

   ```json
   {
     "slug": "my-game",
     "kind": "privacy",
     "group": "game",
     "product": "My Game",
     "short": "My Game",
     "page": "/my-game",
     "developer": "Silverbyte Studio (Silver Byte Games)",
     "packageId": "com.silverbytegames.mygame",
     "store": "google-play",
     "updated": "2026-12-10",
     "summary": "One line shown on the hub card.",
     "deletion": {
       "account": false,
       "onDevice": "What is stored locally and how to clear it.",
       "collected": ["Advertising ID", "Crash diagnostics"],
       "retention": "Kept for up to 14 months, then deleted automatically.",
       "request": true
     }
   }
   ```

2. That is all. The hub, the nav, the footer, the sitemap and both pages
   (`/legal/privacy/my-game`, `/legal/data-deletion/my-game`) appear
   automatically. Paste those two URLs into Play Console.

3. Keep `deletion.collected` in the same words as the app's **Data safety** form
   in Play Console. A mismatch between the form and the policy is the most
   common cause of a review rejection.

## Hand-written policy text

A doc with no `body` gets a complete policy generated from its metadata. To write
the text yourself, drop an HTML fragment (`<h2>`/`<p>`/`<ul>`/`<table class="legal-table">`,
no page chrome) into `public/content/legal/<file>.html` and point `body` at it.

## Where the code lives

| File | Role |
|---|---|
| `public/content/legal.json` | The registry — read from disk, never from the CMS table |
| `public/content/legal/*.html` | Hand-written policy bodies |
| `public/assets/js/legal-render.js` | Pure renderers (hub, doc, generated policy, deletion, sitemap) |
| `public/assets/js/legal.js` | Hub search & filter (progressive enhancement) |
| `public/assets/css/legal.css` | Hub and document styling |
| `public/legal.html`, `public/legal-doc.html` | Page shells with `cms:` regions |
| `src/lib/legal.js`, `src/app/api/legal/[...path]/route.js` | Route resolution |
| `public/assets/js/cms-render.js` | `nav-support` and `footer-legal` regions (one definition, every page) |

The registry is deliberately **not** editable from the portfolio admin panel:
policy URLs are submitted to store consoles and must not depend on a database
record that could be edited away.
