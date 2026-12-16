/**
 * Uploaded per-app privacy policies.
 *
 * An app's policy is stored on the App row and served at /legal/privacy/<slug>,
 * the same URL contract as the hand-written policies in content/legal.json, so
 * the link can be pasted straight into a store console.
 */

export const PRIVACY_FORMATS = ['markdown', 'html', 'text'];

export function privacyPolicyPath(slug) {
  return `/legal/privacy/${slug}`;
}

/** Guess the format from an uploaded file name. */
export function formatFromFileName(name = '') {
  const ext = String(name).toLowerCase().split('.').pop();
  if (ext === 'html' || ext === 'htm') return 'html';
  if (ext === 'txt') return 'text';
  return 'markdown';
}

const esc = (s) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

function inline(s) {
  return esc(s)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^*])\*(?!\s)(.+?)\*/g, '$1<em>$2</em>')
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\[([^\]]+)\]\(((?:https?:|mailto:|\/)[^)\s]+)\)/g, '<a href="$2">$1</a>')
    .replace(/(^|[\s(])((?:https?:\/\/)[^\s<)]*[^\s<).,;:!?])/g, '$1<a href="$2">$2</a>')
    .replace(/(^|[\s(])([\w.+-]+@[\w-]+(?:\.[\w-]+)+)/g, '$1<a href="mailto:$2">$2</a>');
}

/** Minimal Markdown: headings, lists, paragraphs, bold/italic/code/links. */
function markdownToHtml(src) {
  const out = [];
  let para = [];
  let list = null;
  const flushPara = () => {
    if (para.length) out.push(`<p>${inline(para.join(' '))}</p>`);
    para = [];
  };
  const flushList = () => {
    if (list) out.push(`<${list.tag}>${list.items.map((i) => `<li>${inline(i)}</li>`).join('')}</${list.tag}>`);
    list = null;
  };
  for (const raw of String(src).replace(/\r\n?/g, '\n').split('\n')) {
    const line = raw.trim();
    let m;
    if (!line) {
      flushPara();
      flushList();
    } else if ((m = /^(#{1,6})\s+(.*)$/.exec(line))) {
      flushPara();
      flushList();
      // Page already has an <h1>; shift so the document starts at <h2>.
      const level = Math.min(6, Math.max(2, m[1].length + 1));
      out.push(`<h${level}>${inline(m[2])}</h${level}>`);
    } else if ((m = /^(?:[-*+•])\s+(.*)$/.exec(line)) || (m = /^(\d+)[.)]\s+(.*)$/.exec(line))) {
      flushPara();
      const ordered = m.length === 3;
      const tag = ordered ? 'ol' : 'ul';
      if (!list || list.tag !== tag) {
        flushList();
        list = { tag, items: [] };
      }
      list.items.push(ordered ? m[2] : m[1]);
    } else if (/^(-{3,}|\*{3,})$/.test(line)) {
      flushPara();
      flushList();
      out.push('<hr>');
    } else {
      flushList();
      para.push(line);
    }
  }
  flushPara();
  flushList();
  return out.join('\n');
}

/**
 * Strip what a policy page must never run. Uploads come from signed-in admins,
 * but a pasted export from a policy generator can still carry trackers.
 */
function sanitizeHtml(html) {
  let s = String(html);
  const body = /<body[^>]*>([\s\S]*?)<\/body>/i.exec(s);
  if (body) s = body[1];
  return s
    .replace(/<(script|style|iframe|object|embed|link|meta|title|head)\b[\s\S]*?<\/\1\s*>/gi, '')
    .replace(/<(script|iframe|object|embed|link|meta|base)\b[^>]*\/?>/gi, '')
    .replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/(href|src)\s*=\s*(["'])\s*javascript:[^"']*\2/gi, '$1="#"')
    .trim();
}

export function privacyContentToHtml(content, format = 'markdown') {
  if (!content) return '';
  if (format === 'html') return sanitizeHtml(content);
  if (format === 'text') {
    return String(content)
      .replace(/\r\n?/g, '\n')
      .split(/\n\s*\n/)
      .map((p) => p.trim())
      .filter(Boolean)
      .map((p) => {
        // Runs of bullet lines (•, -, *, ▪, ◦) extracted from Word/PDF become real lists.
        const out = [];
        let text = [];
        let items = [];
        const flushText = () => { if (text.length) out.push(`<p>${text.map(inline).join('<br>')}</p>`); text = []; };
        const flushItems = () => { if (items.length) out.push(`<ul>${items.map((i) => `<li>${inline(i)}</li>`).join('')}</ul>`); items = []; };
        for (const line of p.split('\n')) {
          const m = /^\s*[•▪◦·\-*]\s+(.*)$/.exec(line);
          if (m) { flushText(); items.push(m[1].trim()); }
          else { flushItems(); text.push(line.trim()); }
        }
        flushText();
        flushItems();
        return out.join('\n');
      })
      .join('\n');
  }
  return markdownToHtml(content);
}

/**
 * Normalise the policy fields of an app create/update body.
 * Returns undefined when the body does not touch the policy.
 */
export function privacyFieldsFromBody(body) {
  if (body.privacyPolicyContent === undefined) return undefined;
  const content = typeof body.privacyPolicyContent === 'string' ? body.privacyPolicyContent.trim() : '';
  if (!content) {
    return { privacyPolicyContent: null, privacyPolicyUpdatedAt: null };
  }
  const format = PRIVACY_FORMATS.includes(body.privacyPolicyFormat) ? body.privacyPolicyFormat : 'markdown';
  return { privacyPolicyContent: content, privacyPolicyFormat: format };
}
