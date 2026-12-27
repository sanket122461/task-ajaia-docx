import mammoth from 'mammoth';
import { marked } from 'marked';
import path from 'node:path';
import sanitizeHtml from 'sanitize-html';

const ALLOWED_TAGS = [
  'p',
  'br',
  'b',
  'strong',
  'i',
  'em',
  'u',
  'h1',
  'h2',
  'h3',
  'ul',
  'ol',
  'li',
  'blockquote',
  'code',
  'pre',
  'div',
  'span',
];

export function sanitizeRichHtml(rawHtml: string): string {
  const cleaned = sanitizeHtml(rawHtml || '<p></p>', {
    allowedTags: ALLOWED_TAGS,
    allowedAttributes: {},
    disallowedTagsMode: 'discard',
  }).trim();

  return cleaned.length > 0 ? cleaned : '<p></p>';
}

export function extractPlainText(html: string): string {
  return html
    .replace(/<\/(p|div|h1|h2|h3|li|blockquote|pre)>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function plainTextToHtml(text: string): string {
  const normalized = text.replace(/\r\n/g, '\n').trim();
  if (!normalized) {
    return '<p></p>';
  }
  const paragraphs = normalized.split(/\n{2,}/);
  return paragraphs
    .map((para) => {
      const lines = para.split('\n').map((line) => escapeHtml(line));
      return `<p>${lines.join('<br>')}</p>`;
    })
    .join('');
}

export const SUPPORTED_IMPORT_EXTENSIONS = ['.txt', '.md', '.docx'] as const;

export const SUPPORTED_ATTACHMENT_EXTENSIONS = [
  '.txt',
  '.md',
  '.docx',
  '.pdf',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
] as const;

export async function parseImportedFileToHtml(
  buffer: Buffer,
  originalName: string
): Promise<{ title: string; contentHtml: string; sourceType: string }> {
  const ext = path.extname(originalName).toLowerCase();
  const baseTitle = path.basename(originalName, ext).trim() || 'Imported Document';

  if (ext === '.txt') {
    const text = buffer.toString('utf8');
    return {
      title: baseTitle,
      contentHtml: sanitizeRichHtml(plainTextToHtml(text)),
      sourceType: 'txt',
    };
  }

  if (ext === '.md') {
    const markdown = buffer.toString('utf8');
    const rendered = await marked.parse(markdown, { async: true });
    return {
      title: baseTitle,
      contentHtml: sanitizeRichHtml(rendered),
      sourceType: 'md',
    };
  }

  if (ext === '.docx') {
    if (buffer.length === 0) {
      throw new InvalidFileContentError('The uploaded .docx file is empty.');
    }
    // .docx files are OpenXML ZIP archives starting with "PK" (0x50 0x4B)
    if (buffer.length < 4 || buffer[0] !== 0x50 || buffer[1] !== 0x4b) {
      throw new InvalidFileContentError(
        'Invalid .docx file: this file is not a valid Word (.docx) archive. Make sure it was saved as a real .docx document (not a renamed .txt, .md, or legacy .doc file).'
      );
    }
    try {
      const result = await mammoth.convertToHtml({ buffer });
      return {
        title: baseTitle,
        contentHtml: sanitizeRichHtml(result.value),
        sourceType: 'docx',
      };
    } catch {
      throw new InvalidFileContentError(
        'Could not parse the .docx file. Ensure it is an uncorrupted, non-password-protected Word (.docx) document.'
      );
    }
  }

  throw new UnsupportedFileTypeError(
    `Unsupported import file type "${ext || 'unknown'}". Allowed types: ${SUPPORTED_IMPORT_EXTENSIONS.join(', ')}.`
  );
}

export class UnsupportedFileTypeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'UnsupportedFileTypeError';
  }
}

export class InvalidFileContentError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidFileContentError';
  }
}
