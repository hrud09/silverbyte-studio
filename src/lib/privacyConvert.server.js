import path from 'node:path';

/**
 * Turn an uploaded policy document into content the Legal Center can render.
 *
 * Word documents become HTML (headings, lists, bold and links survive); PDFs and
 * legacy .doc files only carry reliable text, so they become plain text with
 * paragraphs kept. The admin reviews the result before saving.
 */

export const MAX_POLICY_FILE_BYTES = 10 * 1024 * 1024;

export const POLICY_FILE_EXTENSIONS = [
  '.md', '.markdown', '.txt', '.text', '.html', '.htm', '.rtf', '.docx', '.doc', '.pdf',
];

/** Tidy extracted text: unify newlines, drop trailing spaces, cap blank runs. */
function tidyText(text) {
  return String(text || '')
    .replace(/\r\n?/g, '\n')
    .replace(/\u0000/g, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** Very small RTF reader: enough for text exported from Word, TextEdit or WordPad. */
function rtfToText(rtf) {
  // Raw newlines are not text in RTF, but a backslash before one is a paragraph break.
  let s = String(rtf).replace(/\\\r?\n/g, '\\par ').replace(/\r?\n/g, '');
  // Drop font tables, colour tables, stylesheets, pictures and other destinations.
  s = s.replace(/\{\\\*[^{}]*(\{[^{}]*\}[^{}]*)*\}/g, '');
  s = s.replace(/\{\\(fonttbl|colortbl|stylesheet|info|pict)[\s\S]*?\}\s*\}/g, '');
  s = s
    .replace(/\\par[d]?\b ?/g, '\n')
    .replace(/\\line\b ?/g, '\n')
    .replace(/\\tab\b ?/g, '\t')
    .replace(/\\'([0-9a-f]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16)))
    .replace(/\\u(-?\d+)\??/g, (_, n) => String.fromCharCode((Number(n) + 65536) % 65536))
    .replace(/\\[a-z]+-?\d* ?/gi, '')
    .replace(/\\([{}\\])/g, '$1')
    .replace(/[{}]/g, '');
  return s;
}

/**
 * @param {Buffer} buffer
 * @param {string} fileName
 * @returns {Promise<{ content: string, format: 'markdown'|'html'|'text', warnings: string[] }>}
 */
export async function convertPolicyFile(buffer, fileName) {
  const ext = path.extname(String(fileName || '')).toLowerCase();
  const warnings = [];

  switch (ext) {
    case '.md':
    case '.markdown':
      return { content: tidyText(buffer.toString('utf8')), format: 'markdown', warnings };

    case '.txt':
    case '.text':
      return { content: tidyText(buffer.toString('utf8')), format: 'text', warnings };

    case '.html':
    case '.htm':
      return { content: buffer.toString('utf8').trim(), format: 'html', warnings };

    case '.rtf':
      return { content: tidyText(rtfToText(buffer.toString('latin1'))), format: 'text', warnings };

    case '.docx': {
      const mammoth = (await import('mammoth')).default;
      const result = await mammoth.convertToHtml(
        { buffer },
        // Images would be inlined as huge data URIs; a policy page doesn't need them.
        { convertImage: mammoth.images.imgElement(() => Promise.resolve({ src: '' })) }
      );
      const html = result.value.replace(/<img[^>]*>/g, '').trim();
      if (result.messages?.some((m) => m.type === 'warning')) {
        warnings.push('Some Word formatting could not be converted; check the preview.');
      }
      return { content: html, format: 'html', warnings };
    }

    case '.doc': {
      const WordExtractor = (await import('word-extractor')).default;
      const doc = await new WordExtractor().extract(buffer);
      warnings.push('Legacy .doc files keep text only; headings and lists become plain paragraphs.');
      return { content: tidyText(doc.getBody()), format: 'text', warnings };
    }

    case '.pdf': {
      const { PDFParse } = await import('pdf-parse');
      const parser = new PDFParse({ data: new Uint8Array(buffer) });
      try {
        const result = await parser.getText();
        const text = tidyText(
          // Page separators pdf-parse inserts between pages.
          String(result.text || '').replace(/\n*-- \d+ of \d+ --\n*/g, '\n\n')
        );
        if (!text) {
          throw new Error('This PDF has no selectable text (it may be a scan). Export it as text or Word instead.');
        }
        warnings.push('PDFs keep text only; check paragraph breaks in the preview.');
        return { content: text, format: 'text', warnings };
      } finally {
        await parser.destroy?.();
      }
    }

    default:
      throw new Error(
        `Unsupported file type "${ext || fileName}". Use ${POLICY_FILE_EXTENSIONS.join(', ')}.`
      );
  }
}
