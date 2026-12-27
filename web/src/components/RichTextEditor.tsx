import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Bold,
  Italic,
  List,
  ListOrdered,
  Lock,
  RemoveFormatting,
  Underline,
} from 'lucide-react';

interface RichTextEditorProps {
  documentId: string;
  contentHtml: string;
  syncVersion: number;
  readOnly: boolean;
  ownerName: string;
  onChange: (html: string) => void;
  onSaveShortcut: () => void;
}

type BlockTag = 'p' | 'h1' | 'h2' | 'h3';

interface ActiveFormats {
  bold: boolean;
  italic: boolean;
  underline: boolean;
  ul: boolean;
  ol: boolean;
  block: BlockTag;
}

const DEFAULT_FORMATS: ActiveFormats = {
  bold: false,
  italic: false,
  underline: false,
  ul: false,
  ol: false,
  block: 'p',
};

export function RichTextEditor({
  documentId,
  contentHtml,
  syncVersion,
  readOnly,
  ownerName,
  onChange,
  onSaveShortcut,
}: RichTextEditorProps) {
  const editorRef = useRef<HTMLDivElement>(null);
  const [formats, setFormats] = useState<ActiveFormats>(DEFAULT_FORMATS);

  // Sync DOM only when opening a different document or reloading from server (e.g., file import append)
  useEffect(() => {
    const el = editorRef.current;
    if (!el) return;
    if (el.innerHTML !== contentHtml) {
      el.innerHTML = contentHtml || '<p></p>';
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [documentId, syncVersion]);

  const refreshActiveFormats = useCallback(() => {
    const el = editorRef.current;
    if (!el || readOnly) return;
    const selection = window.getSelection();
    if (!selection || selection.rangeCount === 0) return;
    if (!el.contains(selection.anchorNode)) return;

    const rawBlock = (document.queryCommandValue('formatBlock') || 'p')
      .toLowerCase()
      .replace(/[<>]/g, '');
    const block: BlockTag =
      rawBlock === 'h1' || rawBlock === 'h2' || rawBlock === 'h3' ? rawBlock : 'p';

    setFormats({
      bold: document.queryCommandState('bold'),
      italic: document.queryCommandState('italic'),
      underline: document.queryCommandState('underline'),
      ul: document.queryCommandState('insertUnorderedList'),
      ol: document.queryCommandState('insertOrderedList'),
      block,
    });
  }, [readOnly]);

  useEffect(() => {
    document.addEventListener('selectionchange', refreshActiveFormats);
    return () => document.removeEventListener('selectionchange', refreshActiveFormats);
  }, [refreshActiveFormats]);

  const exec = (command: string, value?: string) => {
    if (readOnly) return;
    editorRef.current?.focus();
    document.execCommand(command, false, value);
    if (editorRef.current) {
      onChange(editorRef.current.innerHTML);
    }
    refreshActiveFormats();
  };

  const applyBlock = (tag: BlockTag) => {
    exec('formatBlock', `<${tag}>`);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      onSaveShortcut();
      return;
    }
    if (readOnly) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'u') {
      e.preventDefault();
      exec('underline');
    }
  };

  const toolbarBtnClass = (active: boolean) =>
    `inline-flex items-center justify-center rounded-md px-2.5 py-1.5 text-sm font-medium transition-colors ${
      active
        ? 'bg-blue-100 text-blue-700 ring-1 ring-blue-300'
        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
    } disabled:opacity-40 disabled:pointer-events-none`;

  return (
    <div className="flex flex-1 flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      {readOnly ? (
        <div className="flex items-center gap-2 border-b border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-800">
          <Lock className="h-4 w-4 shrink-0" />
          <span>
            <strong>View-only access</strong> — owned by {ownerName}. Editing and formatting are
            disabled for this shared document.
          </span>
        </div>
      ) : (
        <div
          className="flex flex-wrap items-center gap-1 border-b border-slate-200 bg-slate-50/80 px-3 py-2"
          role="toolbar"
          aria-label="Rich text formatting toolbar"
        >
          <select
            aria-label="Text style"
            value={formats.block}
            onChange={(e) => applyBlock(e.target.value as BlockTag)}
            className="mr-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-medium text-slate-700 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
          >
            <option value="p">Normal text</option>
            <option value="h1">Heading 1</option>
            <option value="h2">Heading 2</option>
            <option value="h3">Heading 3</option>
          </select>

          <div className="mx-1 h-5 w-px bg-slate-300" />

          <button
            type="button"
            title="Bold (Ctrl+B)"
            aria-label="Bold"
            aria-pressed={formats.bold}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => exec('bold')}
            className={toolbarBtnClass(formats.bold)}
          >
            <Bold className="h-4 w-4" />
          </button>

          <button
            type="button"
            title="Italic (Ctrl+I)"
            aria-label="Italic"
            aria-pressed={formats.italic}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => exec('italic')}
            className={toolbarBtnClass(formats.italic)}
          >
            <Italic className="h-4 w-4" />
          </button>

          <button
            type="button"
            title="Underline (Ctrl+U)"
            aria-label="Underline"
            aria-pressed={formats.underline}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => exec('underline')}
            className={toolbarBtnClass(formats.underline)}
          >
            <Underline className="h-4 w-4" />
          </button>

          <div className="mx-1 h-5 w-px bg-slate-300" />

          <button
            type="button"
            title="Bulleted list"
            aria-label="Bulleted list"
            aria-pressed={formats.ul}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => exec('insertUnorderedList')}
            className={toolbarBtnClass(formats.ul)}
          >
            <List className="h-4 w-4" />
          </button>

          <button
            type="button"
            title="Numbered list"
            aria-label="Numbered list"
            aria-pressed={formats.ol}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => exec('insertOrderedList')}
            className={toolbarBtnClass(formats.ol)}
          >
            <ListOrdered className="h-4 w-4" />
          </button>

          <div className="mx-1 h-5 w-px bg-slate-300" />

          <button
            type="button"
            title="Clear inline formatting"
            aria-label="Clear formatting"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => exec('removeFormat')}
            className={toolbarBtnClass(false)}
          >
            <RemoveFormatting className="h-4 w-4" />
          </button>
        </div>
      )}

      <div className="flex-1 overflow-y-auto px-6 py-6 sm:px-10">
        <div
          ref={editorRef}
          contentEditable={!readOnly}
          suppressContentEditableWarning
          role="textbox"
          aria-multiline="true"
          aria-label="Document content editor"
          data-placeholder="Start writing your document... Use the toolbar above for headings, bold, italic, underline, and lists."
          onInput={(e) => onChange(e.currentTarget.innerHTML)}
          onKeyUp={refreshActiveFormats}
          onMouseUp={refreshActiveFormats}
          onKeyDown={handleKeyDown}
          className={`doc-editor-prose mx-auto min-h-[420px] max-w-3xl ${
            readOnly ? 'cursor-default select-text' : ''
          }`}
        />
      </div>
    </div>
  );
}
